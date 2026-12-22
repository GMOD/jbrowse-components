import BaseResult from '@jbrowse/core/TextSearch/BaseResults'

import type { MenuItem, RecentLocation } from '@jbrowse/core/ui'

export function recentLocationOf(option: BaseResult): RecentLocation {
  return { label: option.getDisplayString(), loc: option.getLocation() }
}

export function recentLocationsMenu({
  recentLocations,
  onNavigate,
  onClear,
}: {
  recentLocations: RecentLocation[]
  onNavigate: (option: BaseResult) => void
  onClear: () => void
}): MenuItem[] {
  return recentLocations.length
    ? [
        {
          label: 'Recent',
          subMenu: [
            ...recentLocations.map(({ label, loc }) => ({
              // labels can repeat, so ids key on location, prefixed so a freehand label cannot collide
              id: loc ? `loc:${loc}` : `query:${label}`,
              label,
              onClick: () => {
                onNavigate(new BaseResult({ label, locString: loc }))
              },
            })),
            { type: 'divider' as const },
            { label: 'Clear recent locations', onClick: onClear },
          ],
        },
      ]
    : []
}
