import {
  UnknownRefNameError,
  assembleLocString,
  assembleLocStrings,
  assertStartsOnSequence,
  getSession,
  getTickDisplayStr,
  measureText,
  parseBpString,
  parseLocString,
  splitLocStrings,
} from '@jbrowse/core/util'
import { bpOffsetInRegion } from '@jbrowse/core/util/Base1DUtils'
import { chooseGridPitch } from '@jbrowse/core/util/chooseGridPitch'
import { coerceHighlight } from '@jbrowse/core/util/highlights'
import { tickLabelsWorthDrawing } from '@jbrowse/core/util/tickLabels'

import type { AssemblyManager, ParsedLocString } from '@jbrowse/core/util'
import type { RegionEdit } from '@jbrowse/core/util/Base1DUtils'
import type {
  BaseBlock,
  BlockSet,
  ContentBlock,
} from '@jbrowse/core/util/blockTypes'
import type { HighlightInput } from '@jbrowse/core/util/highlights'
import type { Region } from '@jbrowse/core/util/types'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * A highlight as written, for the session to hold. One naming no genome is on
 * the first the view shows its refName of, else on `assemblyName`.
 */
export function readHighlight(
  view: IStateTreeNode & { displayedRegions: readonly Region[] },
  written: string | HighlightInput,
  assemblyName: string,
) {
  const { assemblyManager } = getSession(view)
  const highlight = coerceHighlight(written, '', (refName, asm) =>
    assemblyManager.isValidRefName(refName, asm ?? assemblyName),
  )
  if (highlight && !highlight.assemblyName) {
    const shown = view.displayedRegions.find(
      r => r.refName === highlight.refName,
    )
    return { ...highlight, assemblyName: shown?.assemblyName ?? assemblyName }
  }
  return highlight
}

/**
 * by width, since BlockSet.totalBp drops scaffolds too narrow to see; rounded
 * because getBpDisplayStr floors
 */
export function sequenceBp(blocks: BlockSet, bpPerPx: number) {
  return Number((blocks.totalWidthPxWithoutBorders * bpPerPx).toFixed(3))
}

export function fitAllRegionsWindow(
  totalBp: number,
  width: number,
  minBpPerPx: number,
) {
  const windowWidthBp = Math.max(minBpPerPx * width, totalBp)
  return { windowWidthBp, windowStartBp: (totalBp - windowWidthBp) / 2 }
}

/**
 * Each region widened to whole bases, the same array where all are already. A
 * fetch over part of a base never covers the block that asked for it.
 */
export function wholeBaseDisplayedRegions(regions: Region[]) {
  return regions.every(
    r => Math.floor(r.start) === r.start && Math.ceil(r.end) === r.end,
  )
    ? regions
    : regions.map(r => ({
        ...r,
        start: Math.floor(r.start),
        end: Math.ceil(r.end),
      }))
}

/**
 * Expand a region by a grow factor, adding padding on each side.
 *
 * @param start - region start coordinate
 * @param end - region end coordinate
 * @param grow - multiplier for expansion (e.g., 0.2 adds 20% padding on each
 * side)
 * @param minBound - minimum bound to clamp start to (default 0)
 * @param maxBound - maximum bound to clamp end to (default Infinity)
 * @returns object with expanded start and end coordinates
 */
export function expandRegion(
  start: number,
  end: number,
  grow: number,
  minBound = 0,
  maxBound = Infinity,
) {
  const len = end - start
  const margin = len * grow
  return {
    start: Math.max(minBound, start - margin),
    end: Math.min(maxBound, end + margin),
  }
}

