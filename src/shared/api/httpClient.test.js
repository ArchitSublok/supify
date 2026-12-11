import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fetchJson, HttpError } from './httpClient'
import { extractCountryName } from './externalRegistryClient'
import { useDebounce } from '../hooks/useDebounce'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('httpClient fetchJson', () => {
  it('returns parsed JSON on 200 OK', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({ hello: 'world' }) }))
    await expect(fetchJson('/api/test')).resolves.toEqual({ hello: 'world' })
  })

  it('retries on 500 server errors and succeeds on retry', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 503 })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ recovered: true }) })
    vi.stubGlobal('fetch', fetchMock)

    const result = await fetchJson('/api/flaky', { retries: 1, retryDelayMs: 1 })
    expect(result).toEqual({ recovered: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not retry on 404 client errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404 })
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchJson('/api/missing', { retries: 2, retryDelayMs: 1 })).rejects.toMatchObject({
      name: 'HttpError',
      status: 404,
      kind: 'http',
    })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('normalizes aborted requests', async () => {
    const controller = new AbortController()
    controller.abort()
    await expect(fetchJson('/api/cancel', { signal: controller.signal })).rejects.toBeInstanceOf(HttpError)
  })
})

describe('extractCountryName', () => {
  it('maps country codes and names from supplier location strings', () => {
    expect(extractCountryName('Ludhiana, Punjab, IN')).toBe('India')
    expect(extractCountryName('Stuttgart, Germany')).toBe('Germany')
    expect(extractCountryName('Singapore')).toBe('Singapore')
  })
})

describe('useDebounce', () => {
  it('delays updating the value until after the wait period', () => {
    vi.useFakeTimers()
    const { result, rerender } = renderHook(({ val }) => useDebounce(val, 200), { initialProps: { val: 'a' } })
    expect(result.current).toBe('a')

    rerender({ val: 'abc' })
    expect(result.current).toBe('a')

    act(() => { vi.advanceTimersByTime(199) })
    expect(result.current).toBe('a')

    act(() => { vi.advanceTimersByTime(1) })
    expect(result.current).toBe('abc')
  })
})
