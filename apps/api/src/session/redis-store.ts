import { createClient } from 'redis'
import { AppError } from '../errors/app-error.js'
import type { KeyValueStore } from './store.js'

/**
 * Deletes KEYS[1] only if it still holds ARGV[1], atomically: the standard
 * Redis lock release. A plain GET followed by DEL could delete a lock that
 * expired in between and now belongs to another instance.
 */
const DELETE_IF_VALUE = `
if redis.call("GET", KEYS[1]) == ARGV[1] then
  return redis.call("DEL", KEYS[1])
end
return 0`

const MAX_RECONNECT_RETRIES = 1

export interface RedisStoreOptions {
  /** redis:// (local) or rediss:// (TLS, e.g. Upstash). Carries the password. */
  url: string
  /**
   * Prepended to every key. Lets several environments (preview, production)
   * or apps share one Redis database without reading each other's sessions.
   */
  keyPrefix: string
  /** Connection problems and failed commands; the app passes its logger. */
  onError: (error: unknown) => void
}

/**
 * KeyValueStore on Redis (any Redis 6.2+: GETDEL), used in every deployed
 * environment. Serverless instances share nothing in memory; Redis is the one
 * place where a login started on instance A is found by the callback on B.
 *
 * Connection: opened lazily on the first command and then reused for as long
 * as the instance lives (Vercel Fluid compute keeps instances warm and runs
 * many requests per instance, so this is one connection per instance, not
 * per request).
 *
 * Failures become AppError SERVICE_UNAVAILABLE (503): without its store the API
 * cannot know who is signed in, and "try again shortly" is the honest answer.
 */
export class RedisStore implements KeyValueStore {
  readonly kind = 'redis'
  readonly #client: ReturnType<typeof createClient>
  readonly #prefix: string
  readonly #onError: (error: unknown) => void
  #connecting: Promise<void> | undefined

  constructor(options: RedisStoreOptions) {
    this.#prefix = options.keyPrefix
    this.#onError = options.onError
    this.#client = createClient({
      url: options.url,
      socket: {
        connectTimeout: 2_000,
        // One quick retry, then give up and close: a request must not wait
        // seconds for a Redis that is down. The next request reconnects
        // (see #connect), so recovery is driven by traffic, not by a timer.
        reconnectStrategy: (retries: number, cause: Error) =>
          retries >= MAX_RECONNECT_RETRIES ? cause : 100 * 2 ** retries,
      },
      // Fail fast while reconnecting instead of queueing: a request should get
      // a 503 now, not hang until the platform kills the function.
      disableOfflineQueue: true,
    })
    // Without a listener, a connection error event would crash the process.
    this.#client.on('error', (error: unknown) => this.#onError(error))
  }

  async get(key: string): Promise<string | null> {
    return this.#run(() => this.#client.get(this.#key(key)))
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    await this.#run(() =>
      this.#client.set(this.#key(key), value, { expiration: { type: 'EX', value: ttlSeconds } }),
    )
  }

  async take(key: string): Promise<string | null> {
    // GETDEL is atomic: two callbacks racing with the same transaction id
    // cannot both receive the PKCE verifier.
    return this.#run(() => this.#client.getDel(this.#key(key)))
  }

  async delete(key: string): Promise<void> {
    await this.#run(() => this.#client.del(this.#key(key)))
  }

  async setIfAbsent(key: string, value: string, ttlSeconds: number): Promise<boolean> {
    const reply = await this.#run(() =>
      this.#client.set(this.#key(key), value, {
        condition: 'NX',
        expiration: { type: 'EX', value: ttlSeconds },
      }),
    )
    // SET ... NX answers OK when it set the key, nil when the key existed.
    return reply === 'OK'
  }

  async deleteIfValue(key: string, value: string): Promise<void> {
    await this.#run(() =>
      this.#client.eval(DELETE_IF_VALUE, { keys: [this.#key(key)], arguments: [value] }),
    )
  }

  async ping(): Promise<void> {
    await this.#run(() => this.#client.ping())
  }

  async close(): Promise<void> {
    if (this.#client.isOpen) await this.#client.close()
  }

  #key(key: string): string {
    return `${this.#prefix}${key}`
  }

  /**
   * Opens the connection on first use and again after the client gave up
   * reconnecting. Concurrent callers share one attempt. While the client is
   * open but reconnecting, commands fail fast (disableOfflineQueue).
   */
  #connect(): Promise<void> {
    if (this.#connecting) return this.#connecting
    if (this.#client.isOpen) return Promise.resolve()
    this.#connecting = this.#client
      .connect()
      .then(() => undefined)
      .finally(() => {
        this.#connecting = undefined
      })
    return this.#connecting
  }

  async #run<T>(command: () => Promise<T>): Promise<T> {
    try {
      await this.#connect()
      return await command()
    } catch (error) {
      this.#onError(error)
      throw new AppError(
        'SERVICE_UNAVAILABLE',
        'Session storage is unavailable. Try again shortly.',
      )
    }
  }
}
