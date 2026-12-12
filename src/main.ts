import { Logger } from '@book000/node-utils'
import {
  ENV,
  parseApiPort,
  parseDedupeWindowSec,
  parseJpegQuality,
  parseMaxEdgePx,
  parseRescanIntervalSec,
} from './environments.js'
import { PhotoCache } from './photo-cache/index.js'
import { PhotoSelector } from './photo-selector.js'
import { buildApp } from './server.js'
import { createShutdownHandler } from './shutdown.js'

async function main() {
  if (ENV.OUTPUT_FORMAT !== 'jpeg') {
    throw new Error(
      `Unsupported OUTPUT_FORMAT: "${ENV.OUTPUT_FORMAT}" (only "jpeg" is currently supported)`
    )
  }

  const bucketWidthSeconds = Number.parseInt(ENV.BUCKET_WIDTH_SEC, 10)
  // Bucket width must divide a day evenly so bucket boundaries land at the
  // same wall-clock instants every day, matching the Unity client's assumption
  if (
    !Number.isSafeInteger(bucketWidthSeconds) ||
    bucketWidthSeconds <= 0 ||
    86_400 % bucketWidthSeconds !== 0 ||
    String(bucketWidthSeconds) !== ENV.BUCKET_WIDTH_SEC
  ) {
    throw new Error(
      `Invalid BUCKET_WIDTH_SEC: "${ENV.BUCKET_WIDTH_SEC}" (must be a positive divisor of 86400)`
    )
  }

  const rescanIntervalSeconds = parseRescanIntervalSec(ENV.RESCAN_INTERVAL_SEC)
  const maxEdgePx = parseMaxEdgePx(ENV.MAX_EDGE_PX)
  const jpegQuality = parseJpegQuality(ENV.JPEG_QUALITY)
  const port = parseApiPort(ENV.API_PORT)
  const dedupeWindowSeconds = parseDedupeWindowSec(ENV.DEDUPE_WINDOW_SEC)

  const logger = Logger.configure('main')

  const photoCache = new PhotoCache({
    rescanIntervalMs: rescanIntervalSeconds * 1000,
    photosDir: ENV.PHOTOS_DIR,
    cacheDir: ENV.CACHE_DIR,
    maxEdgePx,
    jpegQuality,
  })

  logger.info('🔄 Running initial photo scan')
  await photoCache.init()
  photoCache.startWatching()
  logger.info('👀 Watching photos directory for changes')

  const photoSelector = new PhotoSelector({
    dedupeWindowMs: dedupeWindowSeconds * 1000,
  })

  const app = await buildApp(photoCache, photoSelector, bucketWidthSeconds)
  const host = ENV.API_HOST

  // Keep the handler registered: node is PID 1 in the container, so after a
  // `once` listener is removed a repeated signal would be silently ignored
  const shutdown = createShutdownHandler({
    app,
    photoCache,
    // eslint-disable-next-line unicorn/no-process-exit
    exit: (code) => process.exit(code),
    timeoutMs: 8000,
    logger,
  })
  process.on('SIGTERM', shutdown)
  process.on('SIGINT', shutdown)

  app.listen({ host, port }, (error, address) => {
    if (error) {
      logger.error('❌ Fastify.listen error', error)
      // eslint-disable-next-line unicorn/no-process-exit
      process.exit(1)
    }
    logger.info(`✅ Server listening at ${address}`)
  })
}

;(async () => {
  await main()
})().catch((error: unknown) => {
  Logger.configure('main').error(
    '❌ Fatal error during startup',
    error as Error
  )
  // eslint-disable-next-line unicorn/no-process-exit
  process.exit(1)
})
