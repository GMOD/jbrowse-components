import { useSessionObservers as useAppSessionObservers } from '@jbrowse/product-core'

import type { ObservedRoot, SessionObservers } from '@jbrowse/product-core'

/** What the linear view reports. It holds one view, so a location is one string. */
export interface LinearSessionObservers extends Pick<
  SessionObservers,
  'onFeatureSelect' | 'onSessionChange'
> {
  /** fires with the throttled visible region as the user pans/zooms */
  onLocationChange?: (location: string) => void
}

export function toSessionObservers({
  onLocationChange,
  onFeatureSelect,
  onSessionChange,
}: LinearSessionObservers): SessionObservers {
  return {
    onFeatureSelect,
    onSessionChange,
    onLocationChange: onLocationChange
      ? ([location]) => {
          if (typeof location === 'string') {
            onLocationChange(location)
          }
        }
      : undefined,
  }
}

/**
 * The callbacks `<LinearGenomeView>` takes, for a host that renders
 * `<JBrowseLinearGenomeView>` itself. The latest render's callbacks are the
 * ones called.
 */
export function useSessionObservers(
  viewState: ObservedRoot | undefined,
  observers: LinearSessionObservers,
) {
  useAppSessionObservers(viewState, toSessionObservers(observers))
}