export function makeOverviewTicks(
  start: number,
  end: number,
  bpPerPx: number,
  reversed = false,
) {
  // a zero or negative scale would ask for tens of millions of ticks and hang
  if (!(bpPerPx > 0)) {
    return []
  }
  const { majorPitch } = chooseGridPitch(bpPerPx, 120, 15)
  const firstTick = reversed
    ? Math.floor((end - 1) / majorPitch) * majorPitch
    : Math.ceil((start + 1) / majorPitch) * majorPitch
  const numTicks = reversed
    ? Math.floor((firstTick - start - 1) / majorPitch) + 1
    : Math.floor((end - firstTick) / majorPitch) + 1
  return Array.from({ length: Math.max(0, numTicks) }, (_, i) => {
    const genomicCoord = reversed
      ? firstTick - i * majorPitch
      : firstTick + i * majorPitch
    const offsetPx =
      bpOffsetInRegion({ start, end, reversed }, genomicCoord) / bpPerPx
    return { genomicCoord, offsetPx }
  })
}

export interface Tick {
  type: 'major' | 'minor'
  base: number
}

export function makeTicks(
  start: number,
  end: number,
  bpPerPx: number,
  includeMinor = true,
): Tick[] {
  const { majorPitch, minorPitch } = chooseGridPitch(bpPerPx, 120, 15)

  const margin = 20 * bpPerPx
  const minBase = start - margin + 1
  const maxBase = end + margin + 1

  const iterPitch = minorPitch || majorPitch
  const ticks: Tick[] = []
  for (
    let base = Math.floor(minBase / iterPitch) * iterPitch;
    base < Math.ceil(maxBase / iterPitch) * iterPitch + 1;
    base += iterPitch
  ) {
    if (!(base % majorPitch)) {
      ticks.push({ type: 'major', base: base - 1 })
    } else if (includeMinor) {
      ticks.push({ type: 'minor', base: base - 1 })
    }
  }
  return ticks
}

export function getBlockRefName(block: BaseBlock) {
  return block.type === 'ContentBlock' ? block.refName : undefined
}

export function showRefNameLabels<T>(
  blocks: T[],
  getRefName: (block: T) => string | undefined,
) {
  let prev: string | undefined
  return blocks.map(block => {
    const refName = getRefName(block)
    const show = refName !== undefined && refName !== prev
    prev = refName
    return show
  })
}

/**
 * A run of adjacent content blocks named by one scalebar refName label.
 */
interface RefNameRun {
  key: string
  assemblyName: string
  refName: string
  reversed: boolean
  offsetPx: number
  endPx: number
  firstRegionIndex: number
  lastRegionIndex: number
}

function sameRefNameRun(
  a: { assemblyName: string; refName: string; reversed?: boolean },
  b: { assemblyName: string; refName: string; reversed?: boolean },
) {
  return (
    a.refName === b.refName &&
    a.assemblyName === b.assemblyName &&
    !!a.reversed === !!b.reversed
  )
}

function refNameRuns(blocks: BaseBlock[]) {
  const runs: RefNameRun[] = []
  let current: RefNameRun | undefined
  for (const block of blocks) {
    if (
      block.type !== 'ContentBlock' ||
      block.displayedRegionIndex === undefined
    ) {
      current = undefined
    } else if (current !== undefined && sameRefNameRun(current, block)) {
      current.endPx = block.offsetPx + block.widthPx
      current.lastRegionIndex = block.displayedRegionIndex
    } else {
      current = {
        key: block.key,
        assemblyName: block.assemblyName,
        refName: block.refName,
        reversed: block.reversed,
        offsetPx: block.offsetPx,
        endPx: block.offsetPx + block.widthPx,
        firstRegionIndex: block.displayedRegionIndex,
        lastRegionIndex: block.displayedRegionIndex,
      }
      runs.push(current)
    }
  }
  return runs
}

function stickyRunIndex(runs: RefNameRun[], leftEdgePx: number) {
  return Math.max(
    0,
    runs.findLastIndex(run => run.offsetPx < leftEdgePx),
  )
}

export type RegionsOrientation = 'forward' | 'reversed' | 'mixed'

export function regionsOrientation(
  regions: { reversed?: boolean }[],
): RegionsOrientation {
  const first = !!regions[0]?.reversed
  return regions.every(r => !!r.reversed === first)
    ? first
      ? 'reversed'
      : 'forward'
    : 'mixed'
}

