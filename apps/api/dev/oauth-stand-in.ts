/**
 * ============================================================================
 *  LOCAL OAUTH STAND-IN. THIS IS NOT STORYBLOK.
 * ============================================================================
 * A tiny authorization server that speaks the same protocol as Storyblok's
 * OAuth endpoints (authorize, token, user_info), for local development and
 * integration tests while the Storyblok account has no plugin access.
 *
 * It enforces what a real server enforces, so the tests mean something:
 * registered client and redirect_uri, client secret, PKCE S256, single-use
 * codes that expire, refresh tokens, Bearer-protected user_info.
 *
 * What it can NOT tell us: Storyblok-specific behaviour (consent screen,
 * scope enforcement, refresh token rotation, token lifetimes, iframe rules).
 * Those are verified against the real Storyblok once plugin access exists.
 *
 * Run standalone:  pnpm --filter @routepilot/api oauth:stand-in
 */
import { createHash, randomBytes } from 'node:crypto'
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { pathToFileURL } from 'node:url'

export interface StandInOptions {
  clientId: string
  clientSecret: string
  redirectUri: string
  port?: number
  space?: { id: number; name: string }
  user?: { id: number; friendly_name: string }
  /** Access token lifetime. Storyblok's documented example is 899 s. */
  expiresIn?: number
  /** Issue a new refresh token on every refresh (and invalidate the old one). */
  rotateRefreshTokens?: boolean
  /** Redirect straight back instead of showing the approve/deny page (tests). */
  autoApprove?: boolean
}

export interface StandIn {
  origin: string
  close(): Promise<void>
  /** Inspect and manipulate server state from tests. */
  counts: { tokenRequests: number; refreshRequests: number }
  revokeAllRefreshTokens(): void
}

interface IssuedCode {
  challenge: string
  redirectUri: string
  expiresAt: number
}

