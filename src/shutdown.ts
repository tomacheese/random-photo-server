/**
 * Dependencies of the shutdown handler. Kept minimal so tests can replace
 * `process.exit` and the server.
 */
export interface ShutdownOptions {
  app: { close(): Promise<unknown> }
  photoCache: { close(): Promise<void> }
  exit: (code: number) => void
  /** Maximum time (ms) to wait for a graceful shutdown before forcing exit code 1 */
  timeoutMs: number
  logger: {
    info(message: string): void
    error(message: string, error?: Error): void
  }
}

/**
 * Creates a signal handler that closes the server, then the photo cache, then exits with 0.
 * Only the first call acts; later calls (repeated signals) are ignored. If shutdown
 * stalls beyond `timeoutMs` or a close fails, the process exits with 1.
 *
 * @param options Server, cache, exit function, timeout and logger
 * @returns Handler to register for SIGTERM and SIGINT
 */
export function createShutdownHandler(
  options: ShutdownOptions
): (signal: string) => void {
  const { app, photoCache, exit, timeoutMs, logger } = options
  let shuttingDown = false

  return (signal) => {
    if (shuttingDown) {
      return
    }
    shuttingDown = true
    logger.info(`🛑 Received ${signal}, shutting down`)

    let finished = false
    const finish = (code: number) => {
      if (finished) {
        return
      }
      finished = true
      exit(code)
    }
    const timer = setTimeout(() => {
      logger.error(`❌ Shutdown did not finish within ${timeoutMs} ms`)
      finish(1)
    }, timeoutMs)
    timer.unref()

    void (async () => {
      try {
        await app.close()
        await photoCache.close()
        finish(0)
      } catch (error) {
        logger.error('❌ Failed to shut down cleanly', error as Error)
        finish(1)
      }
    })()
  }
}
