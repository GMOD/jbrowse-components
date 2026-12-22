import { max, measureText, radToDeg, toLocale } from '@jbrowse/core/util'

import { regionAssemblyName } from './slices.ts'

import type { Slice, SliceRegion } from './slices.ts'

// The label geometry `Ruler.tsx` draws with, kept here rather than there so the
// SVG export can measure a figure without importing a component module (which
// react-refresh requires stay component-only).
export const labelFontSizePx = 13

// the ideogram is a band this far outside the circle's radius, where the
// ribbons and the outermost ring stop, and this thick
export const ideogramGapPx = 2
export const ideogramThicknessPx = 8

/** The ideogram band's radii, as it is drawn and hit. */
export function ideogramBand(radiusPx: number) {
  const innerPx = radiusPx + ideogramGapPx
  return { innerPx, outerPx: innerPx + ideogramThicknessPx }
}

// base-pair ticks stand on the ideogram's outer edge, a major tick's label
// just past its tip
export const tickMajorPx = 5
export const tickMinorPx = 3
export const tickLabelGapPx = 2
export const tickFontSizePx = 10

// how far outside the circle's radius the base-pair ticks and their labels
// reach
export const tickReachPx =
  ideogramGapPx +
  ideogramThicknessPx +
  tickMajorPx +
  tickLabelGapPx +
  tickFontSizePx

// how far outside the circle's radius a label's inner edge sits: clear of the
// tick labels
export const labelOffsetPx = tickReachPx + 5

/**
 * How far outside the circle's radius a label is anchored: a label along its
 * arc is centred there, so it stands half a line further out than a radiating
 * one, which starts there.
 */
export function labelAnchorOffsetPx(alongArc: boolean) {
  return labelOffsetPx + (alongArc ? labelFontSizePx / 2 : 0)
}

// `measureText` reads a regular-weight Helvetica table, close to the app's
// own font but not to the face a generic export family resolves to: fontconfig
// gives Noto or DejaVu, where 'chr13_random' measures 91.8px in Noto Serif and
// 95.7px in DejaVu Serif against the table's 83.6px. Either way the label
// `Ruler.tsx` draws is weight 500 and letter-spaced.
export const exportFaceFactor = 1.1
const mediumWeightWidthFactor = 1.05
const labelLetterSpacingEm = 0.0075

/**
 * A label's width in an export's `fontFamily`, or on screen, with none, in the
 * app's font. One estimate, since the fit test and the room reserved for the
 * labels that fail it must agree.
 */
export function labelWidthPx(text: string, fontFamily?: string) {
  return (
    measureText(text, labelFontSizePx, fontFamily) *
      (fontFamily === undefined ? 1 : exportFaceFactor) *
      mediumWeightWidthFactor +
    text.length * labelLetterSpacingEm * labelFontSizePx
  )
}

function labelFitsAlongArc(
  text: string,
  maxWidthPx: number,
  fontFamily?: string,
) {
  return labelWidthPx(text, fontFamily) < maxWidthPx
}

// an empty label, or an arc too short to hang one off, draws nothing at all.
// One predicate, so `RulerLabel` and the room `labelGutterPx` reserves for it
// can't disagree about which labels exist
export function labelIsDrawn(text: string, maxWidthPx: number) {
  return !!text && maxWidthPx > 4
}

// the text a region labels itself with: its refName, or how many regions the
// elision swallowed. Taken off the region rather than the slice so the padding
// can reserve room for the labels before there is any geometry to build slices
// from — see `maxLabelGutterPx`
export function regionLabelText(region: SliceRegion) {
  return region.elided ? `[${toLocale(region.regions.length)}]` : region.refName
}

/**
 * The contig a circle of one names in its middle, beside its length, the way
 * a plasmid map titles itself. Its arc then carries no label.
 */
export function middleTitle(staticSlices: readonly Slice[]) {
  const [only] = staticSlices
  return only && staticSlices.length === 1 && !only.region.elided
    ? only.region
    : undefined
}

/** The text on a slice's arc: its region's, unless the middle names it. */
export function sliceLabelText(slice: Slice, staticSlices: readonly Slice[]) {
  return middleTitle(staticSlices) ? '' : regionLabelText(slice.region)
}

export function sliceArcWidthPx(slice: Slice, radiusPx: number) {
  return (slice.endRadians - slice.startRadians) * radiusPx
}

/**
 * Whether this figure's labels run along their arcs or radiate outward. One
 * answer for every label, so a circle never mixes the two: along the arcs only
 * when each drawn label fits its own.
 */
