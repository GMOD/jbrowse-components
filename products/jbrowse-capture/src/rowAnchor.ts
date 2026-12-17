import { withViewHandle } from './annotationOverlay.ts'

import type {
  AnchorTrack,
  AnchorView,
  AnnotationRegion,
  LocatedView,
  ResolvedAnnotationAnchor,
} from './annotationOverlay.ts'
import type { Page } from 'puppeteer'

interface Row {
  name: string
  label?: string
}

interface RowDisplay {
  drawnRows: Row[]
  stackedRows: Row[]
  rowBands: readonly {
    key: string
    label: string
    start: number
    end: number
  }[]
  rowsTopOffset: number
  effectiveRowHeight: number
  scrollTop: number
  scrollViewportHeight: number
  // a LinearMarkDisplay's facet panels, each a run of its rows; under `rows`
  // they are the rows themselves, which `drawnRows` already names
  facetLayout?: {
    rows: boolean
    sections: readonly {
      key: string
      label: string
      firstRow: number
      rowCount: number
    }[]
  }
}

interface RowTrack extends AnchorTrack {
  displays?: Partial<RowDisplay>[]
}

// Where a row display drew the row or band of rows it names, in viewport CSS
// px: the strip it takes across the track, or across `region`, from the
// display's own row layout. A name matches a drawn row's name or sidebar label,
// a band's label or key, or a facet panel's; it is a miss unless exactly one
// matches and some of it is inside the rows viewport. Serialized into the page,
// so it closes over nothing.
export function rowRectInPage(
  { view, track, container }: LocatedView<RowTrack>,
  name: string,
  region: AnnotationRegion | undefined,
) {
  const isRowDisplay = (d: Partial<RowDisplay>): d is RowDisplay =>
    Array.isArray(d.drawnRows) &&
    Array.isArray(d.stackedRows) &&
    Array.isArray(d.rowBands) &&
    typeof d.rowsTopOffset === 'number' &&
    typeof d.effectiveRowHeight === 'number' &&
    typeof d.scrollTop === 'number' &&
    typeof d.scrollViewportHeight === 'number'

  function namedSpans(display: RowDisplay) {
    const { drawnRows, stackedRows, rowBands } = display
    const rows = drawnRows.flatMap((row, i) =>
      row.name === name || row.label === name ? [{ start: i, end: i + 1 }] : [],
    )
    const bands = rowBands
      .filter(band => band.label === name || band.key === name)
      .flatMap(band => {
        const members = new Set(
          stackedRows.slice(band.start, band.end).map(row => row.name),
        )
        const drawn = drawnRows.flatMap((row, i) =>
          members.has(row.name) ? [i] : [],
        )
        return drawn.length
          ? [{ start: Math.min(...drawn), end: Math.max(...drawn) + 1 }]
          : []
      })
    const facet = display.facetLayout
    const panels =
      facet && !facet.rows
        ? facet.sections
            .filter(panel => panel.label === name || panel.key === name)
            .map(({ firstRow, rowCount }) => ({
              start: firstRow,
              end: firstRow + rowCount,
            }))
        : []
    return [...rows, ...bands, ...panels]
  }

  function stripIn(display: RowDisplay, view: AnchorView, container: Element) {
    const spans = namedSpans(display)
    const span = spans.length === 1 ? spans[0] : undefined
    const { rowsTopOffset, effectiveRowHeight, scrollTop } = display
    const r = container.getBoundingClientRect()
    // 0 is a display that does not scroll its rows (a multi-row wiggle)
    const shownBottom =
      display.scrollViewportHeight > 0
        ? Math.min(rowsTopOffset + display.scrollViewportHeight, r.height)
        : r.height
    const top = span
      ? Math.max(
          rowsTopOffset,
          rowsTopOffset + span.start * effectiveRowHeight - scrollTop,
        )
      : 0
    const bottom = span
      ? Math.min(
          shownBottom,
          rowsTopOffset + span.end * effectiveRowHeight - scrollTop,
        )
      : 0
    const x = region
      ? view.getHighlightCoords?.({
          ...region,
          assemblyName: view.assemblyNames?.[0],
        })
      : { left: 0, width: r.width }
    return x && bottom > top
      ? {
          left: r.left + x.left,
          top: r.top + top,
          width: !region || region.end > region.start ? x.width : 0,
          height: bottom - top,
        }
      : undefined
  }

  const display = track?.displays?.find(isRowDisplay)
  return view && display && container
    ? stripIn(display, view, container)
    : undefined
}

/** The strip the anchor's row display drew the row or band `name` in. */
export const rowRect = (
  page: Page,
  anchor: ResolvedAnnotationAnchor,
  name: string,
) =>
  withViewHandle(page, anchor, located =>
    located.evaluate(rowRectInPage, name, anchor.region),
  )
