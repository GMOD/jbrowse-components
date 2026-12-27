// Reusable SVG-export building blocks, usable by any plugin without pulling in
// the linear-genome-view plugin. Non-component members live in sibling files
// (`constants.ts`, `svgReady.ts`) so this stays component-only for
// react-refresh.

import { use } from 'react'

import { usePalette } from '../ui/PaletteContext.tsx'
import { getFillProps, stripAlpha } from '../util/svgColorProps.ts'
import {
  ExportFontFamilyContext,
  SvgIdPrefixContext,
  exportFontFamily,
  exportMargin,
} from './constants.ts'
import { physicalRootSize } from './figureSize.ts'
import { svgSafeId } from './svgId.ts'

import type { PhysicalWidth } from './figureSize.ts'

// Full-bleed background rect. `width`/`height` are the *total* SVG dimensions.
export function SVGBackground({
  width,
  height,
}: {
  width: number
  height: number
}) {
  const palette = usePalette()
  return (
    <rect
      width={width}
      height={height}
      fill={stripAlpha(palette.background.default)}
    />
  )
}

// Root <svg> for an image export. Owns the xmlns/viewBox boilerplate, widens
// the canvas by `margin` on each side, and paints the themed background.
// `width`/`height` are the content dimensions (the rendered canvas is
// `width + margin * 2` wide); views translate their content by `margin` to sit
// inside the gutter.
export function SVGExportRoot({
  width,
  height,
  margin = exportMargin,
  fontFamily,
  physicalWidth,
  children,
}: {
  width: number
  height: number
  margin?: number
  physicalWidth?: PhysicalWidth
  // Font for the whole export, inherited by every <text> so raw-JSX labels
  // (ruler, scalebar, axes) and SvgCanvas feature labels stay consistent, and
  // provided as `ExportFontFamilyContext` so they measure in it too.
  // Empty/undefined is `exportFontFamily`'s sans-serif; a generic family
  // (sans-serif/serif/monospace) resolves in any SVG viewer without embedding
  // a named font.
  fontFamily?: string
  children: React.ReactNode
}) {
  const totalWidth = width + margin * 2
  const size = physicalWidth
    ? physicalRootSize(physicalWidth, totalWidth, height)
    : { width: totalWidth, height }
  const family = exportFontFamily(fontFamily)
  return (
    <svg
      width={size.width}
      height={size.height}
      xmlns="http://www.w3.org/2000/svg"
      xmlnsXlink="http://www.w3.org/1999/xlink"
      viewBox={`0 0 ${totalWidth} ${height}`}
      fontFamily={family}
    >
      <SVGBackground width={totalWidth} height={height} />
      <ExportFontFamilyContext value={family}>
        {children}
      </ExportFontFamilyContext>
    </svg>
  )
}

// Informational box for a soft terminal state (region too large). Keeps the
// track's reserved height and labels a state that would otherwise export as a
// silent blank. A faint wash of the text color over the figure's background,
// as the on-screen banner is, so it follows the export's theme.
//
// There is deliberately no error counterpart. A failed track fails the export
// (`throwOnExportErrors`) rather than painting its error into the figure, so the
// only terminal an export draws is one the user asked for by zooming out.
export function SVGMessageBox({
  message,
  width,
  height,
}: {
  message: string
  width: number
  height: number
}) {
  const palette = usePalette()
  return (
    <>
      <rect
        x={0}
        y={0}
        width={width}
        height={height}
        {...getFillProps(palette.action.hover)}
      />
      <text
        x={10}
        y={height / 2}
        fontSize={14}
        {...getFillProps(palette.text.secondary)}
      >
        {message}
      </text>
    </>
  )
}

// SVG-export counterpart of DisplayChrome (BaseLinearDisplay/components): the
// terminal-state gate every display's `renderSvg` ends in. It renders the
// terminal state itself — a "region too large" message — and only paints the
// children when the display has renderable data. The body is an ordinary child
// component, so it never runs in a terminal state and no `renderSvg` re-detects
// one from empty/absent data. The readiness wait happens before it, in
// `renderDisplaySvg` (the one genuinely async step), so this component is sync.
//
// One terminal, not two, and the asymmetry is the point: over-budget is a state
// the user navigated to on purpose, and a figure saying so is the honest export
// of it. A fetch that failed is not — it is the export being unable to answer,
// which `throwOnExportErrors` reports by failing rather than by drawing.
export function SvgChrome({
  regionTooLarge,
  width,
  height,
  children,
}: {
  regionTooLarge?: boolean
  width: number
  height: number
  children: React.ReactNode
}) {
  return regionTooLarge ? (
    <SVGMessageBox
      message="Region too large to render"
      width={width}
      height={height}
    />
  ) : (
    <>{children}</>
  )
}

export function SvgClipRect({
  id,
  x = 0,
  y = 0,
  width,
  height,
  rx,
  children,
}: {
  // may contain config data (a trackId, a refName-bearing block key). Pass it
  // raw: sanitizing happens here, where the id and the `url()` pointing at it
  // are both emitted, and svgSafeId must not be applied twice
  id: string
  // Origin of the clip rect in the caller's own coordinate space. Defaults to
  // the origin, which is what a clip fitted to its group wants; a clip inset
  // into a box that starts elsewhere (SVGTracks, whose track body sits below a
  // label band and may bleed into a left gutter) sets them rather than
  // hand-rolling the <clipPath>, which meant hand-rolling svgSafeId too.
  x?: number
  y?: number
  width: number
  height: number
  // corner radius
  rx?: number
  children: React.ReactNode
}) {
  const safeId = svgSafeId(use(SvgIdPrefixContext) + id)
  return (
    <>
      <defs>
        <clipPath id={safeId}>
          <rect x={x} y={y} width={width} height={height} rx={rx} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${safeId})`}>{children}</g>
    </>
  )
}