export function labelsRunAlongArcs(
  {
    radiusPx,
    staticSlices,
  }: {
    radiusPx: number
    staticSlices: Slice[]
  },
  fontFamily?: string,
) {
  return staticSlices.every(slice => {
    const text = sliceLabelText(slice, staticSlices)
    const maxWidthPx = sliceArcWidthPx(slice, radiusPx)
    return (
      !labelIsDrawn(text, maxWidthPx) ||
      labelFitsAlongArc(text, maxWidthPx, fontFamily)
    )
  })
}

/**
 * The most room this figure's labels could need outside the ruler arc, from
 * the label text alone: geometry-free, since the radius it would need depends
 * on the padding this decides.
 */
export function maxLabelGutterPx(labels: string[]) {
  return labels.length
    ? labelOffsetPx +
        max(
          labels.map(label => labelWidthPx(label)),
          labelFontSizePx,
        )
    : tickReachPx
}

/**
 * How far past the ruler arc one slice reaches: its ticks, then a line when
 * the labels run along their arcs, its label's length when they radiate.
 */
export function sliceReachPx(
  slice: Slice,
  model: {
    radiusPx: number
    staticSlices: Slice[]
  },
  fontFamily?: string,
  alongArcs = labelsRunAlongArcs(model, fontFamily),
) {
  const text = sliceLabelText(slice, model.staticSlices)
  return labelIsDrawn(text, sliceArcWidthPx(slice, model.radiusPx))
    ? Math.max(
        tickReachPx,
        labelOffsetPx +
          (alongArcs ? labelFontSizePx : labelWidthPx(text, fontFamily)),
      )
    : tickReachPx
}

/**
 * How far past the ruler arc this figure's slices reach. The SVG export sizes
 * its canvas by it.
 */
export function labelGutterPx(
  model: {
    radiusPx: number
    staticSlices: Slice[]
  },
  fontFamily?: string,
) {
  const alongArcs = labelsRunAlongArcs(model, fontFamily)
  return max(
    model.staticSlices.map(slice =>
      sliceReachPx(slice, model, fontFamily, alongArcs),
    ),
    tickReachPx,
  )
}

export const assemblyLabelFontSizePx = 15

// between the ruler labels and the assembly arc, and between that arc and the
// assembly's name
export const assemblyArcGapPx = 10

// what the assembly names add outside the ruler labels
export const assemblyBandPx = 2 * assemblyArcGapPx + assemblyLabelFontSizePx

export interface AssemblyArc {
  assemblyName: string
  startRadians: number
  endRadians: number
}

/**
 * One arc per run of consecutive slices from the same assembly, labelling the
 * genomes on a circle holding more than one. None for a single
 * assembly, where the view's own title already says it.
 */
export function assemblyArcs(staticSlices: Slice[]) {
  const arcs: AssemblyArc[] = []
  for (const { region, startRadians, endRadians } of staticSlices) {
    const assemblyName = regionAssemblyName(region)
    const last = arcs.at(-1)
    if (last !== undefined && last.assemblyName === assemblyName) {
      last.endRadians = endRadians
    } else if (assemblyName !== undefined) {
      arcs.push({ assemblyName, startRadians, endRadians })
    }
  }
  return new Set(arcs.map(a => a.assemblyName)).size > 1 ? arcs : []
}

/** The export's margin: the ruler labels, then the assembly names if any. */
export function figureGutterPx(
  model: {
    radiusPx: number
    staticSlices: Slice[]
  },
  fontFamily?: string,
) {
  return (
    labelGutterPx(model, fontFamily) +
    (assemblyArcs(model.staticSlices).length > 0 ? assemblyBandPx : 0)
  )
}

// A label reads upright on screen: along the arc it flips on the bottom half,
// radially on the left half, judged by cos/sin of the rotated angle since
// offsetRadians grows without bound
export function labelPlacement(
  radians: number,
  offsetRadians: number,
  alongArc: boolean,
) {
  const deg = radToDeg(radians)
  const rightHalf = Math.cos(radians + offsetRadians) > 0
  const bottomHalf = onBottomHalf(radians, offsetRadians)
  return alongArc
    ? { textAnchor: 'middle' as const, rotation: deg + (bottomHalf ? -90 : 90) }
    : rightHalf
      ? { textAnchor: 'start' as const, rotation: deg }
      : { textAnchor: 'end' as const, rotation: deg + 180 }
}

/** Whether a turn of the rotated figure lands on the screen's lower half. */
export function onBottomHalf(radians: number, offsetRadians: number) {
  return Math.sin(radians + offsetRadians) > 0
}
