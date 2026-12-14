import { recordPath } from '@jbrowse/render-core/marks'
import { recordingContext } from '@jbrowse/render-core/marks/drawAgainstHit'
import { canvasWideBlock } from '@jbrowse/render-core/renderBlock'

import { drawAlignmentsToCtx } from '../renderers/Canvas2DAlignmentsRenderer.ts'
import { ARC_LINK_MARKS, arcBandState } from '../renderers/arcMarks.ts'
import { createTestAlignmentsDisplay, oneReadWithMate } from '../testUtils.ts'

import type { RecordedOp } from '@jbrowse/render-core/marks/drawAgainstHit'

// An arc whose two feet are in DIFFERENT displayed regions, through the model's
// own chain rather than through a hand-built argument.
//
// The whole point of routing it this way is the band: `computeStackedSections`
// reserves the arc strip from `hasArcs`, and a lane whose every arc crosses a
// seam once reserved NO band, because the reservation read only the
// per-region half of compute's output.
//
// Two regions either side of a breakpoint is not a corner case; it is the view
// read connections exist for.
function twoRegionDisplay() {
  return createTestAlignmentsDisplay({
    config: { readConnections: { show: true } },
    view: { bpPerPx: 10, offsetPx: 0 },
    regions: [
      { end: 1500, groups: [{ data: oneReadWithMate(2000) }] },
      { start: 1500, groups: [{ data: {} }] },
    ],
  }).display
}

test('a cross-region arc is one connection, filed under its first foot and placed through its second', () => {
  const display = twoRegionDisplay()
  for (const regionMap of display.arcsByGroup.values()) {
    for (const data of regionMap.values()) {
      expect(data.numArcs).toBe(0)
    }
  }
  expect(display.crossRegionArcsByGroup.get('')).toHaveLength(1)
  const feeds = display.themed.sourceSections[0]!.arcFeeds
  expect(feeds.get(0)!.links.count).toBe(1)
  expect(feeds.get(0)!.links.x2Region[0]).toBe(1)
  expect(feeds.get(1)?.links.count ?? 0).toBe(0)
})

test('and the band is still reserved for it', () => {
  // The regression this file exists for: the strip is reserved from the ink a
  // lane has, and after the split that lane's ink is entirely in the overlay.
  const display = twoRegionDisplay()
  expect(display.renderSections[0]!.arcBand?.height).toBeGreaterThan(0)
})

test('and its color still keys a legend swatch', () => {
  // The same failure one level over, and the second of the two the split broke
  // at once: `arcLegendCategories` walked `arcsByGroup`, so a lane whose every
  // arc crossed a seam painted colors the key did not name.
  const display = twoRegionDisplay()
  display.setShowLegend(true)
  expect(display.arcLegendCategories.size).toBeGreaterThan(0)
})

test('and it draws, with both feet on their own region', () => {
  const display = twoRegionDisplay()
  const { renderState } = display
  const recorder = recordPath()
  ARC_LINK_MARKS[1]!.paintBlock(
    recorder.ctx,
    display.themed.sourceSections[0]!.arcFeeds.get(0)!,
    canvasWideBlock(0, renderState.canvasWidth),
    arcBandState(renderState, renderState.sections[0]!)!,
  )
  // The two feet straddle the seam, which is the claim the picture makes and
  // the one a per-block pass could not: at bpPerPx 10 with the first region
  // 0..1500, the seam sits at 150px, and the arc reaches from 100 to 200.
  const xs = [...recorder.d.matchAll(/[ML](-?[\d.e]+) /g)].map(m =>
    Number(m[1]),
  )
  expect(Math.min(...xs)).toBeCloseTo(100, 0)
  expect(Math.max(...xs)).toBeCloseTo(200, 0)
})

test('a single-region view has none of this', () => {
  // The control the cases above need. Without it they are also satisfied by a
  // partition that files every arc as cross-region.
  const { display } = createTestAlignmentsDisplay({
    config: { readConnections: { show: true } },
    view: { bpPerPx: 10, offsetPx: 0 },
    regions: [{ groups: [{ data: oneReadWithMate(2000) }] }],
  })
  expect(display.crossRegionArcsByGroup.get('')).toHaveLength(0)
  expect(display.arcsByGroup.get('')!.get(0)!.numArcs).toBe(1)
  expect(
    display.themed.sourceSections[0]!.arcFeeds.get(0)!.links.x2Region[0],
  ).toBe(0)
  expect(display.renderSections[0]!.arcBand?.height).toBeGreaterThan(0)
})

// Two windows with the mate between them, on no displayed region: the view a
// multi-locus SV session is, where a pair straddles every window edge.
function straddlingDisplay() {
  return createTestAlignmentsDisplay({
    config: { readConnections: { show: true } },
    view: { bpPerPx: 10, offsetPx: 0 },
    regions: [
      { end: 1500, groups: [{ data: oneReadWithMate(2000) }] },
      { start: 5000, groups: [{ data: {} }] },
    ],
  }).display
}

// Each stroke's x extent and the x range the clip allowed while it was made.
function strokesUnderClip(ops: readonly RecordedOp[]) {
  let clip: [number, number] = [-Infinity, Infinity]
  const saved: [number, number][] = []
  let rect = clip
  let xs: number[] = []
  const strokes: { xs: number[]; clip: [number, number] }[] = []
  for (const o of ops) {
    if (o.op === 'save') {
      saved.push(clip)
    } else if (o.op === 'restore') {
      clip = saved.pop()!
    } else if (o.op === 'rect') {
      rect = [o.args[0], o.args[0] + o.args[2]]
    } else if (o.op === 'clip') {
      clip = [Math.max(clip[0], rect[0]), Math.min(clip[1], rect[1])]
    } else if (o.op === 'beginPath') {
      xs = []
    } else if (o.op === 'moveTo' || o.op === 'lineTo') {
      xs.push(o.args[0])
    } else if (o.op === 'ellipse') {
      xs.push(o.args[0] - o.args[2], o.args[0] + o.args[2])
    } else if (o.op === 'stroke') {
      strokes.push({ xs, clip })
    }
  }
  return strokes
}

test('an arc whose mate no window shows runs off its own block, clipped, not as a stem', () => {
  const display = straddlingDisplay()
  const feed = display.themed.sourceSections[0]!.arcFeeds.get(0)!
  expect(feed.ticks.count).toBe(0)
  expect(feed.links.count).toBe(0)
  expect(feed.clippedLinks.count).toBe(1)
  expect(feed.clippedLinks.x2Region[0]).toBe(0)

  const { ctx, ops } = recordingContext()
  drawAlignmentsToCtx(
    ctx,
    {
      sections: display.themed.sourceSections,
    },
    display.renderBlocks,
    display.renderState,
  )
  const strokes = strokesUnderClip(ops)
  // The mate at 2000 bp lies along region 0's axis past that block's right
  // edge, where the second window begins.
  const own = display.renderState.linkRegions[0]!
  const blockEnd = display.renderBlocks.find(
    b => b.displayedRegionIndex === 0,
  )!.screenEndPx
  const mateX = own.anchorPx + (2000 - own.anchorBp) * own.signedPxPerBp
  expect(mateX).toBeGreaterThan(blockEnd)
  const arcStroke = strokes.find(s => Math.max(...s.xs) > blockEnd)
  expect(Math.max(...arcStroke!.xs)).toBeCloseTo(mateX, 0)
  expect(arcStroke!.clip[1]).toBeLessThanOrEqual(Math.ceil(blockEnd))
})
