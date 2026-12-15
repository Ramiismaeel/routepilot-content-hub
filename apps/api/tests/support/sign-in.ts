import type { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { must } from './env.js'

const cookie = (res: LightMyRequestResponse, name: string) =>
  res.cookies.find((c) => c.name === name)?.value

/**
 * A real login through the OAuth flow against the LOCAL STAND-IN (started
 * with autoApprove): /api/auth/start -> stand-in authorize -> callback.
 * Returns the session cookie value. No shortcut into the session store, so
 * the content endpoints are tested behind the same auth as in production.
 */
export async function signIn(app: FastifyInstance): Promise<string> {
  const start = await app.inject({ method: 'GET', url: '/api/auth/start' })
  const tx = must(cookie(start, 'rp_tx'), 'transaction cookie')
  const authorize = await fetch(start.headers.location as string, { redirect: 'manual' })
  const callback = new URL(must(authorize.headers.get('location'), 'redirect to callback'))
  const res = await app.inject({
    method: 'GET',
    url: callback.pathname + callback.search,
    cookies: { rp_tx: tx },
  })
  return must(cookie(res, 'rp_sid'), 'session cookie')
}
