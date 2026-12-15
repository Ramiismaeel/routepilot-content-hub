import {
  ClientError,
  createDefaultRateLimiter,
  createManagementApiClient,
  type RateLimiter,
} from '@storyblok/management-api-client'
import { z } from 'zod'
import { AppError } from '../../errors/app-error.js'
import type { Region } from '../storyblok-oauth/endpoints.js'

/**
 * The Management API (MAPI) adapter: the only file that talks to
 * mapi.storyblok.com. It wraps the official @storyblok/management-api-client,
 * which already handles regional base URLs, the Authorization header format,
 * proactive rate limiting and retries on 429. On top of it, this file adds:
 *
 * - runtime validation (Zod) of the few response fields the app reads,
 * - translation of every failure into an AppError, so nothing from Storyblok
 *   (and never a token) leaks to the client in an unexpected shape,
 * - one rate limiter per space, shared by all requests in this process.
 */

// ---------- Response shapes (validated, only what we read) ----------

/**
 * A story in a list response. The list endpoint returns stories WITHOUT
 * `content` (docs: "Retrieve Multiple Stories"), so auditing needs one
 * request per story.
 */
const storyListItemSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  full_slug: z.string(),
  is_folder: z.boolean(),
  published: z.boolean(),
  // Typed `boolean | null` in the official client.
  unpublished_changes: z.boolean().nullable(),
  updated_at: z.string(),
  // Present on list items according to the official client's OpenAPI types;
  // not on the documented single-story object, hence optional.
  content_type: z.string().nullish(),
})
export type MapiStoryListItem = z.infer<typeof storyListItemSchema>

/** Content is passed to the quality engine as-is; only its root shape is checked. */
const contentSchema = z.looseObject({ component: z.string() })

const storySchema = storyListItemSchema.extend({ content: contentSchema })
export type MapiStory = z.infer<typeof storySchema>

const listResponseSchema = z.object({ stories: z.array(storyListItemSchema) })
const storyResponseSchema = z.object({ story: storySchema })

// ---------- Public interface ----------

/**
 * Who calls the Management API, for which space.
 * - oauth:    the signed-in editor's access token (production path).
 * - personal: a Personal Access Token from the API's own env (local dev only,
 *             refused in production by env.ts).
 * The adapter needs to know which, because Storyblok expects
 * `Authorization: Bearer <oauth token>` but the raw PAT without a prefix.
 */
export interface MapiAccess {
  credential: { kind: 'oauth' | 'personal'; token: string }
  spaceId: number
  region: Region
}

export interface StoryPage {
  stories: MapiStoryListItem[]
  /** Total number of stories matching the query (from the `total` response header). */
  total: number
}

export interface ManagementApi {
  /** One page of non-folder stories. */
  listStories(query: {
    page: number
    perPage: number
    search?: string | undefined
  }): Promise<StoryPage>
  /**
   * Every non-folder story, up to `limit`. `total` is the space's real count,
   * so callers can tell when the list was cut off.
   */
  listAllStories(limit: number): Promise<StoryPage>
  /** One story with its content. */
  getStory(storyId: number): Promise<MapiStory>
}

export interface ManagementApiFactoryOptions {
  /** Requests per second per space: 3 on Starter, 6 on paid plans (MAPI docs). */
  requestsPerSecond: number
  /** Retries after a 429 (the client waits with backoff or `Retry-After`). */
  retryLimit?: number
  timeoutMs?: number
  /** TESTS ONLY: a local stub instead of the regional MAPI host. */
  baseUrl?: string
}

/** Largest page the app requests; the MAPI default is 25. */
export const MAPI_PAGE_SIZE = 100

/**
 * Returns a function that creates a ManagementApi for one access context.
 * Clients are cheap (no connection state), so one is built per request; the
 * rate limiters are not, so they live here and are shared per space.
 */
