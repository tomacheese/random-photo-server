import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const root = process.cwd()

/**
 * Reads a file at the repository root as UTF-8 text.
 * @param name - File name relative to the repository root
 * @returns File contents
 */
function readRootFile(name: string): string {
  return readFileSync(path.join(root, name), 'utf8')
}

describe('Dockerfile pnpm version', () => {
  it('matches the packageManager field of package.json', () => {
    const dockerfileVersion =
      /^FROM ghcr\.io\/pnpm\/pnpm:([^\s-]+)-alpine\b/m.exec(
        readRootFile('Dockerfile')
      )?.[1]
    const packageManagerVersion = /^pnpm@(.+)$/.exec(
      (JSON.parse(readRootFile('package.json')) as { packageManager: string })
        .packageManager
    )?.[1]

    expect(dockerfileVersion).toBeDefined()
    expect(dockerfileVersion).toBe(packageManagerVersion)
  })
})