/**
 * ASCII only: measureText under-measures glyphs such as arrows, breaking the fit test
 */
const REV_MARKER = ' [rev]'

export const CAPTION_GAP = 4

const REF_NAME_LABEL_PADDING_PX = 7

export interface ScalebarRefNameLabel {
  key: string
  refName: string
  displayedRegionIndex: number
  lastDisplayedRegionIndex: number
  sticky: boolean
  transform: number
  maxWidth: number
  paddingLeft: number
  text: string
}

export function getScalebarRefNameLabels({
  blocks,
  offsetPx,
  prefix,
  orientation = 'forward',
}: {
  blocks: BaseBlock[]
  offsetPx: number
  prefix: string | undefined
  orientation?: RegionsOrientation
}) {
  const caption =
    [prefix, orientation === 'reversed' ? REV_MARKER.trim() : undefined]
      .filter(Boolean)
      .join(' ') || undefined
  const captionSpanPx = caption ? refNameLabelWidth(caption) + CAPTION_GAP : 0
  const runs = refNameRuns(blocks)
  const stickyIdx = stickyRunIndex(runs, offsetPx + captionSpanPx)
  const labels: ScalebarRefNameLabel[] = []

  for (const [i, run] of runs.slice(stickyIdx).entries()) {
    const sticky = i === 0
    const runStartPx = run.offsetPx - offsetPx
    const transform = sticky
      ? Math.max(captionSpanPx, runStartPx)
      : runStartPx - 1
    const paddingLeft = sticky ? 0 : REF_NAME_LABEL_PADDING_PX
    const maxWidth = run.endPx - offsetPx - transform - 1
    const text = (
      orientation === 'mixed' && run.reversed
        ? [`${run.refName}${REV_MARKER}`, run.refName]
        : [run.refName]
    ).find(candidate => maxWidth >= paddingLeft + refNameLabelWidth(candidate))
    if (text !== undefined) {
      labels.push({
        key: run.key,
        refName: run.refName,
        displayedRegionIndex: run.firstRegionIndex,
        lastDisplayedRegionIndex: run.lastRegionIndex,
        sticky,
        transform,
        maxWidth,
        paddingLeft,
        text,
      })
    }
  }
  return { labels, caption, captionSpanPx }
}

export function refNameLabelSpanPx(
  label: ScalebarRefNameLabel,
  fontFamily?: string,
) {
  return {
    left: label.transform,
    right:
      label.transform +
      label.paddingLeft +
      refNameLabelWidth(label.text, fontFamily),
  }
}

export function refNameLabelFitsInView(
  label: ScalebarRefNameLabel,
  widthPx: number,
  fontFamily?: string,
) {
  return refNameLabelSpanPx(label, fontFamily).right <= widthPx
}

export function regionMoveActions(idx: number, numRegions: number) {
  return [
    { when: idx > 0, label: 'Move left', to: idx - 1 },
    { when: idx < numRegions - 1, label: 'Move right', to: idx + 1 },
    { when: idx > 1, label: 'Move to far left', to: 0 },
    {
      when: idx < numRegions - 2,
      label: 'Move to far right',
      to: numRegions - 1,
    },
  ].flatMap(({ when, label, to }) => (when ? [{ label, to }] : []))
}

export function withRegionMoved(
  regions: Region[],
  from: number,
  to: number,
): RegionEdit {
  const out = [...regions]
  const [moved] = out.splice(from, 1)
  out.splice(to, 0, moved!)
  return {
    regions: out,
    newIndexOf: i =>
      i === from
        ? to
        : i - (i > from && i <= to ? 1 : 0) + (i >= to && i < from ? 1 : 0),
  }
}

export function withRegionRemoved(
  regions: Region[],
  index: number,
): RegionEdit {
  return {
    regions: regions.filter((_, i) => i !== index),
    newIndexOf: i => (i === index ? -1 : i > index ? i - 1 : i),
  }
}

