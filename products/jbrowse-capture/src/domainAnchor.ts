import { withViewHandle } from './annotationOverlay.ts'

import type {
  AnchorTrack,
  AnchorView,
  AnnotationAnchor,
  LocatedView,
} from './annotationOverlay.ts'
import type { Page } from 'puppeteer'

interface DomainBand {
  annotation: { name: string }
  startCol: number
  endCol: number
}

// The structural slice of react-msaview's model this reads. Its `msa_canvas`
// rect is the origin of both axes: column c is at `c * colWidth + scrollX`, row
// r at `r * rowHeight + scrollY`.
interface MsaView extends AnchorView {
  // the bands some mark draws, each row's longest first
  markedBands: Map<string, DomainBand[]>
  actuallyShowDomains: boolean
  leaves: { data: { name: string } }[]
  colWidth: number
  rowHeight: number
  scrollX: number
  scrollY: number
}

interface MaybeMsaView extends AnchorView, Partial<Omit<MsaView, 'id'>> {
  id: string
  views?: MaybeMsaView[]
}

// Where an MSA view drew the domain `name`, in viewport CSS px: its block in
// the topmost row that has one on screen, the longest where the row repeats it,
// cut to the part in sight. Without a `view` the anchor is located at the
// session root, whose first MSA view it takes.
// Serialized into the page, so it closes over nothing.
export function domainRectInPage(
  { view: located }: LocatedView<AnchorTrack, MaybeMsaView>,
  name: string,
) {
  const isMsa = (v: MaybeMsaView | undefined): v is MsaView =>
    v?.markedBands !== undefined
  const view = isMsa(located) ? located : located?.views?.find(isMsa)
  const canvas =
    view &&
    document.querySelector(
      `[data-testid="view-container-${CSS.escape(view.id)}"] [data-testid="msa_canvas"]`,
    )
  if (!view?.actuallyShowDomains || !canvas) {
    return undefined
  }
  const { markedBands, leaves, colWidth, rowHeight, scrollX, scrollY } = view
  const r = canvas.getBoundingClientRect()
  for (const [i, leaf] of leaves.entries()) {
    const top = Math.max(0, i * rowHeight + scrollY)
    const bottom = Math.min(r.height, (i + 1) * rowHeight + scrollY)
    for (const band of markedBands.get(leaf.data.name) ?? []) {
      const left = Math.max(0, band.startCol * colWidth + scrollX)
      const right = Math.min(r.width, band.endCol * colWidth + scrollX)
      if (band.annotation.name === name && bottom > top && right > left) {
        return {
          left: r.left + left,
          top: r.top + top,
          width: right - left,
          height: bottom - top,
        }
      }
    }
  }
  return undefined
}

/** The block an MSA view drew for the domain `name`, in its topmost row. */
export const domainRect = (
  page: Page,
  anchor: AnnotationAnchor,
  name: string,
) =>
  withViewHandle(
    page,
    anchor.view === undefined ? { view: [] } : anchor,
    located => located.evaluate(domainRectInPage, name),
  )
