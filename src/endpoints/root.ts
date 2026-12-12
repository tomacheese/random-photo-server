import { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify'
import { BaseRouter } from './index.js'
import { Candidate, servePickedPhoto } from './photo-response.js'
import { CachedEntry } from '../photo-cache/index.js'
import { PhotoSelector } from '../photo-selector.js'

/**
 * Minimal PhotoCache interface that the routers depend on (replaceable with a fake in tests).
 */
export interface PhotoCacheReader {
  isReady(): boolean
  getCount(): number
  getCachedEntries(): CachedEntry[]
  getCacheDir(): string
}

/**
 * Router for the root endpoints: random photo (`/`) and health check (`/health`).
 */
export class RootRouter extends BaseRouter {
  private readonly photoCache: PhotoCacheReader
  private readonly photoSelector: PhotoSelector

  constructor(
    fastify: FastifyInstance,
    photoCache: PhotoCacheReader,
    photoSelector: PhotoSelector
  ) {
    super(fastify)
    this.photoCache = photoCache
    this.photoSelector = photoSelector
  }

  init(): Promise<void> {
    this.fastify.get('/', this.routeGetRandomPhoto.bind(this))
    this.fastify.get(
      '/health',
      { config: { rateLimit: false } },
      this.routeGetHealth.bind(this)
    )
    return Promise.resolve()
  }

  private async routeGetRandomPhoto(
    request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    if (!this.photoCache.isReady() || this.photoCache.getCount() === 0) {
      await reply.code(503).send({ message: 'No photos available' })
      return
    }

    const candidates: Candidate[] = this.photoCache
      .getCachedEntries()
      .map((entry) => ({ ...entry, id: entry.cacheFileName }))
    await servePickedPhoto(
      this.photoCache,
      this.photoSelector,
      candidates,
      request,
      reply
    )
  }

  private async routeGetHealth(
    _request: FastifyRequest,
    reply: FastifyReply
  ): Promise<void> {
    const ready = this.photoCache.isReady()
    const count = this.photoCache.getCount()
    await reply.code(ready && count > 0 ? 200 : 503).send({ ready, count })
  }
}
