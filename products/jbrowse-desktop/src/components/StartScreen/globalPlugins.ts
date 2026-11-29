import { createPluginCrashMarker } from '@jbrowse/app-core'

import { invokeIpc } from '../../ipc.ts'

import type { PluginDefinition } from '@jbrowse/core/pluginDefinitions'

// Builds before the marker named its plugins wrote "1" here, which still reads
// as set and accuses nobody.
const crashMarker = createPluginCrashMarker(
  () => 'jbrowse-desktop-global-plugins-loading',
)

/**
 * Why global plugins are being skipped this launch, and which plugins were
 * loading when the previous launch failed to finish, or undefined when they
 * are loading normally.
 */
export function globalPluginSafeMode() {
  return crashMarker.safeMode
}

/**
 * An entry in the user's global plugin list: a plugin definition, plus whether
 * they have switched it off.
 *
 * The flag rides on the definition rather than wrapping it, so the file stays
 * the list of definitions it has always been and an entry written by an older
 * build needs no migration — no flag means enabled. Everything downstream
 * (`samePlugin`, `dedupePlugins`, PluginLoader) ignores fields it doesn't know,
 * and only a disabled entry carries this one at all.
 */
export type GlobalPluginEntry = PluginDefinition & { disabled?: boolean }

/**
 * Switch an entry off, or back on. Enabling drops the key rather than writing
 * `false`, so an untouched list and one that has been toggled twice are the same
 * file.
 */
export function withDisabled(entry: GlobalPluginEntry, disabled: boolean) {
  const next = { ...entry }
  if (disabled) {
    next.disabled = true
  } else {
    delete next.disabled
  }
  return next
}

/**
 * The user's global plugin list, or a failure to read it — every entry,
 * including the disabled ones, since this is what the dialog edits. Editing
 * surfaces use this rather than {@link getGlobalPlugins}: a read that failed
 * must not look like an empty list to something about to write the list back.
 */
export async function readGlobalPlugins() {
  return (await invokeIpc('getGlobalPlugins')) as GlobalPluginEntry[]
}

export const globalPluginReadErrorMessage =
  'The global plugin list could not be read, so no global plugins were loaded. Fix or reset it from the start screen\u2019s "Global plugins" dialog.'

export interface GlobalPluginLoad {
  plugins: GlobalPluginEntry[]
  // the read failure, when there was one: the list is then empty, and the
  // caller says so once it has a session or start screen to say it on
  readError: unknown
}

/**
 * The global plugins to load into a plugin manager: the enabled ones, none in
 * safe mode, and none when the list can't be read — an unreadable or corrupt
 * globalPlugins.json must not take the whole session down with it. It must not
 * vanish quietly either, so the failure comes back beside the empty list.
 */
export async function getGlobalPlugins(): Promise<GlobalPluginLoad> {
  let plugins: GlobalPluginEntry[] = []
  let readError: unknown
  if (!crashMarker.safeMode) {
    try {
      plugins = (await readGlobalPlugins()).filter(p => !p.disabled)
    } catch (e) {
      console.error(e)
      readError = e
    }
    crashMarker.arm(plugins)
  }
  return { plugins, readError }
}

/**
 * Bumped whenever the list is written. Anything that built something from the
 * list can compare this against the value it built at to tell whether an edit
 * has landed since — see createStartScreenPluginManager, which is built once per
 * launch rather than once per mount.
 */
let generation = 0

export function globalPluginsGeneration() {
  return generation
}

export async function setGlobalPlugins(plugins: GlobalPluginEntry[]) {
  await invokeIpc('setGlobalPlugins', plugins)
  generation++
}

/**
 * Called once this launch has run its course with the renderer still alive — a
 * plugin manager built and configured, a session set, or an error caught and
 * put on screen. Whatever the global plugins were going to do to this launch,
 * they have done it; the marker's only job is the launch no code survives.
 */
export function markGlobalPluginLoadFinished() {
  crashMarker.finish()
}

/**
 * Builds with the global plugins loaded, then clears the crash marker in a
 * finally: a plugin that takes the renderer down while registering extension
 * points or MST hooks does so as thoroughly as one that does while its module
 * is evaluated, and a throw caught here is a renderer that lived to report it.
 */
export async function withGlobalPlugins<T>(
  build: (load: GlobalPluginLoad) => Promise<T>,
) {
  const load = await getGlobalPlugins()
  try {
    return await build(load)
  } finally {
    markGlobalPluginLoadFinished()
  }
}

/**
 * Forget that a launch failed — the user's call, or a reset that has just
 * emptied the list the marker was about to accuse.
 */
export function clearGlobalPluginLoadMarker() {
  crashMarker.clear()
}

/**
 * Reload skipping global plugins — the escape hatch from a global plugin that
 * crashes the app, offered anywhere the user can still see a crash (the fatal
 * error dialog, the start screen banner). Deliberately not a file write: it
 * leaves the user's list intact so they can remove the culprit and re-enable
 * the rest.
 */
export function reloadInSafeMode() {
  crashMarker.reloadInSafeMode()
}

/**
 * Reload with global plugins back on, clearing the crash marker that turned
 * safe mode on by itself.
 */
export function reloadWithGlobalPlugins() {
  crashMarker.reloadWithPlugins()
}
