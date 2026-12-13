export class HttpError extends Error {
  constructor(message, { status = 0, kind = 'network', cause = null } = {}) {
    super(message)
    this.name = 'HttpError'
    this.status = status
    this.kind = kind
    this.cause = cause
  }
}

export function sleep(ms, signal) {
  if (signal?.aborted) return Promise.reject(new DOMException('Aborted', 'AbortError'))
  if (!ms || ms <= 0) return Promise.resolve()
  return new Promise((resolve, reject) => {
    const onAbort = () => { clearTimeout(id); reject(new DOMException('Aborted', 'AbortError')) }
    const id = setTimeout(() => { signal?.removeEventListener('abort', onAbort); resolve() }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export async function fetchJson(
  url,
  { signal, timeoutMs = 8000, retries = 1, retryDelayMs = 300, headers = {}, method = 'GET', body } = {},
) {
  let attempt = 0
  while (true) {
    const controller = new AbortController()
    let timedOut = false
    const onCallerAbort = () => controller.abort()
    if (signal) {
      if (signal.aborted) throw new HttpError('Request cancelled', { kind: 'aborted' })
      signal.addEventListener('abort', onCallerAbort, { once: true })
    }
    const timer = timeoutMs > 0 ? setTimeout(() => { timedOut = true; controller.abort() }, timeoutMs) : null

    try {
      const response = await fetch(url, {
        method,
        headers: { Accept: 'application/json', ...headers },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      })

      if (!response.ok) {
        const err = new HttpError(`Request failed with status ${response.status}`, {
          status: response.status,
          kind: 'http',
        })
        if (response.status >= 500 && attempt < retries) {
          attempt += 1
          await sleep(retryDelayMs * 2 ** (attempt - 1), signal)
          continue
        }
        throw err
      }

      return await response.json()
    } catch (error) {
      if (error instanceof HttpError) throw error
      if (error?.name === 'AbortError') {
        if (timedOut) {
          const timeoutErr = new HttpError('Request timed out', { kind: 'timeout', cause: error })
          if (attempt < retries) {
            attempt += 1
            await sleep(retryDelayMs * 2 ** (attempt - 1), signal)
            continue
          }
          throw timeoutErr
        }
        throw new HttpError('Request cancelled', { kind: 'aborted', cause: error })
      }
      if (attempt < retries) {
        attempt += 1
        await sleep(retryDelayMs * 2 ** (attempt - 1), signal)
        continue
      }
      throw new HttpError(error?.message || 'Network request failed', { kind: 'network', cause: error })
    } finally {
      if (timer) clearTimeout(timer)
      signal?.removeEventListener('abort', onCallerAbort)
    }
  }
}
