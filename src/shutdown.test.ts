import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createShutdownHandler } from './shutdown.js'

const logger = { info: vi.fn(), error: vi.fn() }

function setup(overrides: { appClose?: () => Promise<unknown> } = {}) {
  const calls: string[] = []
  const exit = vi.fn((code: number) => {
    calls.push(`exit(${code})`)
  })
  const app = {
    close:
      overrides.appClose ??
      (() => {
        calls.push('app.close')
        return Promise.resolve()
      }),
  }
  const photoCache = {
    close: () => {
      calls.push('photoCache.close')
      return Promise.resolve()
    },
  }
  const handler = createShutdownHandler({
    app,
    photoCache,
    exit,
    timeoutMs: 1000,
    logger,
  })
  return { calls, exit, handler }
}

describe('createShutdownHandler', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('closes the app, then the photo cache, then exits with 0', async () => {
    const { calls, handler } = setup()

    handler('SIGTERM')
    await vi.advanceTimersByTimeAsync(0)

    expect(calls).toEqual(['app.close', 'photoCache.close', 'exit(0)'])
  })

  it('ignores a second signal while shutting down', async () => {
    const { calls, handler } = setup()

    handler('SIGTERM')
    handler('SIGINT')
    await vi.advanceTimersByTimeAsync(0)

    expect(calls).toEqual(['app.close', 'photoCache.close', 'exit(0)'])
  })

  it('exits with 1 when shutdown stalls beyond the timeout, and never exits 0 afterwards', async () => {
    const stalledClose = Promise.withResolvers<undefined>()
    const { exit, handler } = setup({ appClose: () => stalledClose.promise })

    handler('SIGTERM')
    await vi.advanceTimersByTimeAsync(1000)
    stalledClose.resolve(undefined)
    await vi.advanceTimersByTimeAsync(0)

    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('exits with 1 when closing fails', async () => {
    const { exit, handler } = setup({
      appClose: () => Promise.reject(new Error('boom')),
    })

    handler('SIGTERM')
    await vi.advanceTimersByTimeAsync(0)

    expect(exit).toHaveBeenCalledExactlyOnceWith(1)
  })
})
