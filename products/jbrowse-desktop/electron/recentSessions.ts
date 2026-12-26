import fs from 'node:fs'

import { ENCODING } from './paths.ts'

import type { RecentSession } from './ipc/channelTypes.ts'

// A corrupt file, one that parses to a non-array (e.g. {}) included, must still
// yield the empty-list contract; downstream .filter/.findIndex assume an array
function parseRecentSessions(text: string): RecentSession[] {
  try {
    const parsed: unknown = JSON.parse(text)
    return Array.isArray(parsed) ? (parsed as RecentSession[]) : []
  } catch (e) {
    console.error(`Failed to parse the recent sessions file: ${e}`)
    return []
  }
}

export class UnreadableSessionListError extends Error {}

/**
 * The recent-sessions list for a caller about to write it back. Throws where
 * the file is there and could not be read (a Windows lock, too many open
 * files): written back as empty, that would drop every other session's row.
 */
export async function readRecentSessionsToUpdate(recentSessionsPath: string) {
  try {
    return parseRecentSessions(
      await fs.promises.readFile(recentSessionsPath, ENCODING),
    )
  } catch (e) {
    if ((e as NodeJS.ErrnoException | null)?.code === 'ENOENT') {
      return []
    }
    throw new UnreadableSessionListError(
      `Failed to read the recent sessions file ${recentSessionsPath}: ${e}`,
      { cause: e },
    )
  }
}

/**
 * The recent-sessions list as it sits on disk, or the empty list.
 *
 * Here rather than beside its writers because the MCP bridge reads it too, and
 * its own copy of this had neither guard below: a corrupt file answered `open`
 * with "sessions.map is not a function", and an unreadable one was reported as
 * "no file yet".
 *
 * Unserialized, which the writers are not. Every write goes through
 * writeFileAtomic, so a reader sees the whole old file or the whole new one —
 * what the writers' queue protects is the read-modify-write in between, which
 * this is not part of.
 */
export async function readRecentSessions(
  recentSessionsPath: string,
): Promise<RecentSession[]> {
  try {
    return parseRecentSessions(
      await fs.promises.readFile(recentSessionsPath, ENCODING),
    )
  } catch (e) {
    console.error(
      `Failed to load recent sessions file ${recentSessionsPath}: ${e}`,
    )
    return []
  }
}
