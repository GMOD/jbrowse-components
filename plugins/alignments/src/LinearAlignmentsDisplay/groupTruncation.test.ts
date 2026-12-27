import { PAIR_DIRECTION_NUM, namesToBlock } from '@jbrowse/alignments-core'
import {
  SAM_FLAG_FIRST_IN_PAIR,
  SAM_FLAG_PAIRED,
  SAM_FLAG_SECOND_IN_PAIR,
} from '@jbrowse/cigar-utils'

import { laneExpandable } from './lanes.ts'
import {
  bootAlignmentsDisplay,
  makeEmptyAlignmentsResult,
  makeEmptyPileupData,
} from './testUtils.ts'

import type { WorkerPileupData } from '../RenderAlignmentDataRPC/types.ts'

// Boots a real LinearAlignmentsDisplay, because which cap clipped a lane is a
// property of the whole layout chain (`groupOrder` → `layoutGroupsToViewport` →
// `sections`), and the point of these tests is that the model's two truncation
// answers agree with what that chain actually laid out.
function createEnv() {
  console.warn = jest.fn()
  const { baseSession, mount } = bootAlignmentsDisplay()
  const asm = {
    initialized: true,
    regions: [
      { refName: 'ctgA', start: 0, end: 50_000, assemblyName: 'volvox' },
    ],
    getCanonicalRefName: (refName: string) => refName,
    getCanonicalRefName2: (refName: string) => refName,
  }
  const Session = baseSession.volatile(() => ({
    rpcManager: {
      call: jest.fn(() => Promise.resolve(makeEmptyAlignmentsResult())),
    },
    assemblyManager: {
      get: (name: string) => (name === 'volvox' ? asm : undefined),
      isValidRefName: () => true,
    },
  }))
  const { view, display } = mount(Session)
  view.setWidth(800)
  view.setDisplayedRegions([
    { assemblyName: 'volvox', start: 0, end: 10_000, refName: 'ctgA' },
  ])
  return display
}

// n reads all covering one span, so the layout has to stack them n rows deep and
// any row cap below n truncates.
function stackedReads(n: number): WorkerPileupData {
  const readPositions = new Uint32Array(n * 2)
  for (let i = 0; i < n; i++) {
    readPositions[i * 2] = 1000
    readPositions[i * 2 + 1] = 1100
  }
  return {
    ...makeEmptyPileupData(),
    readKeys: Array.from({ length: n }, (_, i) => `r${i}`),
    ...namesToBlock(Array.from({ length: n }, (_, i) => `read${i}`)),
    readPositions,
    readFlags: new Uint16Array(n),
    readMapqs: new Uint8Array(n),
    readStrands: new Int8Array(n).fill(1),
    readInsertSizes: new Float32Array(n),
    readPairOrientations: new Uint8Array(n),
    // One segment per read, spanning it. The collapsed layout tints DEPTH, and
    // it measures depth off the segments (a spliced read must not tint its own
    // intron), so a fixture with no segments collapses to a lane with no overlap
    // at all.
    segmentPositions: readPositions,
    segmentReadIndices: Uint32Array.from({ length: n }, (_, i) => i),
    segmentEdgeFlags: new Uint8Array(n).fill(3),
    numSegments: n,
  }
}

// `facet` is set BEFORE the data, because it is a tier-1 setting: setting it
// afterwards re-partitions the fetch and clears what was just seeded.
function seed(
  groups: { key: string; label: string; n: number; data?: WorkerPileupData }[],
  opts: { grouped?: boolean; collapseRows?: boolean; coverage?: boolean } = {},
) {
  const display = createEnv()
  if (opts.grouped || opts.collapseRows) {
    display.facetByField('strand')
  }
  if (opts.coverage === false) {
    display.setShowCoverage(false)
  }
  if (opts.collapseRows) {
    display.setCollapseSections(true)
  }
  display.setRpcData(
    0,
    {
      groups: groups.map(g => ({
        key: g.key,
        label: g.label,
        data: g.data ?? stackedReads(g.n),
      })),
    },
    {
      refName: 'ctgA',
      start: 0,
      end: 10_000,
      assemblyName: 'volvox',
    },
  )
  return display
}

