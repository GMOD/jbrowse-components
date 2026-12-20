import fs from 'node:fs'
import path from 'node:path'

function writable(dir: string) {
  try {
    fs.accessSync(dir, fs.constants.W_OK)
    return true
  } catch {
    return false
  }
}

/**
 * Where a macOS app bundle runs from, by what that costs:
 *
 * - `transient`: the path goes away once the app quits — the mounted disk image
 *   (read-only under /Volumes/) or the copy Gatekeeper translocates a
 *   quarantined download to. A command naming it, like the MCP one, breaks.
 * - `read-only`: the path stays, but Squirrel cannot replace the bundle in a
 *   folder it cannot write, so an update downloads and then fails at Restart.
 * - `ok`: anywhere writable, /Applications or not; updates work.
 *
 * `execPath` is `<bundle>.app/Contents/MacOS/<binary>`.
 */
export function macAppLocation(
  execPath: string,
  isWritable: (dir: string) => boolean = writable,
) {
  const bundle = path.resolve(execPath, '../../..')
  const parentWritable = isWritable(path.dirname(bundle))
  return bundle.includes('/AppTranslocation/') ||
    (bundle.startsWith('/Volumes/') && !parentWritable)
    ? 'transient'
    : parentWritable
      ? 'ok'
      : 'read-only'
}

export type MacAppLocation = ReturnType<typeof macAppLocation>
