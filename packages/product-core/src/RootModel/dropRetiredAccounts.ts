import type PluginManager from '@jbrowse/core/PluginManager'

const RETIRED = new Set([
  'DropboxOAuthInternetAccount',
  'GoogleDriveOAuthInternetAccount',
])

/**
 * A config without the account types v5 removed, unless a plugin provides them.
 * v4 Desktop saved both into every session, and a type nothing registers stops
 * the whole config from loading.
 */
export function dropRetiredAccounts(
  snapshot: Record<string, unknown>,
  pluginManager: PluginManager,
) {
  const { internetAccounts } = snapshot
  if (!Array.isArray(internetAccounts)) {
    return snapshot
  }
  const provided = new Set(
    pluginManager.getElementTypesInGroup('internet account').map(t => t.name),
  )
  const kept = (internetAccounts as { type?: string }[]).filter(
    ({ type = '' }) => !RETIRED.has(type) || provided.has(type),
  )
  if (kept.length === internetAccounts.length) {
    return snapshot
  }
  console.warn(
    'This config has a Google Drive or Dropbox account, which JBrowse 5 no longer includes. It was left out, and a file that needs it will not open.',
  )
  return { ...snapshot, internetAccounts: kept }
}