// `rows` overlapping reads, one per row in start order, the one on `pairRow`
// the first mate of an RR pair whose second mate sits alone 5 kb on, so the
// connector between them dips from that row.
function readsWithPairOnRow(rows: number, pairRow: number): WorkerPileupData {
  const n = rows + 1
  const isPair = (i: number) => i === pairRow || i === rows
  const readPositions = new Uint32Array(n * 2)
  for (let i = 0; i < n; i++) {
    readPositions[i * 2] = i === rows ? 6000 : 1000 + i
    readPositions[i * 2 + 1] = i === rows ? 6100 : 1100 + i
  }
  return {
    ...stackedReads(n),
    ...namesToBlock(
      Array.from({ length: n }, (_, i) => (isPair(i) ? 'p' : `read${i}`)),
    ),
    readPositions,
    segmentPositions: readPositions,
    readFlags: Uint16Array.from({ length: n }, (_, i) =>
      isPair(i)
        ? SAM_FLAG_PAIRED |
          (i === rows ? SAM_FLAG_SECOND_IN_PAIR : SAM_FLAG_FIRST_IN_PAIR)
        : 0,
    ),
    readPairOrientations: Uint8Array.from({ length: n }, (_, i) =>
      isPair(i) ? PAIR_DIRECTION_NUM.RR : 0,
    ),
  }
}

const rowsIn = (display: ReturnType<typeof seed>, i: number) =>
  display.sections.sections[i]!.maxY
const clippedBy = (display: ReturnType<typeof seed>, key: string) =>
  display.laneFor(key)?.clippedBy
const expandable = (display: ReturnType<typeof seed>, key: string) =>
  laneExpandable(display.laneFor(key))
const ceilingClipped = (display: ReturnType<typeof seed>, key: string) =>
  display.laneFor(key)?.ceilingClipped ?? false
const anyCeilingClipped = (display: ReturnType<typeof seed>) =>
  display.lanes.some(l => l.ceilingClipped)

// A grouping can yield one section (one strand represented, a tag with a single
// value). That section is labelled and collapsible, but it lays out against the
// `pileup.maxLayoutHeight` cap, exactly as an ungrouped pileup does — there is
// no viewport split to expand out of. The chip's expand button banked an
// override of that same `pileup.maxLayoutHeight`, so it showed no extra read while silencing
// both truncation signals.
test('a lone section clipped at pileup.maxLayoutHeight offers the banner, not the chip', () => {
  const display = seed([{ key: '1', label: 'HP: 1', n: 40 }])
  display.setPileupMaxLayoutHeight(40)

  expect(display.showsGroupLabels).toBe(true)
  expect(display.isGrouped).toBe(false)
  expect(clippedBy(display, '1')).toBe('ceiling')
  expect(expandable(display, '1')).toBe(false)
  expect(anyCeilingClipped(display)).toBe(true)
})

// The banner's own action, which is the one that helps here.
test('raising pileup.maxLayoutHeight lays out the rows the ceiling was hiding', () => {
  const display = seed([{ key: '1', label: 'HP: 1', n: 40 }])
  display.setPileupMaxLayoutHeight(40)
  const clipped = rowsIn(display, 0)

  display.setPileupMaxLayoutHeight(6000)
  expect(rowsIn(display, 0)).toBeGreaterThan(clipped)
  expect(anyCeilingClipped(display)).toBe(false)
})

// Stacked lanes share the viewport, so their cap is a slice of it and expanding
// one really does raise it — this is the case the chip is for.
test('a lane clipped by its viewport slice offers the chip', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 40 },
    { key: '2', label: 'HP: 2', n: 40 },
  ])
  display.setPileupMaxLayoutHeight(400)
  expect(display.isGrouped).toBe(true)
  expect(clippedBy(display, '1')).toBe('budget')

  const clipped = rowsIn(display, 0)
  display.toggleGroupExpanded('1')
  expect(rowsIn(display, 0)).toBeGreaterThan(clipped)
  // and the affordance flips to "fit to view" rather than lingering
  expect(expandable(display, '1')).toBe(false)
  expect(display.laneFor('1')!.expanded).toBe(true)
  // the band is as tall as the reads it now stacks, not padded out to the
  // ceiling as a drag pads it
  expect(display.sections.sections[0]!.pileupHeight).toBe(
    rowsIn(display, 0) * display.rowHeight,
  )
})

// A stacked lane can still hit the display-wide ceiling, where expanding it is
// the same no-op. The banner has to speak for that case too — it used to be
// gated on there being at most one group, so nothing surfaced it at all.
test('a stacked lane clipped at pileup.maxLayoutHeight raises the banner', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 400 },
    { key: '2', label: 'HP: 2', n: 400 },
  ])
  display.setPileupMaxLayoutHeight(40)
  expect(display.isGrouped).toBe(true)
  expect(clippedBy(display, '1')).toBe('ceiling')
  expect(expandable(display, '1')).toBe(false)
  expect(anyCeilingClipped(display)).toBe(true)
})