export function withRegionsKept(
  regions: Region[],
  first: number,
  last: number,
): RegionEdit {
  return {
    regions: regions.slice(first, last + 1),
    newIndexOf: i => (i >= first && i <= last ? i - first : -1),
  }
}

export function withRegionReversed(
  regions: Region[],
  index: number,
): RegionEdit {
  return {
    regions: regions.map((region, i) =>
      i === index ? { ...region, reversed: !region.reversed } : region,
    ),
    newIndexOf: i => i,
  }
}

export function regionRunBounds(regions: Region[], index: number) {
  let first = index
  let last = index
  const anchor = regions[index]
  if (anchor !== undefined) {
    while (first > 0 && sameRefNameRun(regions[first - 1]!, anchor)) {
      first--
    }
    while (
      last < regions.length - 1 &&
      sameRefNameRun(regions[last + 1]!, anchor)
    ) {
      last++
    }
  }
  return { first, last }
}

export function labelFitsInBlock(
  leftPx: number,
  labelWidth: number,
  widthPx: number,
) {
  return leftPx >= 0 && leftPx + labelWidth <= widthPx
}

export const TICK_LABEL_FONT_SIZE = 11

export function tickLabelWidth(label: string, fontFamily?: string) {
  return measureText(label, TICK_LABEL_FONT_SIZE, fontFamily) + 4
}

export const REF_NAME_LABEL_FONT_SIZE = 11

/**
 * bold runs wider than the measured regular weight; round up so labels are not clipped
 */
const BOLD_WIDTH_FACTOR = 1.05

export function refNameLabelWidth(refName: string, fontFamily?: string) {
  return (
    measureText(refName, REF_NAME_LABEL_FONT_SIZE, fontFamily) *
    BOLD_WIDTH_FACTOR
  )
}

const REF_NAME_LABEL_INSET_PX = 3

export function overviewRefNameLabelWidth(refName: string) {
  return (
    REF_NAME_LABEL_INSET_PX +
    refNameLabelWidth(refName) +
    REF_NAME_LABEL_INSET_PX
  )
}

export function overviewRefNameLabel(
  block: { refName: string; reversed?: boolean; widthPx: number },
  orientation: RegionsOrientation,
) {
  const marked = `${block.refName}${REV_MARKER}`
  return orientation === 'mixed' &&
    block.reversed &&
    overviewRefNameLabelWidth(marked) <= block.widthPx
    ? marked
    : block.refName
}

const CYTOBAND_LABEL_GAP_PX = 9

export function cytobandLabelGutterWidth(refName: string) {
  return overviewRefNameLabelWidth(refName) + CYTOBAND_LABEL_GAP_PX
}

export function makeOverviewTickLabels({
  block,
  bpPerPx,
  refNameLabelPx,
}: {
  block: { start: number; end: number; reversed?: boolean; widthPx: number }
  bpPerPx: number
  refNameLabelPx: number
}) {
  const { start, end, reversed, widthPx } = block
  const labels = makeOverviewTicks(start, end, bpPerPx, reversed).flatMap(
    ({ genomicCoord, offsetPx }) => {
      const label = getTickDisplayStr(genomicCoord, bpPerPx)
      const fits =
        offsetPx >= refNameLabelPx &&
        labelFitsInBlock(offsetPx, tickLabelWidth(label), widthPx)
      return fits ? [{ genomicCoord, offsetPx, label }] : []
    },
  )
  return tickLabelsWorthDrawing(labels.length) ? labels : []
}

export interface BlockRun {
  offsetPx: number
  widthPx: number
  start: number
  end: number
  reversed: boolean
  refName: string
  isLeftEndOfDisplayedRegion: boolean
  labeled: boolean
}

