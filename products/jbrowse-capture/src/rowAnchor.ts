import { withViewHandle } from './annotationOverlay.ts'
import { assertRowGenotype } from './rowGenotype.ts'

import type {
  AnchorTrack,
  AnchorView,
  AnnotationRegion,
  LocatedView,
  ResolvedAnnotationAnchor,
} from './annotationOverlay.ts'
import type { RowGenotype } from './rowGenotype.ts'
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
  // false while a variant display draws its records as equal-width columns
  // rather than at their genomic x
  drawsGenomicCoordinates?: boolean
  columnGeometry?: { n: number; columnWidth: number; left: number }
  // the genotypes a variant display draws on rows at a locus
  rowGenotypesAt?: (
    rowNames: string[],
    region: { refName: string; start: number; end: number },
  ) => RowGenotype[]
  cellData?: {
    simplifiedFeatures: readonly {
      data: { refName: unknown; start: unknown; end: unknown }
    }[]
  }
}

interface AssemblySession {
  assemblyManager?: {
    get: (
      name: string,
    ) => { getCanonicalRefName2?: (refName: string) => string } | undefined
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
  withGenotypes = false,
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

  // The columns a locus's records drew in where the display lays them out as
  // columns, in the frame getHighlightCoords answers in: the one column at its
  // centre for a point locus, which points at the record, and the run of
  // columns otherwise. A point locus is the base after it, as a record at
  // 1-based 100 starts at 99. Records keep the file's own CHROM spelling, so
  // theirs and the locus's are both resolved through the view's assembly, as
  // the display's own connector lines resolve them.
  function columnsOf(display: RowDisplay, view: AnchorView) {
    const { columnGeometry: geometry, cellData } = display
    if (!region || !geometry || !cellData) {
      return undefined
    }
    const assemblyName = view.assemblyNames?.[0]
    const session = (window as unknown as { JBrowseSession?: AssemblySession })
      .JBrowseSession
    const assembly = assemblyName
      ? session?.assemblyManager?.get(assemblyName)
      : undefined
    const canonical = (name: string) =>
      assembly?.getCanonicalRefName2?.(name) || name
    const refName = canonical(region.refName)
    const point = region.end === region.start
    const end = point ? region.start + 1 : region.end
    const hit = cellData.simplifiedFeatures.flatMap(({ data }, i) =>
      canonical(String(data.refName)) === refName &&
      Number(data.start) < end &&
      Number(data.end) > region.start
        ? [i]
        : [],
    )
    if (hit.length === 0) {
      return undefined
    }
    const { columnWidth, left } = geometry
    const first = left + Math.min(...hit) * columnWidth
    const width = (Math.max(...hit) + 1) * columnWidth + left - first
    return { left: point ? first + width / 2 : first, width }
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
    const x = !region
      ? { left: 0, width: r.width }
      : display.drawsGenomicCoordinates === false
        ? columnsOf(display, view)
        : view.getHighlightCoords?.({
            ...region,
            assemblyName: view.assemblyNames?.[0],
          })
    return x && bottom > top
      ? {
          left: r.left + x.left,
          top: r.top + top,
          // getHighlightCoords floors a point locus at 3px wide
          width: region && region.end === region.start ? 0 : x.width,
          height: bottom - top,
          genotypes:
            withGenotypes && span && region
              ? display.rowGenotypesAt?.(
                  display.drawnRows
                    .slice(span.start, span.end)
                    .map(row => row.name),
                  {
                    refName: region.refName,
                    start: region.start,
                    end: region.end,
                  },
                )
              : undefined,
        }
      : undefined
  }

  const display = track?.displays?.find(isRowDisplay)
  return view && display && container
    ? stripIn(display, view, container)
    : undefined
}

/**
 * The strip the anchor's row display drew the row or band `name` in. Throws
 * where the anchor states a genotype the row does not draw there.
 */
export async function rowRect(
  page: Page,
  anchor: ResolvedAnnotationAnchor,
  name: string,
) {
  const strip = await withViewHandle(page, anchor, located =>
    located.evaluate(
      rowRectInPage,
      name,
      anchor.region,
      anchor.genotype !== undefined,
    ),
  )
  if (strip) {
    const { genotypes, ...rect } = strip
    assertRowGenotype(anchor, genotypes)
    return rect
  }
  return undefined
}