export function createManagementApiFactory(options: ManagementApiFactoryOptions) {
  // Storyblok enforces the limit per token. Several editors of one space have
  // different tokens, so sharing one budget per space is conservative, but it
  // also covers the dev mode where every request uses the same PAT.
  const limiters = new Map<number, RateLimiter>()
  const limiterFor = (spaceId: number) => {
    let limiter = limiters.get(spaceId)
    if (!limiter) {
      limiter = createDefaultRateLimiter({ adaptive: true })
      limiters.set(spaceId, limiter)
    }
    return limiter
  }

  return (access: MapiAccess): ManagementApi => {
    const token =
      access.credential.kind === 'oauth'
        ? { oauthToken: access.credential.token }
        : { personalAccessToken: access.credential.token }

    const client = createManagementApiClient({
      ...token,
      spaceId: access.spaceId,
      region: access.region,
      ...(options.baseUrl ? { baseUrl: options.baseUrl } : {}),
      throwOnError: true,
      timeout: options.timeoutMs ?? 15_000,
      // The client's default is 12 retries with up to 20 s backoff each,
      // made for scripts. A dashboard request should fail within seconds.
      retry: {
        limit: options.retryLimit ?? 2,
        methods: ['get'],
        statusCodes: [429],
        backoffLimit: 5_000,
      },
      rateLimit: {
        requestsPerSecond: options.requestsPerSecond,
        limiter: limiterFor(access.spaceId),
      },
    })

    return {
      async listStories({ page, perPage, search }) {
        return call(async () => {
          const result = await client.stories.list({
            query: { page, per_page: perPage, story_only: true, ...(search ? { search } : {}) },
          })
          const { stories } = parseUpstream(listResponseSchema, result.data, 'story list')
          return { stories, total: totalHeader(result.response) ?? stories.length }
        })
      },

      async listAllStories(limit) {
        return call(async () => {
          const stories: MapiStoryListItem[] = []
          let total: number | undefined
          // pages() follows the `total` header and stops on an empty or short page.
          for await (const page of client.stories.pages({
            query: { per_page: MAPI_PAGE_SIZE, story_only: true },
            throwOnError: true,
          })) {
            total ??= page.total
            stories.push(...parseUpstream(listResponseSchema, page.data, 'story list').stories)
            if (stories.length >= limit) break
          }
          // Defence in depth: story_only should already exclude folders.
          const onlyStories = stories.filter((story) => !story.is_folder)
          return { stories: onlyStories.slice(0, limit), total: total ?? onlyStories.length }
        })
      },

      async getStory(storyId) {
        return call(async () => {
          const result = await client.stories.get(storyId)
          return parseUpstream(storyResponseSchema, result.data, 'story').story
        })
      },
    }
  }
}

// ---------- Error translation ----------

/** Thrown for a 2xx response whose body does not have the expected shape. */
class UnexpectedResponseError extends Error {}

function parseUpstream<T extends z.ZodType>(schema: T, body: unknown, what: string): z.infer<T> {
  const result = schema.safeParse(body)
  if (!result.success) {
    // Paths only. A ZodError must not reach the central error handler, which
    // would answer 400 VALIDATION_ERROR as if the client had sent bad input.
    const paths = result.error.issues.map((issue) => issue.path.join('.')).join(', ')
    throw new UnexpectedResponseError(`Unexpected ${what} from Storyblok (${paths})`)
  }
  return result.data
}

async function call<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work()
  } catch (error) {
    throw toAppError(error)
  }
}

/**
 * Maps a Management API failure to the API's error codes.
 *
 * - 401: the token is no longer accepted (e.g. app uninstalled). The Space
 *   App reacts to UNAUTHENTICATED by starting a new login.
 * - 403: the editor's Storyblok role may not read this. Passed on, not hidden.
 * - 404: unknown story (or one in another space: the space id is in the path).
 * - 429: still throttled after the client's retries.
 * - anything else, including timeouts and network errors: UPSTREAM_ERROR.
 *
 * Messages are written here, never copied from Storyblok's response.
 */
export function toAppError(error: unknown): AppError {
  if (error instanceof AppError) return error
  if (error instanceof UnexpectedResponseError) {
    return new AppError('UPSTREAM_ERROR', error.message)
  }
  if (error instanceof ClientError) {
    const status = error.response.status
    if (status === 401)
      return new AppError(
        'UNAUTHENTICATED',
        'Storyblok no longer accepts this session. Sign in again.',
      )
    if (status === 403)
      return new AppError('FORBIDDEN', 'Your Storyblok role does not allow reading this content')
    if (status === 404) return new AppError('NOT_FOUND', 'Story not found in this space')
    if (status === 429)
      return new AppError('RATE_LIMITED', 'Storyblok is rate limiting requests. Try again shortly.')
    if (status > 0)
      return new AppError('UPSTREAM_ERROR', `Storyblok Management API answered ${status}`)
  }
  // Network error, timeout (ky TimeoutError), or a transport failure wrapped
  // with status 0. The original error is not passed on: it may describe the request.
  return new AppError('UPSTREAM_ERROR', 'Storyblok Management API is unreachable')
}

function totalHeader(response: Response): number | undefined {
  const value = Number(response.headers.get('total'))
  return Number.isInteger(value) && value >= 0 && response.headers.has('total') ? value : undefined
}
