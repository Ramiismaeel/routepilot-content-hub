import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import type { MapiStory } from '../../src/adapters/storyblok-mapi/client.js'

/**
 * TEST DOUBLE of the Storyblok Management API (a real HTTP server on
 * 127.0.0.1). Implements only the two endpoints the API uses, with the
 * behaviour the docs describe: list responses without `content`, `total`
 * and `per-page` headers, `story_only`, `search`, 404 for unknown ids.
 *
 * It records every request (path, query, Authorization header) so tests can
 * assert which credential was sent and how many requests an audit cost.
 */

export interface RecordedRequest {
  method: string
  path: string
  query: URLSearchParams
  authorization: string | undefined
}

type Override = (
  path: string,
) => { status: number; body?: unknown; headers?: Record<string, string> } | undefined

export interface MapiStub {
  baseUrl: string
  requests: RecordedRequest[]
  /** Stories of the space the stub serves. Mutate freely between requests. */
  stories: Map<number, MapiStory>
  /** Answer matching requests differently (errors, malformed bodies, ...). */
  override(fn: Override | undefined): void
  /** Requests for one story (GET /stories/:id). */
  storyRequests(): RecordedRequest[]
  listRequests(): RecordedRequest[]
  close(): Promise<void>
}

export async function startMapiStub(spaceId: number, stories: MapiStory[] = []): Promise<MapiStub> {
  const state = new Map(stories.map((story) => [story.id, story]))
  const requests: RecordedRequest[] = []
  let override: Override | undefined

  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    const url = new URL(req.url ?? '/', 'http://stub')
    requests.push({
      method: req.method ?? 'GET',
      path: url.pathname,
      query: url.searchParams,
      authorization: req.headers.authorization,
    })

    const forced = override?.(url.pathname)
    if (forced) return send(res, forced.status, forced.body ?? {}, forced.headers)

    const prefix = `/v1/spaces/${spaceId}/stories`
    if (url.pathname === prefix || url.pathname === `${prefix}/`) {
      return list(res, url.searchParams)
    }
    const match = url.pathname.match(/^\/v1\/spaces\/(\d+)\/stories\/(\d+)$/)
    if (match && Number(match[1]) === spaceId) {
      const story = state.get(Number(match[2]))
      return story ? send(res, 200, { story }) : send(res, 404, { error: 'Not found' })
    }
    return send(res, 404, { error: 'Not found' })
  })

  function list(res: ServerResponse, query: URLSearchParams) {
    const page = Number(query.get('page') ?? 1)
    const perPage = Number(query.get('per_page') ?? 25)
    const search = query.get('search')?.toLowerCase()
    const matching = [...state.values()]
      .filter((s) => query.get('story_only') !== 'true' || !s.is_folder)
      .filter(
        (s) => !search || s.name.toLowerCase().includes(search) || s.full_slug.includes(search),
      )
    const pageItems = matching
      .slice((page - 1) * perPage, page * perPage)
      // The real list endpoint returns stories without content.
      .map((story) => {
        const item: Partial<MapiStory> = { ...story }
        delete item.content
        return item
      })
    send(
      res,
      200,
      { stories: pageItems },
      {
        total: String(matching.length),
        'per-page': String(perPage),
      },
    )
  }

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    requests,
    stories: state,
    override: (fn) => {
      override = fn
    },
    storyRequests: () => requests.filter((r) => /\/stories\/\d+$/.test(r.path)),
    listRequests: () => requests.filter((r) => /\/stories\/?$/.test(r.path)),
    close: () => new Promise((resolve) => server.close(() => resolve())),
  }
}

function send(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers })
  res.end(typeof body === 'string' ? body : JSON.stringify(body))
}
