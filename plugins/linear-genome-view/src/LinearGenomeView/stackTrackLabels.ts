import type { ViewTrackLabelMode } from './types.ts'

export function stackTrackLabels(
  views: readonly { effectiveTrackLabels: ViewTrackLabelMode }[],
) {
  const [first, ...rest] = views.map(view => view.effectiveTrackLabels)
  return first !== undefined && rest.every(mode => mode === first)
    ? first
    : 'offset'
}