export function groupContiguousBlocks(blocks: BaseBlock[]) {
  const runs: BlockRun[] = []
  let current: BlockRun | undefined
  let currentRegionIndex: number | undefined
  let prevBlock: ContentBlock | undefined
  for (const block of blocks) {
    if (block.type === 'ContentBlock') {
      if (
        current !== undefined &&
        currentRegionIndex === block.displayedRegionIndex
      ) {
        current.widthPx += block.widthPx
        current.start = Math.min(current.start, block.start)
        current.end = Math.max(current.end, block.end)
      } else {
        const { reversed } = block
        current = {
          offsetPx: block.offsetPx,
          widthPx: block.widthPx,
          start: block.start,
          end: block.end,
          reversed,
          refName: block.refName,
          isLeftEndOfDisplayedRegion: !!block.isLeftEndOfDisplayedRegion,
          labeled: prevBlock === undefined || !sameRefNameRun(prevBlock, block),
        }
        currentRegionIndex = block.displayedRegionIndex
        runs.push(current)
      }
      prevBlock = block
    } else {
      current = undefined
      currentRegionIndex = undefined
      prevBlock = undefined
    }
  }
  return runs
}

export function runRefNameLabelPx(
  runs: BlockRun[],
  orientation: RegionsOrientation = 'forward',
) {
  return runs.map(run =>
    run.labeled && run.isLeftEndOfDisplayedRegion
      ? REF_NAME_LABEL_PADDING_PX +
        refNameLabelWidth(
          orientation === 'mixed' && run.reversed
            ? `${run.refName}${REV_MARKER}`
            : run.refName,
        )
      : 0,
  )
}

export function makeBlockTicks(
  {
    start,
    end,
    reversed = false,
  }: { start: number; end: number; reversed?: boolean },
  bpPerPx: number,
  includeMinor = true,
) {
  return makeTicks(start, end, bpPerPx, includeMinor).map(tick => ({
    ...tick,
    x: bpOffsetInRegion({ start, end, reversed }, tick.base) / bpPerPx,
  }))
}

/**
 * Generate location objects for a set of parsed locstrings, which includes
 * translating the refNames to assembly-canonical refNames and adding the
 * 'parentRegion'. Throws for one that starts past the end of its sequence.
 *
 * Used by navToLocations and navToLocString
 *
 * @param regions - array of parsed location strings to generate locations for
 * @param assemblyManager - the assembly manager instance
 * @param assemblyName - optional assembly name to use for regions that don't
 * specify one
 * @param grow - optional multiplier to expand regions by (e.g., 0.2 adds 20%
 * padding on each side of the region). Useful for adding visual padding when
 * navigating to a feature
 */
export async function generateLocations({
  regions,
  assemblyManager,
  assemblyName,
  grow,
}: {
  regions: ParsedLocString[]
  assemblyManager: AssemblyManager
  assemblyName?: string
  grow?: number
}) {
  const backwards = regions.find(
    ({ start, end }) => start !== undefined && end !== undefined && start > end,
  )
  if (backwards) {
    throw new Error(
      `found start greater than end in ${assembleLocString(backwards)}`,
    )
  }
  return Promise.all(
    regions.map(async region => {
      const asmName = region.assemblyName || assemblyName
      if (!asmName) {
        throw new Error('no assembly provided')
      }
      const asm = await assemblyManager.waitForAssembly(asmName)
      const { refName } = region
      if (!asm) {
        throw new Error(`assembly ${asmName} not found`)
      }
      const { regions } = asm
      if (!regions) {
        throw new Error(`regions not loaded yet for ${asmName}`)
      }
      const canonicalRefName = asm.getCanonicalRefName(refName)
      if (!canonicalRefName) {
        throw new Error(`Could not find refName ${refName} in ${asm.name}`)
      }
      const parentRegion = regions.find(r => r.refName === canonicalRefName)
      if (!parentRegion) {
        throw new Error(`Could not find refName ${refName} in ${asmName}`)
      }
      assertStartsOnSequence(region, parentRegion)

      const { start, end } = region
      const expanded =
        grow && start !== undefined && end !== undefined
          ? expandRegion(start, end, grow)
          : undefined
      return {
        ...region,
        ...(expanded ? { start: expanded.start, end: expanded.end } : {}),
        assemblyName: asmName,
        parentRegion,
      }
    }),
  )
}

