import { useEffect } from 'react'

import { useEventCallback } from '@jbrowse/core/util/useEventCallback'

import { observeSession } from './observeSession.ts'

import type {
  ObservedRoot,
  SessionObservers,
  ViewLocation,
} from './observeSession.ts'
import type { SessionSnapshot } from './sessionUrl.ts'

/**
 * `observeSession` for a component's lifetime. The latest render's callbacks
 * are the ones called, so a host may write them inline.
 */
export function useSessionObservers(
  viewState: ObservedRoot | undefined,
  { onLocationChange, onFeatureSelect, onSessionChange }: SessionObservers,
) {
  const location = useEventCallback((locations: ViewLocation[]) => {
    onLocationChange?.(locations)
  })
  const feature = useEventCallback((feat: unknown, trackId?: string) => {
    onFeatureSelect?.(feat, trackId)
  })
  const session = useEventCallback((snapshot: SessionSnapshot) => {
    onSessionChange?.(snapshot)
  })
  const hasLocation = !!onLocationChange
  const hasFeature = !!onFeatureSelect
  const hasSession = !!onSessionChange

  useEffect(
    () =>
      viewState
        ? observeSession(viewState, {
            onLocationChange: hasLocation ? location : undefined,
            onFeatureSelect: hasFeature ? feature : undefined,
            onSessionChange: hasSession ? session : undefined,
          })
        : undefined,
    [
      viewState,
      hasLocation,
      hasFeature,
      hasSession,
      location,
      feature,
      session,
    ],
  )
}
