import type { DisplayModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { ViewExportSvgOptions } from '@jbrowse/core/svg/exportViewSvg'
import type { ThemeOptions } from '@mui/material'

/**
 * What an LGV track container may assume about the display it is rendering.
 * LGV track containers legitimately narrow `track.activeDisplay` to this — the
 * plugin union on `BaseTrackModel.displays` can't express it statically.
 *
 * Spelled out member by member rather than aliased to
 * `Instance<ReturnType<typeof TrackHeightMixin>>`. Aliasing the mixin made
 * everything ever added to it a hard requirement on every registered display,
 * including third-party ones that predate the addition and never composed the
 * mixin at all — which is how `setResizing` and `expandToContentHeight` became
 * two unguarded `is not a function` crashes on drag and double click
 * (GMOD/jbrowse-components#5626). Listing them here forces the required-or-
 * optional call at the moment a member joins the contract.
 *
 * `height` and `resizeHeight` are required: they are what a track resize handle
 * fundamentally needs, and every display has had them since 2020.
 */
export interface LinearDisplayModel extends DisplayModel {
  height: number
  resizeHeight: (distance: number) => number
  /**
   * Grow the track to show the content it is hiding. Optional because only a
   * display that scrolls its own content can answer it; without it a double
   * click on the resize handle does nothing, which is the right answer for a
   * display that has nothing hidden.
   */
  expandToContentHeight?: () => void
  /**
   * Hand a height set by hand back to the window fit. Optional because a
   * display outside `TrackHeightMixin` has no fitted height.
   */
  releaseHeight?: () => void
  /**
   * In 'overlapping' track-label mode, true moves the label to its own row
   * above the display, for one whose settings put something at its top-left
   * that the label would hide: an axis, rows and their names, a section chip,
   * a connector or label band. Answered from settings, never from the
   * features a region fetch brings: the label is placed before they land, and
   * its row moves every track below. The variant display also reads its
   * file's sample list, which lands once. An ungrouped alignments track leaves
   * its coverage axis under the label (ADR-109).
   */
  prefersOffset?: boolean
  /**
   * False while the display lays its content out on its own x axis rather
   * than the view's genomic one (a variant matrix in columns); the view's
   * highlight bands leave a gap over it.
   */
  drawsGenomicCoordinates?: boolean
  /** The room an SVG export reserves left of the track for its sidebar. */
  svgSidebarWidth?: (text?: ExportTextStyle) => number
}

/**
 * Where a track's name is drawn. One vocabulary for the screen and the SVG
 * export: the config slot, the view's `trackLabels`, the export dialog and
 * `jbrowse-img --trackLabels` all name a mode from here, so a setting carried
 * from one to another needs no translation.
 *
 * The list is the enumeration the config slot validates against, so a mode
 * added here has to mean something on screen.
 */
export const VIEW_TRACK_LABEL_MODES = [
  'offset',
  'overlapping',
  'hidden',
] as const

export type ViewTrackLabelMode = (typeof VIEW_TRACK_LABEL_MODES)[number]

/**
 * The export can also reserve a gutter down the left of the figure and
 * right-align every name in it, which a view on screen has no room for.
 */
export type TrackLabelMode = ViewTrackLabelMode | 'left'

export interface ExportSvgOptions extends ViewExportSvgOptions {
  fontSize?: number
  rulerHeight?: number
  textHeight?: number
  trackLabels?: TrackLabelMode
  showGridlines?: boolean
  /** The pixels to lay the view out across, the on-screen width when absent. */
  viewWidth?: number
  /**
   * The whole figure's width with its unit, `183mm` or `7in`: the view is laid
   * out to fill it and the file states that size. Takes the place of
   * `viewWidth`.
   */
  pageWidth?: string
  /** The pt its track labels print at on a `pageWidth` figure, 7 when absent. */
  textSize?: number
}

/** The text an export's labels draw in, and so the text they measure in. */
export type ExportTextStyle = Pick<ExportSvgOptions, 'fontSize' | 'fontFamily'>

export interface ExportSvgDisplayOptions extends ExportSvgOptions {
  /**
   * The export's theme. `SvgThemeProviders` already wraps every export tree in
   * it, so a body reads its colors with `usePalette()`, not from here.
   */
  theme?: ThemeOptions
  /**
   * The display's own canvas alone: no axis, legend, or anything the screen
   * draws over that canvas (labels, trees, arcs, chips). For an export that
   * resamples the strip the way the circular view's rings sample the on-screen
   * canvas, so the figure warps what the screen warps.
   */
  plotOnly?: boolean
}