export function parseLocStrings(
  input: string,
  assemblyName: string,
  isValidRefName: (str: string, assemblyName: string) => boolean,
) {
  const inputs = splitLocStrings(input)
  const isRef = (ref: string, asm?: string) =>
    isValidRefName(ref, asm ?? assemblyName)
  try {
    return inputs.map(loc => parseLocString(loc, isRef))
  } catch (e) {
    const [refName, start = '', end = ''] = inputs
    if (
      e instanceof UnknownRefNameError &&
      inputs.length === 3 &&
      parseBpString(start) !== undefined &&
      parseBpString(end) !== undefined
    ) {
      return [parseLocString(`${refName}:${start}..${end}`, isRef)]
    }
    throw e
  }
}

export interface PaddingSpan {
  key: string
  x: number
  width: number
  kind: 'seam' | 'elided' | 'boundary'
}

// frozen: the one array is shared, so an in-place sort would persist
const NO_PADDING_SPANS = Object.freeze([]) as readonly PaddingSpan[]

export function getGridlineTicks({
  blocks,
  firstBlockOffset,
  bpPerPx,
}: {
  blocks: BaseBlock[]
  firstBlockOffset: number
  bpPerPx: number
}) {
  const ticks: { x: number; major: boolean }[] = []
  for (const run of groupContiguousBlocks(blocks)) {
    const runLeft = run.offsetPx - firstBlockOffset
    for (const { type, x } of makeBlockTicks(run, bpPerPx)) {
      if (x >= 0 && x <= run.widthPx) {
        ticks.push({ x: runLeft + x, major: type === 'major' })
      }
    }
  }
  return ticks
}

export function getScalebarLabels({
  blocks,
  firstBlockOffset,
  bpPerPx,
  orientation,
}: {
  blocks: BaseBlock[]
  firstBlockOffset: number
  bpPerPx: number
  orientation: RegionsOrientation
}) {
  const labels: { x: number; label: string; key: string }[] = []
  const runs = groupContiguousBlocks(blocks)
  const refNameLabelPx = runRefNameLabelPx(runs, orientation)
  for (const [i, run] of runs.entries()) {
    const runLeft = run.offsetPx - firstBlockOffset
    const startLabel = regionStartLabel(run, bpPerPx)
    const reservedPx = startLabel
      ? startLabel.x + tickLabelWidth(startLabel.label) / 2
      : refNameLabelPx[i]!
    const runLabels = []
    for (const { base, x } of makeBlockTicks(run, bpPerPx, false)) {
      const label = getTickDisplayStr(base + 1, bpPerPx)
      const w = tickLabelWidth(label)
      if (
        x - w / 2 >= reservedPx &&
        labelFitsInBlock(x - w / 2, w, run.widthPx)
      ) {
        runLabels.push({
          x: runLeft + x,
          label,
          key: `${run.offsetPx}-${base}`,
        })
      }
    }
    if (startLabel) {
      labels.push({
        x: runLeft + startLabel.x,
        label: startLabel.label,
        key: `${run.offsetPx}-start`,
      })
    }
    if (tickLabelsWorthDrawing(runLabels.length + (startLabel ? 1 : 0))) {
      labels.push(...runLabels)
    }
  }
  return labels
}

const REGION_START_LABEL_INSET_PX = 4

function regionStartLabel(run: BlockRun, bpPerPx: number) {
  const label = getTickDisplayStr(
    run.reversed ? run.end : run.start + 1,
    bpPerPx,
  )
  const w = tickLabelWidth(label)
  return run.isLeftEndOfDisplayedRegion &&
    !run.labeled &&
    labelFitsInBlock(REGION_START_LABEL_INSET_PX, w, run.widthPx)
    ? { label, x: REGION_START_LABEL_INSET_PX + w / 2 }
    : undefined
}

