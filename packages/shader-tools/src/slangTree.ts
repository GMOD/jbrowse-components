import { spawnSync } from 'node:child_process'
import { readdirSync, statSync } from 'node:fs'
import path from 'node:path'

export const SLANG_VERSION = 'v2026.5.2'

// `slangc -v` reports on stderr. A path that is not a binary at all reports
// nothing, and one that does not exist never runs — `spawnSync` sets `error`
// and leaves `stderr` null, which its TYPE does not admit, so the check has to
// be on `error` rather than on the field.
export function slangcVersion(bin: string) {
  const probe = spawnSync(bin, ['-v'], { encoding: 'utf8' })
  return probe.error ? '' : probe.stderr.trim()
}

export function walk(dir: string, suffix: string, out: string[] = []) {
  for (const entry of readdirSync(dir)) {
    if (
      entry !== 'node_modules' &&
      entry !== '.cache' &&
      entry !== 'dist' &&
      entry !== 'esm' &&
      entry !== 'agent-docs' &&
      !entry.startsWith('.')
    ) {
      const fullPath = path.join(dir, entry)
      const stat = statOrDangling(fullPath)
      if (stat?.isDirectory()) {
        walk(fullPath, suffix, out)
      } else if (stat && entry.endsWith(suffix)) {
        out.push(fullPath)
      }
    }
  }
  return out
}

function statOrDangling(p: string) {
  try {
    return statSync(p)
  } catch {
    return undefined
  }
}
