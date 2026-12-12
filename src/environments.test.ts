import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('ENV', () => {
  const originalEnv = { ...process.env }

  beforeEach(() => {
    vi.resetModules()
    process.env = { ...originalEnv }
  })

  afterEach(() => {
    process.env = { ...originalEnv }
  })

  it('falls back to documented defaults when no environment variables are set', async () => {
    process.env = {}

    const { ENV } = await import('./environments.js')

    expect(ENV).toEqual({
      API_HOST: '0.0.0.0',
      API_PORT: '80',
      PHOTOS_DIR: '/photos',
      CACHE_DIR: '/data/cache',
      MAX_EDGE_PX: '2048',
      OUTPUT_FORMAT: 'jpeg',
      JPEG_QUALITY: '82',
      DEDUPE_WINDOW_SEC: '60',
      BUCKET_WIDTH_SEC: '180',
      RESCAN_INTERVAL_SEC: '300',
    })
  })

  it('uses the value from process.env when set', async () => {
    process.env.API_PORT = '3000'
    process.env.MAX_EDGE_PX = '1024'

    const { ENV } = await import('./environments.js')

    expect(ENV.API_PORT).toBe('3000')
    expect(ENV.MAX_EDGE_PX).toBe('1024')
    expect(ENV.API_HOST).toBe('0.0.0.0')
  })
})

describe('parseRescanIntervalSec', () => {
  it.each([
    ['0', 0],
    ['300', 300],
    ['2147483', 2_147_483],
  ])('returns %s as %d', async (value, expected) => {
    const { parseRescanIntervalSec } = await import('./environments.js')

    expect(parseRescanIntervalSec(value)).toBe(expected)
  })

  it.each(['-1', '1.5', 'abc', '', '010', '2147484'])(
    'rejects "%s" with a descriptive error',
    async (value) => {
      const { parseRescanIntervalSec } = await import('./environments.js')

      expect(() => parseRescanIntervalSec(value)).toThrow(
        new Error(
          `Invalid RESCAN_INTERVAL_SEC: "${value}" (must be an integer between 0 and 2147483)`
        )
      )
    }
  )
})

describe.each([
  ['parseMaxEdgePx', 'MAX_EDGE_PX', 1, 65_535],
  ['parseJpegQuality', 'JPEG_QUALITY', 1, 100],
  ['parseApiPort', 'API_PORT', 1, 65_535],
  ['parseDedupeWindowSec', 'DEDUPE_WINDOW_SEC', 0, 9_007_199_254_740],
] as const)('%s', (functionName, variableName, min, max) => {
  it.each([min, max])('accepts the boundary value %d', async (expected) => {
    const environments = await import('./environments.js')

    expect(environments[functionName](String(expected))).toBe(expected)
  })

  it.each([
    String(min - 1),
    String(max + 1),
    '',
    'abc',
    '1.5',
    '-1',
    '010',
    '+5',
    ' 5',
  ])('rejects "%s" with a descriptive error', async (value) => {
    const environments = await import('./environments.js')

    expect(() => environments[functionName](value)).toThrow(
      new Error(
        `Invalid ${variableName}: "${value}" (must be an integer between ${min} and ${max})`
      )
    )
  })
})