// Nothing is drawn for the ceiling to clip on a coverage-only stack, so the
// banner offering to raise it is noise.
test('the truncation banner steps aside with the pileup hidden', () => {
  const display = seed([{ key: '1', label: 'HP: 1', n: 40 }])
  display.setPileupMaxLayoutHeight(40)
  expect(anyCeilingClipped(display)).toBe(true)

  display.setShowPileup(false)
  expect(anyCeilingClipped(display)).toBe(false)
})

// Both height affordances set a lane's own cap, so they are offered together:
// fit mode derives the read height to fill the display, which a lane's own cap
// contradicts.
test('the per-group height affordances are gated together', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 40 },
    { key: '2', label: 'HP: 2', n: 40 },
  ])
  expect(display.canSizeGroupHeights).toBe(true)

  display.setHeightMode('fit')
  expect(display.canSizeGroupHeights).toBe(false)

  display.setHeightMode('fixed')
  display.setShowPileup(false)
  expect(display.canSizeGroupHeights).toBe(false)
})

// A collapsed-to-one-row lane hides depth, and the chip expands it into a true
// stack — so it is a cap like the other three, and it says which one it is. The
// row-count reconstruction this replaced could only infer `'budget'` from the
// arithmetic (one row is below the ceiling), and would have said `'ceiling'`
// instead on a display whose ceiling was itself one row.
test('a lane collapsed to one row names the collapse as its cap', () => {
  const display = seed(
    [
      { key: '1', label: 'HP: 1', n: 40 },
      { key: '2', label: 'HP: 2', n: 40 },
    ],
    { collapseRows: true },
  )

  expect(display.collapseSections).toBe(true)
  expect(rowsIn(display, 0)).toBe(1)
  expect(clippedBy(display, '1')).toBe('collapse')
  // The chip's expand, because banking an override opts the lane out of the
  // collapse; the banner stays away, since no ceiling did this.
  expect(expandable(display, '1')).toBe(true)
  expect(ceilingClipped(display, '1')).toBe(false)
})

// A collapsed section lays its reads on one row whatever the sort, so "Sort
// by..." is offered only once some section stacks again.
test('sorting is blocked while every section is collapsed', () => {
  const display = seed(
    [
      { key: '1', label: 'HP: 1', n: 40 },
      { key: '2', label: 'HP: 2', n: 40 },
    ],
    { collapseRows: true },
  )
  expect(display.canSortReads).toBe(false)
  expect(display.sortReadsBlockedReason).toMatch(/one row/)

  display.toggleGroupExpanded('1')
  expect(display.canSortReads).toBe(true)

  // the expanded lane hidden, every drawn lane is one row again
  display.hideGroup('1')
  expect(display.canSortReads).toBe(false)
})

// Fit refuses lane sizing, so the label's expand is no way out there.
test("fit's collapsed-sort reason names only the collapse switch", () => {
  const display = seed(
    [
      { key: '1', label: 'HP: 1', n: 40 },
      { key: '2', label: 'HP: 2', n: 40 },
    ],
    { collapseRows: true },
  )
  expect(display.sortReadsBlockedReason).toMatch(/expand a group/)
  display.setHeightMode('fit')
  expect(display.sortReadsBlockedReason).toMatch(/Show groups as one row/)
  expect(display.sortReadsBlockedReason).not.toMatch(/expand/)
})

// A lane the user sized themselves still clips, and neither signal fires: what
// their own cap hides is their own doing. That used to be a second read of
// the lane sizes beside the classification; now the layout records
// whose cap it ran under, so the two cannot disagree about which lanes are
// overridden.
test('a lane clipped by its own override raises nothing', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 400 },
    { key: '2', label: 'HP: 2', n: 400 },
  ])
  display.setPileupMaxLayoutHeight(40)
  expect(clippedBy(display, '1')).toBe('ceiling')

  display.setGroupHeight('1', display.sections.sections[0]!.pileupHeight - 8)
  expect(clippedBy(display, '1')).toBe('override')
  expect(expandable(display, '1')).toBe(false)
  expect(ceilingClipped(display, '1')).toBe(false)
  // and its sibling, still on the shared budget, is unaffected
  expect(clippedBy(display, '2')).toBe('ceiling')
})

