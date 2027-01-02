import { useRef, useState } from 'react'

import { useEventCallback } from '@jbrowse/core/util/useEventCallback'

import { destroyPluginManager } from './StartScreen/util.tsx'

import type PluginManager from '@jbrowse/core/PluginManager'

/** The open session could not be saved, so what was asked for did not open */
export class UnsavedSessionError extends Error {}

/**
 * Replaces the open session with a freshly loaded one, for every route that does
 * that: a jbrowse:// link or OS open-file pushed from the main process, File ->
 * "Open config.json or .jbrowse file...", File -> Session -> "Open JBrowse Web
 * link...", and the reload after a plugin change.
 *
 * One implementation because the ordering below is the whole of it, and it is
 * not what any of those routes did on their own.
 *
 * **Load, then flush, then install.** Installing destroys the outgoing manager,
 * taking its MST tree with it, and the autosave that would have persisted the
 * last edits runs on a 1s throttle. Every route used to flush *before* starting
 * the load, which covers the throttle as of the click and nothing after it — so
 * everything the user did while a config was being fetched, which is not a fast
 * operation, was still lost. The session stays live and autosaving throughout
 * the load on its own, so the only moment that needs covering is the instant of
 * replacement, and flushing there covers it completely.
 *
 * **A failed load flushes nothing, and that is right.** Nothing has been torn
 * down, so the session that was open is still open, still on screen and still
 * autosaving. The rejection propagates to whoever asked for the swap — a menu
 * item's dialog reports it inline, the pushed route notifies against the session
 * it failed to replace — rather than being turned into a half-built session here.
 *
 * **A superseded swap is destroyed, not installed.** Two launches back to back
 * would otherwise install in whatever order they happened to resolve, leaving
 * the earlier one live and the later one's RPC workers the only ones running.
 * Same job as usePluginManagerLoad's `cancelled` flag, for triggers that are
 * events rather than changed props.
 *
 * **One question at a time.** An open that starts while the user is being asked
 * about an unsaved session takes the answer to that question, and if it fails
 * the open that asked gets its turn back.
 */
export function useSessionSwap({
  flush,
  confirmDiscard,
  onLoad,
}: {
  // persist the open session, and say whether that worked; called immediately
  // before it is replaced, which destroys it
  flush: () => Promise<boolean>
  // ask whether to replace a session that could not be saved. An agent's
  // `request` has nobody to ask, and is refused
  confirmDiscard: () => Promise<boolean>
  // install the loaded manager, tearing down the one it replaces
  onLoad: (pluginManager: PluginManager, request?: string) => void
}) {
  const current = useRef<symbol>(undefined)
  const question = useRef<{ answer: Promise<boolean>; waiting: symbol }>(
    undefined,
  )
  const [swapping, setSwapping] = useState(false)

  function ask(launch: symbol) {
    question.current = {
      answer:
        question.current?.answer ??
        confirmDiscard().finally(() => {
          question.current = undefined
        }),
      waiting: launch,
    }
    return question.current.answer
  }

  const swap = useEventCallback(
    async (load: () => Promise<PluginManager>, request?: string) => {
      const launch = Symbol('swap')
      const isCurrent = () => launch === current.current
      const shownAtStart = question.current?.answer
      current.current = launch
      setSwapping(true)

      const mayReplace = async (saved: boolean) => {
        if (request && (question.current || !saved)) {
          throw new UnsavedSessionError(
            'The open session could not be saved, so nothing was opened over it',
          )
        }
        return question.current
          ? ask(launch)
          : saved || (shownAtStart ?? ask(launch))
      }

      let loaded: PluginManager | undefined
      try {
        loaded = await load()
        // checked after each wait, since a swap started meanwhile takes over
        if (isCurrent()) {
          const saved = await flush()
          if (isCurrent() && (await mayReplace(saved)) && isCurrent()) {
            const pluginManager = loaded
            loaded = undefined
            onLoad(pluginManager, request)
          }
        }
      } catch (e) {
        // another swap has the window, so this one has nothing to say
        if (!loaded || isCurrent()) {
          throw e
        }
      } finally {
        if (loaded) {
          destroyPluginManager(loaded)
        }
        // only the swap still current clears the flag: a superseded one finishing
        // must not report that the swap behind it is done
        if (isCurrent()) {
          current.current = question.current?.waiting
          setSwapping(!!current.current)
        }
      }
    },
  )

  // Supersedes the swap in flight with nothing, for a route that leaves the
  // session by another way than a swap.
  const cancelSwap = useEventCallback(() => {
    current.current = undefined
    setSwapping(false)
  })

  // `swapping` is what the Loader runs a progress bar off. The pushed route
  // keeps the open session on screen while it loads, so without it the window
  // shows nothing at all between accepting a link and the session changing
  // underneath — the navigating path it replaced put up a loading screen at once.
  return { swap, cancelSwap, swapping }
}
