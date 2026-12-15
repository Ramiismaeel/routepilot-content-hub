import { describe, expect, it, vi } from 'vitest'
import {
  StoryblokOAuthClient,
  StoryblokOAuthError,
} from '../src/adapters/storyblok-oauth/client.js'
import { oauthEndpoints } from '../src/adapters/storyblok-oauth/endpoints.js'
import { must } from './support/env.js'

const NOW = 1_700_000_000_000

function clientWith(fetchImpl: (url: string, init: RequestInit) => Promise<Response>) {
  const fetchMock = vi.fn(fetchImpl)
  const client = new StoryblokOAuthClient({
    clientId: 'cid',
    clientSecret: 'very-secret',
    redirectUri: 'https://editorial.example.com/api/auth/callback',
    endpoints: oauthEndpoints(),
    fetch: fetchMock as unknown as typeof fetch,
    now: () => NOW,
  })
  return { client, fetchMock }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })

const tokens = { access_token: 'at', refresh_token: 'rt', token_type: 'bearer', expires_in: 899 }

describe('exchangeCode', () => {
  it('posts a form-encoded token request to the regional host', async () => {
    const { client, fetchMock } = clientWith(async () => json(200, tokens))

    const result = await client.exchangeCode('us', 'the-code', 'the-verifier')

    expect(result).toEqual({ accessToken: 'at', refreshToken: 'rt', expiresAt: NOW + 899_000 })
    const [url, init] = must(fetchMock.mock.calls[0], 'a fetch call')
    expect(url).toBe('https://api-us.storyblok.com/oauth/token')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>)['content-type']).toBe(
      'application/x-www-form-urlencoded',
    )
    expect(Object.fromEntries(init.body as URLSearchParams)).toEqual({
      grant_type: 'authorization_code',
      code: 'the-code',
      code_verifier: 'the-verifier',
      redirect_uri: 'https://editorial.example.com/api/auth/callback',
      client_id: 'cid',
      client_secret: 'very-secret',
    })
  })

  it('classifies invalid_grant as rejected, with the OAuth error code', async () => {
    const { client } = clientWith(async () => json(400, { error: 'invalid_grant' }))
    const error = await client.exchangeCode('eu', 'c', 'v').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(StoryblokOAuthError)
    expect(error).toMatchObject({ failure: 'rejected', status: 400, oauthError: 'invalid_grant' })
  })

  it('classifies 5xx and network errors as unavailable, without leaking the request', async () => {
    const { client: down } = clientWith(async () => json(503, {}))
    await expect(down.exchangeCode('eu', 'c', 'v')).rejects.toMatchObject({
      failure: 'unavailable',
    })

    const { client: offline } = clientWith(async () => {
      throw new TypeError('fetch failed: client_secret=very-secret')
    })
    const error = (await offline.exchangeCode('eu', 'c', 'v').catch((e: unknown) => e)) as Error
    expect(error).toMatchObject({ failure: 'unavailable' })
    expect(error.message).not.toContain('very-secret')
  })

  it('rejects a 200 with an unexpected shape', async () => {
    const { client } = clientWith(async () => json(200, { access_token: 'at' }))
    await expect(client.exchangeCode('eu', 'c', 'v')).rejects.toMatchObject({
      failure: 'invalid_response',
    })
  })
})

describe('refresh', () => {
  it('keeps the old refresh token when the server does not rotate it', async () => {
    const { client, fetchMock } = clientWith(async () =>
      json(200, { access_token: 'at2', token_type: 'bearer', expires_in: 899 }),
    )
    const result = await client.refresh('eu', 'old-rt')
    expect(result).toEqual({ accessToken: 'at2', refreshToken: 'old-rt', expiresAt: NOW + 899_000 })
    const body = Object.fromEntries(
      must(fetchMock.mock.calls[0], 'a fetch call')[1].body as URLSearchParams,
    )
    expect(body).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'old-rt' })
  })

  it('stores a rotated refresh token', async () => {
    const { client } = clientWith(async () => json(200, { ...tokens, refresh_token: 'new-rt' }))
    expect((await client.refresh('eu', 'old-rt')).refreshToken).toBe('new-rt')
  })
})

describe('userInfo', () => {
  it('sends the Bearer token and maps built-in and custom roles', async () => {
    const { client, fetchMock } = clientWith(async () =>
      json(200, {
        user: { id: 7, friendly_name: 'Rami' },
        space: { id: 297199924606612, name: 'RoutePilot' },
        roles: [{ name: 'admin' }, { id: 3, role: 'Editor DE' }],
      }),
    )
    expect(await client.userInfo('eu', 'at')).toEqual({
      user: { id: 7, name: 'Rami' },
      space: { id: 297199924606612, name: 'RoutePilot' },
      roles: ['admin', 'Editor DE'],
    })
    const [url, init] = must(fetchMock.mock.calls[0], 'a fetch call')
    expect(url).toBe('https://api.storyblok.com/oauth/user_info')
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer at')
  })
})