// "Show all" asked for every read, so where the ceiling still clips the lane
// the notice offering to raise it shows, and the chip offers the way back.
test('an expanded lane the ceiling clips keeps the ceiling notice', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 400 },
    { key: '2', label: 'HP: 2', n: 400 },
  ])
  display.setPileupMaxLayoutHeight(40)
  display.toggleGroupExpanded('1')
  expect(display.laneFor('1')!.expanded).toBe(true)
  expect(clippedBy(display, '1')).toBe('ceiling')
  expect(ceilingClipped(display, '1')).toBe(true)
  expect(expandable(display, '1')).toBe(false)
})

// Fit floors a read at 1px, so a pileup deeper than the cap's px still loses
// reads past it.
test('fit keeps the ceiling notice where the 1px floor stacks past the cap', () => {
  const display = seed([{ key: '1', label: 'HP: 1', n: 400 }])
  display.setPileupMaxLayoutHeight(300)
  display.setHeightMode('fit')
  expect(rowsIn(display, 0)).toBeLessThan(400)
  expect(clippedBy(display, '1')).toBe('ceiling')
  expect(ceilingClipped(display, '1')).toBe(true)
})

// The drag's own direction, on a lane with nothing left to reveal: it pads the
// band rather than pinning at the content, so the handle keeps tracking the
// pointer. Pinning read as the bar going dead — and in grow mode, where every
// lane shows all its reads, it was dead on every lane.
test("a drag past a fully-shown lane's content pads its band", () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 4 },
    { key: '2', label: 'HP: 2', n: 4 },
  ])
  const band = () => display.sections.sections[0]!.pileupHeight
  const below = () => display.sections.sections[1]!.sectionTop
  expect(clippedBy(display, '1')).toBeUndefined()
  const [content, top] = [band(), below()]

  display.setGroupHeight('1', content + 100)
  expect(band()).toBe(content + 100)
  // the lane below stacks under the padded band, so the whole stack grew with it
  expect(below()).toBe(top + 100)
  // padding hides nothing, so no truncation affordance appears
  expect(clippedBy(display, '1')).toBeUndefined()
  expect(rowsIn(display, 0)).toBe(rowsIn(display, 1))

  // and the chip's "fit to view" hands the padding back
  display.toggleGroupExpanded('1')
  expect(band()).toBe(content)
})

// Fit solves one read pitch from every lane's FULL row count, so a lane the
// layout still caps at its own override shows fewer rows than the pitch was
// solved for and leaves that much of the display blank. `setHeightMode` drops
// the overrides on the explicit switch, but the resolved mode also moves without
// it — a track reset clears the delta — and there `canSizeGroupHeights` has
// already taken away both surfaces that could clear one.
test('fit ignores a banked height override rather than clipping under it', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 400 },
    { key: '2', label: 'HP: 2', n: 400 },
  ])
  display.setPileupMaxLayoutHeight(4000)
  display.setGroupHeight('1', display.sections.sections[0]!.pileupHeight - 100)
  expect(clippedBy(display, '1')).toBe('override')

  // the mode arriving without setHeightMode, which is what leaves the override
  display.configuration.setSlot('heightMode', 'fit')
  expect(display.fitHeightToDisplay).toBe(true)
  expect(display.canSizeGroupHeights).toBe(false)

  expect(clippedBy(display, '1')).toBeUndefined()
  expect(display.groupSizesInEffect.has('1')).toBe(false)
  // 800 rows at the 1px floor overrun the display, so the stack scrolls
  // rather than clipping either lane
  expect(rowsIn(display, 0)).toBe(400)
  expect(rowsIn(display, 1)).toBe(400)
  expect(display.sections.contentHeight).toBeGreaterThan(display.height)

  // inert, not dropped — leaving fit hands the lane back its own cap
  display.configuration.setSlot('heightMode', 'fixed')
  expect(clippedBy(display, '1')).toBe('override')
  expect(display.groupSizesInEffect.has('1')).toBe(true)
})

// Fit's pitch is solved from the lanes' summed rows, so an equal slice per lane
// clipped a deep lane while a shallow one left its slice blank.
test('fit lays every lane out whole, however unevenly the reads split', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 5 },
    { key: '2', label: 'HP: 2', n: 30 },
    { key: '3', label: 'HP: 3', n: 60 },
  ])
  display.setHeightMode('fit')
  expect(display.isFitting).toBe(true)

  expect([0, 1, 2].map(i => rowsIn(display, i))).toEqual([5, 30, 60])
  expect(display.lanes.map(l => l.clippedBy)).toEqual([
    undefined,
    undefined,
    undefined,
  ])
  expect(display.sections.contentHeight).toBeCloseTo(display.height)
})

