import { useLayoutEffect, useState } from 'react'

import { sum } from '@jbrowse/core/util'
import { scrollPortOf } from '@jbrowse/core/util/hooks'
import { autorun, observable, runInAction } from 'mobx'

import { fitDisplays, shownDisplays } from './fitTracks.ts'

import type { WorkspaceSessionType } from './types.ts'
import type { AbstractViewModel } from '@jbrowse/core/util'

/** The content a height-capped pinned block scrolls out of sight. */
function pinnedOverflow(el: HTMLElement) {
  return sum(
    [...el.querySelectorAll('[data-testid="pinned-tracks"]')].map(
      block => block.scrollHeight - block.clientHeight,
    ),
  )
}

/**
 * Keeps the tracks of `views` no taller than the scroll port `ref`'s element
 * sits in has room for, while the `fitTracksToWindow` preference is on.
 *
 * `roomPx` is the port less everything in the stack that is not a display:
 * headers, rulers, labels, synteny bands, a view with no tracks. Only the DOM
 * knows it. It does not depend on the heights the fit sets, so measuring again
 * after a fit reads the same room and the loop settles.
 */
export function useFitTracks(
  ref: React.RefObject<HTMLElement | null>,
  views: AbstractViewModel[],
  session: WorkspaceSessionType,
) {
  const [shown] = useState(() =>
    observable.box<AbstractViewModel[]>([], { deep: false }),
  )
  const [room] = useState(() => observable.box<number | undefined>())

  useLayoutEffect(() => {
    // the parent hands down a new array on every render
    const held = shown.get()
    if (views.length !== held.length || views.some((v, i) => v !== held[i])) {
      runInAction(() => {
        shown.set([...views])
      })
    }
  }, [shown, views])

  useLayoutEffect(() => {
    const el = ref.current
    const port = el ? scrollPortOf(el) : undefined
    if (!el || !port || !('ResizeObserver' in window)) {
      return
    }
    const measure = () => {
      const content = el.getBoundingClientRect().height + pinnedOverflow(el)
      const drawn = sum(shownDisplays(shown.get()).map(d => d.height))
      runInAction(() => {
        // a port with no height is not laid out (a hidden tab, jsdom)
        room.set(
          port.clientHeight > 0
            ? Math.floor(port.clientHeight - (content - drawn))
            : undefined,
        )
      })
    }
    measure()
    // a frame later: a fit resizes what is being observed
    let frame: number | undefined
    const observer = new ResizeObserver(() => {
      if (frame === undefined) {
        frame = requestAnimationFrame(() => {
          frame = undefined
          measure()
        })
      }
    })
    observer.observe(el)
    observer.observe(port)
    const stop = autorun(
      () => {
        const roomPx = room.get()
        if (roomPx !== undefined) {
          const on = session.getPreference('fitTracksToWindow') !== false
          fitDisplays(shownDisplays(shown.get()), on ? roomPx : Infinity)
        }
      },
      { name: 'FitTracksToWindow' },
    )
    return () => {
      stop()
      observer.disconnect()
      if (frame !== undefined) {
        cancelAnimationFrame(frame)
      }
    }
  }, [ref, session, shown, room])
}
