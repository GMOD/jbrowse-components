import { useEffect, useRef } from 'react'

import {
  contractReportsOn,
  reportContractViolation,
} from '@jbrowse/render-core/contractReports'

import type { RefObject } from 'react'

/**
 * Reported, never thrown. The family is `figure` because the contract gate's pattern
 * is `\w+`.
 */
function report(message: string) {
  reportContractViolation('figure', message)
}

/**
 * a mutation is a violation only while the snapshot is unchanged
 */
export function useFrozenFigureContract(
  ref: RefObject<SVGSVGElement | null>,
  snapshot: object,
) {
  const rendered = useRef(snapshot)
  rendered.current = snapshot
  useEffect(() => {
    const el = ref.current
    if (!contractReportsOn() || !el) {
      return undefined
    }
    const observer = new MutationObserver(() => {
      if (rendered.current !== snapshot) {
        return
      }
      observer.disconnect()
      report(
        `a figure redrew part of itself against a snapshot that did not ` +
          `change, so its chrome and its track bodies now describe different ` +
          `moments and a pan slides one across the other. Something inside it ` +
          `is subscribed to the view — most often an observer component a ` +
          `plugin contributed to LinearGenomeView-HighlightSVGComponent, or ` +
          `one a display's renderSvg returned. Nothing inside a figure may be ` +
          `an observer: the memo that freezes it is between the figure and its ` +
          `parent, not between an observer and MobX.`,
      )
    })
    observer.observe(el, {
      subtree: true,
      childList: true,
      attributes: true,
      characterData: true,
    })
    return () => {
      observer.disconnect()
    }
  }, [ref, snapshot])
}
