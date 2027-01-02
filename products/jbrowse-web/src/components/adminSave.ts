import { configForAdminSave } from '../resolveConfigPath.ts'
import { adminServerErrorMessage } from './adminServerError.ts'

/**
 * Posts each config it is given to the admin server, one request at a time. Two
 * edits in quick succession posted side by side can reach the server in either
 * order, and the earlier config then overwrites the later one on disk. A config
 * that arrives during a post waits, and only the newest one waiting is sent.
 */
export function createAdminSave({
  adminKey,
  adminServer,
  configPath,
  onError,
}: {
  adminKey: string
  adminServer?: string
  configPath?: string
  onError: (e: unknown) => void
}) {
  let posting = false
  let waiting: { config: unknown } | undefined

  async function post(config: unknown) {
    const response = await fetch(adminServer || '/updateConfig', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        adminKey,
        configPath,
        config: configForAdminSave(config, configPath),
      }),
    })
    if (!response.ok) {
      throw new Error(
        adminServerErrorMessage(
          response.status,
          response.statusText,
          await response.text(),
        ),
      )
    }
  }

  return async (config: unknown) => {
    waiting = { config }
    if (!posting) {
      posting = true
      while (waiting) {
        const next = waiting
        waiting = undefined
        try {
          await post(next.config)
        } catch (e) {
          onError(e)
        }
      }
      posting = false
    }
  }
}
