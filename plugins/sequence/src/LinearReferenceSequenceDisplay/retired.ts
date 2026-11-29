import type { RowVisibility } from './components/sequenceGeometry.ts'
import type { RetiredDisplayState } from '@jbrowse/core/pluggableElementTypes'

/** Each row toggle's config part, whose `show` slot it sets */
export const ROW_PART = {
  showForward: 'forward',
  showReverse: 'reverse',
  showTranslation: 'translation',
} as const satisfies Record<keyof RowVisibility, string>

/**
 * v4.3.0 held the row toggles as display state, which are each row's `show`
 * slot now. v4 defaulted every row on, so only a `false` lifts.
 */
export const retiredState: RetiredDisplayState = {
  keys: Object.keys(ROW_PART),
  lift: instance =>
    Object.fromEntries(
      Object.entries(ROW_PART)
        .filter(([key]) => instance[key] === false)
        .map(([, part]) => [part, { show: false }]),
    ),
}