// A height drag writes a px per frame, and a lane's layout only changes at a
// row boundary. A frame inside one row has to leave every placement alone.
test('a height drag inside one row keeps the layout', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 400 },
    { key: '2', label: 'HP: 2', n: 400 },
  ])
  display.setPileupMaxLayoutHeight(4000)
  display.toggleGroupExpanded('1')
  const { rowHeight } = display
  display.setGroupHeight('1', 100 * rowHeight)
  // a drag over an expanded lane takes over its cap
  expect(display.laneFor('1')!.expanded).toBe(false)
  expect(rowsIn(display, 0)).toBe(100)
  const before = display.laidOutByGroupUncolored

  display.setGroupHeight('1', 100 * rowHeight + 1)
  expect(display.laidOutByGroupUncolored).toBe(before)

  display.setGroupHeight('1', 99 * rowHeight + 1)
  expect(rowsIn(display, 0)).toBe(99)
  expect(display.laidOutByGroupUncolored).not.toBe(before)
})

test('a lane height floors at one row', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 400 },
    { key: '2', label: 'HP: 2', n: 400 },
  ])
  display.setGroupHeight('1', -500)
  expect(display.groupSizes.get('1')).toBe(display.rowHeight)
})

// A sparse lane between two dense ones donates its spare rows to both. Sizing
// any of the three, as the first frame of a height drag does, used to re-split
// that spare across the rest, moving the lanes above the handle a row out from
// under the pointer.
test.each(['1', '2', '3'])('sizing lane %s moves no other lane', key => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 400 },
    { key: '2', label: 'HP: 2', n: 2 },
    { key: '3', label: 'HP: 3', n: 400 },
  ])
  const heights = () =>
    display.renderSections
      .filter(s => s.groupKey !== key)
      .map(s => s.pileupHeight)
  const before = heights()
  const sized = display.renderSections.find(s => s.groupKey === key)!

  display.setGroupHeight(key, sized.pileupHeight + 1)
  expect(heights()).toEqual(before)
  display.setGroupHeight(key, sized.pileupHeight - 20)
  expect(heights()).toEqual(before)
})

// With coverage hidden a section can be shorter than the band its label chip
// floors it at, and the divider below it stops there. A handle at the pileup
// bottom went on up into the lane, off the line it was dragging.
test('a lane height floors at its label chip with coverage hidden', () => {
  const display = seed(
    [
      { key: '1', label: 'HP: 1', n: 400 },
      { key: '2', label: 'HP: 2', n: 400 },
    ],
    { coverage: false },
  )
  display.setGroupHeight('1', 1)
  const section = display.renderSections[0]!
  expect(display.groupSizes.get('1')).toBe(display.minSectionHeight)
  expect(section.pileupHeight).toBe(section.height)
})

// A dip below a lane's last row draws over what is under it, so a sized lane
// gives up no row to it, and the dip ends by the bottom of the display.
test('a sized lane keeps every row its size holds under a dipping connector', () => {
  const display = seed([
    { key: '1', label: 'HP: 1', n: 0, data: readsWithPairOnRow(14, 6) },
  ])
  display.setShowConnectors(true)
  const size = 10 * display.rowHeight
  display.setGroupHeight('1', size)

  const section = display.renderSections[0]!
  expect(section.height).toBe(section.pileupTop + size)
  expect(rowsIn(display, 0)).toBe(10)
  const [drawn] = display.connectorPairSections
  expect(drawn!.pairs).toHaveLength(1)
  expect(drawn!.dipFloor).toBe(
    Math.max(display.sections.contentHeight, display.height) -
      section.pileupTop,
  )
})

// jbrowse-img's `sortAt` counts the reads it keys; a hidden lane's are not drawn
// and leave its count
test('nonReferenceAt counts only the lanes not hidden', () => {
  const withSnp = (n: number): WorkerPileupData => ({
    ...stackedReads(n),
    coverageStartPos: 1000,
    coverageDepths: new Float32Array(100).fill(n),
    mismatchPositions: new Uint32Array(n).fill(1050),
    mismatchBases: new Uint8Array(n).fill(67),
  })
  const display = seed(
    [
      { key: '1', label: 'HP: 1', n: 3, data: withSnp(3) },
      { key: '2', label: 'HP: 2', n: 5, data: withSnp(5) },
    ],
    { grouped: true },
  )
  const at = () => display.nonReferenceAt({ field: 'base', pos: 1050 })
  expect(at()).toEqual({ count: 8, depth: 8 })

  display.hideGroup('2')
  expect(at()).toEqual({ count: 3, depth: 3 })
})
