/**
 * Like Promise.all(items.map(fn)), but with at most `limit` calls in flight.
 * Results keep the input order. After the first failure no new calls start
 * (calls already running finish), and the first error is thrown.
 *
 * The Management API client paces requests itself; this only keeps a large
 * space from queueing hundreds of requests (and their memory) at once.
 */
export async function mapWithConcurrency<T, R>(
  items: readonly T[],
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length)
  let next = 0
  let failed = false

  async function worker(): Promise<void> {
    while (!failed && next < items.length) {
      const index = next++
      try {
        results[index] = await fn(items[index] as T, index)
      } catch (error) {
        failed = true
        throw error
      }
    }
  }

  const workers = Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker)
  await Promise.all(workers)
  return results
}
