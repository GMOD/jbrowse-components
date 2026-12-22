// measured by products/jbrowse-web/browser-tests/probe-lgv-header-fit.ts
const ROW_WITHOUT_SEARCH_PX = 601

const CLEAR_HIGHLIGHT_PX = 35

const ROW_MENU_PX = 36

const TOUCH_ABSENT_PX = 287
const TOUCH_ABSENT = new Set(['panButtonSpacing', 'scrollZoomLabel'])

const SHEDDABLE = [
  ['trackSelectorIndent', 16],
  ['panButtonSpacing', 100],
  ['scrollZoomLabel', 88],
  ['zoomSlider', 100],
  ['regionWidth', 54],
] as const

export type HeaderFit = Record<(typeof SHEDDABLE)[number][0], boolean>

/**
 * an unmeasured width keeps every piece
 */
export function headerFit({
  width,
  searchBoxPx,
  clearHighlight = false,
  rowMenu = false,
  touch = false,
}: {
  width: number | undefined
  searchBoxPx: number
  clearHighlight?: boolean
  rowMenu?: boolean
  touch?: boolean
}): HeaderFit {
  const fit = Object.fromEntries(SHEDDABLE.map(([k]) => [k, true])) as HeaderFit
  if (width === undefined) {
    return fit
  }
  const room =
    width -
    (clearHighlight ? CLEAR_HIGHLIGHT_PX : 0) -
    (rowMenu ? ROW_MENU_PX : 0)
  let need = ROW_WITHOUT_SEARCH_PX + searchBoxPx - (touch ? TOUCH_ABSENT_PX : 0)
  for (const [key, saves] of SHEDDABLE) {
    if (need <= room) {
      break
    }
    if (touch && TOUCH_ABSENT.has(key)) {
      continue
    }
    fit[key] = false
    need -= saves
  }
  return fit
}
