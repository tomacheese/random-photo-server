const defaultEnvironment = {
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
}

type EnvironmentName = keyof typeof defaultEnvironment
const environmentNames = Object.keys(defaultEnvironment) as EnvironmentName[]

/**
 * Central environment configuration. Falls back to the default when process.env has no value.
 */
export const ENV = Object.fromEntries(
  environmentNames.map((name) => [
    name,
    process.env[name] ?? defaultEnvironment[name],
  ])
) as Record<EnvironmentName, string>

/**
 * Parses an integer environment value written in plain decimal notation.
 * @param name - Environment variable name, used in the error message
 * @param value - Raw environment value; no sign, leading zeros, fraction or whitespace
 * @param min - Smallest accepted value
 * @param max - Largest accepted value
 * @returns The parsed integer
 * @throws If the value is not an integer between min and max
 */
function parseIntegerInRange(
  name: EnvironmentName,
  value: string,
  min: number,
  max: number
): number {
  const parsed = Number.parseInt(value, 10)
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < min ||
    parsed > max ||
    String(parsed) !== value
  ) {
    throw new Error(
      `Invalid ${name}: "${value}" (must be an integer between ${min} and ${max})`
    )
  }
  return parsed
}

// setInterval fires about every 1 ms when given more than 2^31-1 ms
const MAX_RESCAN_INTERVAL_SEC = 2_147_483

/**
 * Validates RESCAN_INTERVAL_SEC and converts it to seconds.
 * @param value - Raw environment value; must be a decimal integer without sign, leading zeros or fraction
 * @returns Rescan interval in seconds; 0 disables periodic rescans
 * @throws If the value is not an integer between 0 and 2147483
 */
export function parseRescanIntervalSec(value: string): number {
  return parseIntegerInRange(
    'RESCAN_INTERVAL_SEC',
    value,
    0,
    MAX_RESCAN_INTERVAL_SEC
  )
}

/**
 * Validates MAX_EDGE_PX.
 * @param value - Raw environment value
 * @returns Maximum long-edge length in pixels (JPEG supports up to 65535)
 * @throws If the value is not an integer between 1 and 65535
 */
export function parseMaxEdgePx(value: string): number {
  return parseIntegerInRange('MAX_EDGE_PX', value, 1, 65_535)
}

/**
 * Validates JPEG_QUALITY.
 * @param value - Raw environment value
 * @returns JPEG quality
 * @throws If the value is not an integer between 1 and 100
 */
export function parseJpegQuality(value: string): number {
  return parseIntegerInRange('JPEG_QUALITY', value, 1, 100)
}

/**
 * Validates API_PORT.
 * @param value - Raw environment value
 * @returns TCP port to listen on
 * @throws If the value is not an integer between 1 and 65535
 */
export function parseApiPort(value: string): number {
  return parseIntegerInRange('API_PORT', value, 1, 65_535)
}

// DEDUPE_WINDOW_SEC is multiplied by 1000, so keep the product a safe integer
const MAX_DEDUPE_WINDOW_SEC = Math.floor(Number.MAX_SAFE_INTEGER / 1000)

/**
 * Validates DEDUPE_WINDOW_SEC.
 * @param value - Raw environment value
 * @returns Dedupe window in seconds; 0 disables avoidance of recent photos
 * @throws If the value is not an integer between 0 and 9007199254740
 */
export function parseDedupeWindowSec(value: string): number {
  return parseIntegerInRange(
    'DEDUPE_WINDOW_SEC',
    value,
    0,
    MAX_DEDUPE_WINDOW_SEC
  )
}