export async function startOAuthStandIn(options: StandInOptions): Promise<StandIn> {
  const space = options.space ?? { id: 123456, name: 'RoutePilot (stand-in)' }
  const user = options.user ?? { id: 4242, friendly_name: 'Local Editor' }
  const expiresIn = options.expiresIn ?? 899

  const codes = new Map<string, IssuedCode>()
  const accessTokens = new Map<string, number>() // token -> expiresAt
  const refreshTokens = new Set<string>()
  const counts = { tokenRequests: 0, refreshRequests: 0 }

  const token = () => randomBytes(24).toString('base64url')
  const issueTokens = (refreshToken = token()) => {
    const accessToken = token()
    accessTokens.set(accessToken, Date.now() + expiresIn * 1000)
    refreshTokens.add(refreshToken)
    return {
      access_token: accessToken,
      refresh_token: refreshToken,
      token_type: 'bearer',
      expires_in: expiresIn,
    }
  }

  function authorize(url: URL, res: ServerResponse) {
    const p = url.searchParams
    if (p.get('client_id') !== options.clientId) return text(res, 400, 'Unknown client_id')
    if (p.get('redirect_uri') !== options.redirectUri)
      return text(res, 400, 'redirect_uri mismatch')
    if (p.get('response_type') !== 'code') return text(res, 400, 'response_type must be code')
    if (p.get('code_challenge_method') !== 'S256') return text(res, 400, 'PKCE S256 required')
    const challenge = p.get('code_challenge')
    const state = p.get('state')
    if (!challenge || !state) return text(res, 400, 'code_challenge and state required')

    const back = new URL(options.redirectUri)
    if (url.pathname.endsWith('/deny')) {
      back.search = new URLSearchParams({ error: 'access_denied', state }).toString()
      return redirect(res, back.toString())
    }
    if (!options.autoApprove && !url.pathname.endsWith('/approve')) {
      return consentPage(res, url)
    }

    const code = token()
    codes.set(code, { challenge, redirectUri: options.redirectUri, expiresAt: Date.now() + 60_000 })
    back.search = new URLSearchParams({ code, state, space_id: String(space.id) }).toString()
    return redirect(res, back.toString())
  }

  async function tokenEndpoint(req: IncomingMessage, res: ServerResponse) {
    if (req.headers['content-type'] !== 'application/x-www-form-urlencoded') {
      return json(res, 400, { error: 'invalid_request' })
    }
    const body = new URLSearchParams(await readBody(req))
    if (
      body.get('client_id') !== options.clientId ||
      body.get('client_secret') !== options.clientSecret
    ) {
      return json(res, 401, { error: 'invalid_client' })
    }

    if (body.get('grant_type') === 'authorization_code') {
      counts.tokenRequests++
      const code = body.get('code') ?? ''
      const issued = codes.get(code)
      codes.delete(code) // single use, even when the request fails
      if (!issued || issued.expiresAt < Date.now())
        return json(res, 400, { error: 'invalid_grant' })
      if (body.get('redirect_uri') !== issued.redirectUri) {
        return json(res, 400, { error: 'invalid_grant' })
      }
      const verifier = body.get('code_verifier') ?? ''
      const challenge = createHash('sha256').update(verifier).digest('base64url')
      if (challenge !== issued.challenge) return json(res, 400, { error: 'invalid_grant' })
      return json(res, 200, issueTokens())
    }

    if (body.get('grant_type') === 'refresh_token') {
      counts.refreshRequests++
      const refreshToken = body.get('refresh_token') ?? ''
      if (!refreshTokens.has(refreshToken)) return json(res, 400, { error: 'invalid_grant' })
      if (!options.rotateRefreshTokens) {
        // Without rotation, the response carries no refresh_token (RFC 6749 section 6).
        const { access_token, token_type, expires_in } = issueTokens(refreshToken)
        return json(res, 200, { access_token, token_type, expires_in })
      }
      refreshTokens.delete(refreshToken)
      return json(res, 200, issueTokens())
    }

    return json(res, 400, { error: 'unsupported_grant_type' })
  }

  function userInfo(req: IncomingMessage, res: ServerResponse) {
    const bearer = req.headers.authorization?.match(/^Bearer (.+)$/)?.[1]
    const expiresAt = bearer ? accessTokens.get(bearer) : undefined
    if (!expiresAt || expiresAt < Date.now()) return json(res, 401, { error: 'invalid_token' })
    return json(res, 200, { user, space, roles: [{ name: 'admin' }] })
  }

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://stand-in')
    const route = `${req.method} ${url.pathname}`
    if (route.startsWith('GET /oauth/authorize')) return authorize(url, res)
    if (route === 'POST /oauth/token') {
      return void tokenEndpoint(req, res).catch(() => json(res, 500, { error: 'server_error' }))
    }
    if (route === 'GET /oauth/user_info') return userInfo(req, res)
    return text(res, 404, 'Not found')
  })

  await new Promise<void>((resolve) => server.listen(options.port ?? 0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    origin: `http://127.0.0.1:${port}`,
    counts,
    revokeAllRefreshTokens: () => refreshTokens.clear(),
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

function consentPage(res: ServerResponse, url: URL) {
  const approve = new URL(url)
  approve.pathname = '/oauth/authorize/approve'
  const deny = new URL(url)
  deny.pathname = '/oauth/authorize/deny'
  const html = `<!doctype html><meta charset="utf-8"><title>LOCAL STAND-IN</title>
<body style="font-family:sans-serif;max-width:40rem;margin:3rem auto">
<p style="background:#b91c1c;color:#fff;padding:1rem;font-weight:bold">
LOCAL OAUTH STAND-IN. This is not Storyblok.</p>
<p>RoutePilot Editorial Health asks for <code>${escapeHtml(url.searchParams.get('scope') ?? '')}</code>.</p>
<p><a href="${escapeHtml(approve.pathname + approve.search)}">Approve</a> &nbsp;
<a href="${escapeHtml(deny.pathname + deny.search)}">Deny</a></p></body>`
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(html)
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
}

function redirect(res: ServerResponse, location: string) {
  res.writeHead(302, { location }).end()
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(body))
}

function text(res: ServerResponse, status: number, body: string) {
  res.writeHead(status, { 'content-type': 'text/plain' }).end(body)
}

async function readBody(req: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = []
  for await (const chunk of req) chunks.push(chunk as Buffer)
  return Buffer.concat(chunks).toString('utf8')
}

// Standalone mode: reads the same variables as the API, so both agree.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { STORYBLOK_CLIENT_ID, STORYBLOK_CLIENT_SECRET, APP_BASE_URL, OAUTH_REDIRECT_URI } =
    process.env
  if (!STORYBLOK_CLIENT_ID || !STORYBLOK_CLIENT_SECRET || !APP_BASE_URL) {
    console.error(
      'Set STORYBLOK_CLIENT_ID, STORYBLOK_CLIENT_SECRET and APP_BASE_URL (apps/api/.env)',
    )
    process.exit(1)
  }
  const standIn = await startOAuthStandIn({
    clientId: STORYBLOK_CLIENT_ID,
    clientSecret: STORYBLOK_CLIENT_SECRET,
    redirectUri: OAUTH_REDIRECT_URI ?? `${APP_BASE_URL}/api/auth/callback`,
    port: Number(process.env.STAND_IN_PORT ?? 4010),
    expiresIn: Number(process.env.STAND_IN_EXPIRES_IN ?? 899),
    // Dev mode with a Personal Access Token (M7): sign in "to" your real space
    // so the API reads that space's stories with the PAT.
    ...(process.env.STAND_IN_SPACE_ID
      ? {
          space: {
            id: Number(process.env.STAND_IN_SPACE_ID),
            name: process.env.STAND_IN_SPACE_NAME ?? 'RoutePilot (stand-in)',
          },
        }
      : {}),
  })
  console.log(`LOCAL OAUTH STAND-IN (not Storyblok) listening on ${standIn.origin}`)
}