const SEAM_PX = 3
const HAIRLINE_SEAM_PX = 1
const NARROW_REGION_PX = 18

function isNarrowRegion(block: BaseBlock | undefined) {
  return (
    block?.type === 'ContentBlock' &&
    !!block.isLeftEndOfDisplayedRegion &&
    !!block.isRightEndOfDisplayedRegion &&
    block.widthPx < NARROW_REGION_PX
  )
}

// the next region carries on along the sequence, as a collapsed intron does; one
// out of order or turned around is a jump, and keeps the bar
function continuesSequence(block: BaseBlock, next: BaseBlock | undefined) {
  return (
    block.type === 'ContentBlock' &&
    next?.type === 'ContentBlock' &&
    block.refName === next.refName &&
    block.assemblyName === next.assemblyName &&
    block.reversed === next.reversed &&
    (block.reversed ? next.end <= block.start : next.start >= block.end)
  )
}

function seamWidthPx(block: BaseBlock, next: BaseBlock | undefined) {
  return isNarrowRegion(block) ||
    isNarrowRegion(next) ||
    continuesSequence(block, next)
    ? HAIRLINE_SEAM_PX
    : SEAM_PX
}

/**
 * returns one shared array when empty, so MobX's `===` stops the reaction chain
 */
export function getPaddingSpans(blocks: BaseBlock[], firstBlockOffset: number) {
  const spans: PaddingSpan[] = []
  for (const [i, block] of blocks.entries()) {
    const x = block.offsetPx - firstBlockOffset
    if (block.type === 'ContentBlock') {
      if (block.isRightEndOfDisplayedRegion) {
        spans.push({
          key: `${block.key}-sep`,
          x: x + block.widthPx - 1,
          width: seamWidthPx(block, blocks[i + 1]),
          kind: 'seam',
        })
      }
    } else {
      spans.push({
        key: block.key,
        x,
        width: block.widthPx,
        kind: block.type === 'ElidedBlock' ? 'elided' : 'boundary',
      })
    }
  }
  return spans.length > 0 ? spans : NO_PADDING_SPANS
}

export function calculateVisibleLocStrings(
  contentBlocks: ContentBlock[],
  nameAssembly = false,
) {
  const locs = contentBlocks.map(block => ({
    refName: block.refName,
    start: Math.round(block.start),
    end: Math.round(block.end),
    assemblyName: block.assemblyName,
    reversed: block.reversed,
  }))
  return nameAssembly
    ? locs.map(loc => assembleLocString(loc)).join(' ')
    : assembleLocStrings(locs)
}

const CHIP_INSET_PX = 3
const CHIP_GAP_PX = 4
const CHIP_ICON_PX = 30
const CHIP_FONT_PX = 12

/**
 * x of each highlight chip: its band's left edge, unless `labelRight`, the
 * first track's label, or a chip already moved clear of it, reaches past there.
 * A chip with no room left in the view keeps its band's edge, and so does one
 * whose band is off screen.
 */
export function placeHighlightChips(
  highlights: {
    coords: { left: number; width: number } | undefined
    label?: string
  }[],
  labelRight: number | undefined,
  viewWidth: number,
) {
  const lefts = highlights.map(h => (h.coords?.left ?? 0) + CHIP_INSET_PX)
  if (labelRight !== undefined) {
    let clear = labelRight + CHIP_GAP_PX
    const order = [...highlights.keys()].sort((a, b) => lefts[a]! - lefts[b]!)
    for (const i of order) {
      const { coords, label } = highlights[i]!
      const width =
        CHIP_ICON_PX +
        (label ? CHIP_GAP_PX + measureText(label, CHIP_FONT_PX) : 0)
      if (
        coords &&
        coords.left + coords.width > 0 &&
        lefts[i]! < clear &&
        clear + width <= viewWidth
      ) {
        lefts[i] = clear
        clear += width + CHIP_GAP_PX
      }
    }
  }
  return lefts
}
