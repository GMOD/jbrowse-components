import { SimpleFeature } from '@jbrowse/core/util'
import {
  navToMultiLevelBreak,
  navToSingleLevelBreak,
  singleLevelFocusedSnapshotFromBreakendFeature,
} from '@jbrowse/sv-core'
import { createTestSession } from '@jbrowse/web/testUtils'
import { autorun, when } from 'mobx'

import type { BreakpointViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const CTG_LEN = 100_000

// Two contigs of a round 100kb each, so every expected bpPerPx below is exact
// arithmetic rather than a tolerance.
const assembly = {
  name: 'volvox',
  // the BAM's spelling of each contig, which a read's SA tag names a stop by
  refNameAliases: {
    adapter: {
      type: 'FromConfigAdapter',
      features: [
        { refName: 'ctgA', uniqueId: 'alias1', aliases: ['A'] },
        { refName: 'ctgB', uniqueId: 'alias2', aliases: ['B'] },
      ],
    },
  },
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: 'volvox_refseq',
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: ['ctgA', 'ctgB'].map(refName => ({
        refName,
        uniqueId: `volvox-${refName}`,
        start: 0,
        end: CTG_LEN,
        seq: 'a'.repeat(CTG_LEN),
      })),
    },
  },
}

// A BND record: `pos` is its own end, `alt` names the mate's, VCF-1-based.
function breakend(refName: string, pos: number, alt: string) {
  return new SimpleFeature({
    uniqueId: 'bnd1',
    refName,
    start: pos,
    end: pos + 1,
    name: 'bnd1',
    ALT: [alt],
  })
}

// The nav helpers add the view themselves, so the width a sub-view needs before
// it can report `initialized` has to be given to whatever view turns up — which
// is what the React container does in the app. An autorun rather than a
// one-shot: a relaunch can REPLACE the view mid-flight, and the replacement
// arrives unmeasured too.
async function withWidth<T>(
  session: ReturnType<typeof createTestSession>,
  body: () => Promise<T>,
) {
  const dispose = autorun(() => {
    for (const v of session.views) {
      if (v.type === 'BreakpointSplitView') {
        ;(v as unknown as BreakpointViewModel).setWidth(800)
      }
    }
  })
  try {
    return await body()
  } finally {
    dispose()
  }
}

function splitViews(session: ReturnType<typeof createTestSession>) {
  return session.views.filter(v => v.type === 'BreakpointSplitView')
}

// `moveTo` rounds its scroll to a whole pixel, so an edge lands within one
// pixel of the coordinate asked for and no closer. Assert that, rather than a
// bp tolerance that has to be re-guessed per zoom level.
function expectEdgeAt(
  edge: { coord: number },
  expected: number,
  bpPerPx: number,
) {
  expect(Math.abs(edge.coord - expected)).toBeLessThanOrEqual(bpPerPx)
}

async function launch(
  session: ReturnType<typeof createTestSession>,
  args: Parameters<typeof navToSingleLevelBreak>[0],
) {
  await withWidth(session, () => navToSingleLevelBreak(args))
  return (splitViews(session)[0] as unknown as BreakpointViewModel).views[0]!
}

function setup() {
  const session = createTestSession()
  session.addAssemblyConf(assembly)
  return session
}

test('encompassing frames the padded span, in bp rather than pixels', async () => {
  const session = setup()
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    // ctgA:60000 joined to ctgB:20000 (0-based)
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
    windowSize: 5000,
  })

  // whole contigs, in the order the record names them
  expect(lgv.displayedRegions.map(r => r.refName)).toEqual(['ctgA', 'ctgB'])

  // 55000..end of ctgA (45000bp) plus 0..25000 of ctgB = 70000bp over 800px.
  // Reading the second end's `offsetPx` as a bp offset instead double-counted
  // all of ctgA and gave 212.5.
  expect(lgv.bpPerPx).toBeCloseTo(70_000 / 800, 6)

  const left = lgv.pxToBp(0)
  expect(left.refName).toBe('ctgA')
  expectEdgeAt(left, 55_000, lgv.bpPerPx)

  const right = lgv.pxToBp(lgv.width)
  expect(right.refName).toBe('ctgB')
  expectEdgeAt(right, 25_000, lgv.bpPerPx)
})

test('encompassing handles a mate upstream of the record on one contig', async () => {
  const session = setup()
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    // the other half of a reciprocal pair: ctgA:60000 joined back to ctgA:20000
    feature: breakend('ctgA', 60_000, '[ctgA:20001[A'),
    windowSize: 5000,
  })

  expect(lgv.displayedRegions.map(r => r.refName)).toEqual(['ctgA'])

  // 15000..65000. Handed to moveTo in record order the span is negative, which
  // it does not refuse — it zooms to minBpPerPx and scrolls somewhere else.
  expect(lgv.bpPerPx).toBeCloseTo(50_000 / 800, 6)
  expectEdgeAt(lgv.pxToBp(0), 15_000, lgv.bpPerPx)
  expectEdgeAt(lgv.pxToBp(lgv.width), 65_000, lgv.bpPerPx)
})

test('a mate upstream on one contig still gets two focused windows', async () => {
  const { snap } = await singleLevelFocusedSnapshotFromBreakendFeature({
    session: setup(),
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, '[ctgA:20001[A'),
    windowSize: 5000,
  })

  // Built in record order the two windows are [0,65001] and [15000,100000],
  // which overlap and merge into the whole contig — so the elided middle of the
  // rearrangement is exactly what the row shows.
  expect(snap.views[0]!.displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: 25_001 }),
    expect.objectContaining({ refName: 'ctgA', start: 55_000, end: CTG_LEN }),
  ])
})

test('a same-contig pair a few windows apart keeps its middle hidden', async () => {
  const { snap } = await singleLevelFocusedSnapshotFromBreakendFeature({
    session: setup(),
    assemblyName: 'volvox',
    feature: breakend('ctgA', 40_000, 'A[ctgA:55001['),
    windowSize: 5000,
  })

  expect(snap.views[0]!.displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: 45_001 }),
    expect.objectContaining({ refName: 'ctgA', start: 50_000, end: CTG_LEN }),
  ])
})

test('a same-contig pair whose windows overlap is one region', async () => {
  const { snap } = await singleLevelFocusedSnapshotFromBreakendFeature({
    session: setup(),
    assemblyName: 'volvox',
    feature: breakend('ctgA', 40_000, 'A[ctgA:48001['),
    windowSize: 5000,
  })

  expect(snap.views[0]!.displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: CTG_LEN }),
  ])
})

// The panels turn by the rule the spreadsheet row menu's `pairedEndsLocString`
// already applied to the same junction, so the two routes to it agree on which
// way it reads. `]ctgB:20001]A` keeps the sequence to the RIGHT of ctgA:60000
// and to the LEFT of ctgB:20000, so both panels turn.
test('each panel is turned the way the join reads across the seam', async () => {
  const { snap } = await singleLevelFocusedSnapshotFromBreakendFeature({
    session: setup(),
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, ']ctgB:20001]A'),
    windowSize: 5000,
  })

  expect(snap.views[0]!.displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', reversed: true }),
    expect.objectContaining({ refName: 'ctgB', reversed: true }),
  ])
})

// A turned region keeps the other side of its breakend, so the junction still
// sits beside the seam. Trimmed as if unturned, ctgA kept [0, 65001] and read
// from 65001 down to 0 — the junction 60 kb from the seam, off screen.
test('a turned panel keeps the side of its breakend that faces the seam', async () => {
  const { snap } = await singleLevelFocusedSnapshotFromBreakendFeature({
    session: setup(),
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, ']ctgB:20001]A'),
    windowSize: 5000,
  })

  expect(snap.views[0]!.displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 55_000, end: CTG_LEN }),
    expect.objectContaining({ refName: 'ctgB', start: 0, end: 25_001 }),
  ])
})

test('a focused launch of a turned pair centres on both junctions', async () => {
  const session = setup()
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, ']ctgB:20001]A'),
    windowSize: 5000,
    focusOnBreakends: true,
  })
  const left = lgv.pxToBp(0)
  const right = lgv.pxToBp(lgv.width)
  expect(left.refName).toBe('ctgA')
  expect(right.refName).toBe('ctgB')
  expectEdgeAt(left, 65_000, lgv.bpPerPx)
  expectEdgeAt(right, 15_000, lgv.bpPerPx)
})

// The pair the k562 BCR--ABL1 figure opens: each end already runs into the
// join, so turning either would read it backwards.
test('an end already running into the join leaves its panel alone', async () => {
  const { snap } = await singleLevelFocusedSnapshotFromBreakendFeature({
    session: setup(),
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
    windowSize: 5000,
  })

  expect(snap.views[0]!.displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', reversed: false }),
    expect.objectContaining({ refName: 'ctgB', reversed: false }),
  ])
})

// One contig turns nothing, whatever the record says it keeps: the row is
// sorted into genomic order and its windows merge where they touch, so the
// record does not decide which panel its own end is on. `[ctgA:20001[A` keeps
// the sequence to the right at both ends, which is the turn this drops.
test('a same-contig pair turns no panel', async () => {
  const { snap } = await singleLevelFocusedSnapshotFromBreakendFeature({
    session: setup(),
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, '[ctgA:20001[A'),
    windowSize: 5000,
  })

  expect(
    snap.views[0]!.displayedRegions.map(
      r => (r as { reversed?: boolean }).reversed,
    ),
  ).toEqual([false, false])
})

// A window of each region outside each junction: the kept arm, the junction,
// the flank to the seam, and the same mirrored. Zoomed to twice the window,
// the old frame showed only the two flanks, with both junctions on its edges.
test('a focused launch shows a window outside each junction', async () => {
  const session = setup()
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
    windowSize: 5000,
    focusOnBreakends: true,
  })
  expectEdgeAt(lgv.pxToBp(0), 55_000, lgv.bpPerPx)
  expectEdgeAt(lgv.pxToBp(lgv.width), 25_000, lgv.bpPerPx)
})

test('an encompassing launch pads a turned region on its screen side', async () => {
  const session = setup()
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, ']ctgB:20001]A'),
    windowSize: 5000,
  })
  expectEdgeAt(lgv.pxToBp(0), 65_000, lgv.bpPerPx)
  expectEdgeAt(lgv.pxToBp(lgv.width), 15_000, lgv.bpPerPx)
})

const STABLE_ID = 'reused_volvox_breakpointsplitview'

// A launcher with no source view to copy tracks from: the SV inspector's chord
// clicks, the spreadsheet's row menu.
test('a relaunch with no tracks to apply re-navigates the same view', async () => {
  const session = setup()
  const args = {
    session,
    assemblyName: 'volvox',
    stableViewId: STABLE_ID,
    windowSize: 5000,
  }
  await launch(session, {
    ...args,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  })
  const first = splitViews(session)[0]!

  await launch(session, {
    ...args,
    feature: breakend('ctgA', 30_000, 'A[ctgB:70001['),
  })

  // the same node, not a rebuilt one, and it moved to the second record
  expect(splitViews(session)[0]).toBe(first)
  const lgv = (first as unknown as BreakpointViewModel).views[0]!
  expect(lgv.bpPerPx).toBeCloseTo(150_000 / 800, 6)
  expectEdgeAt(lgv.pxToBp(0), 25_000, lgv.bpPerPx)
})

// The dialog's "Copy tracks" is a decision about how the panels are BUILT, so
// applying it on a relaunch means rebuilding — in the slot the view already
// holds, rather than at the bottom of the session.
test('a relaunch that names a track set rebuilds the view in its slot', async () => {
  const session = setup()
  const args = {
    session,
    assemblyName: 'volvox',
    stableViewId: STABLE_ID,
    windowSize: 5000,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  }
  await launch(session, { ...args, tracks: [] })
  const first = splitViews(session)[0]!
  session.addView('LinearGenomeView', {})
  expect(session.views.indexOf(first)).toBe(0)

  await launch(session, { ...args, tracks: [] })

  const second = splitViews(session)[0]!
  expect(second).not.toBe(first)
  expect(second.id).toBe(STABLE_ID)
  // the slot, not appended below the view the reader was looking at
  expect(session.views.indexOf(second)).toBe(0)
  expect(session.views).toHaveLength(2)
})

test('a chain of a different length replaces the view in its slot', async () => {
  const session = setup()
  const args = {
    session,
    assemblyName: 'volvox',
    stableViewId: STABLE_ID,
    windowSize: 5000,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  }
  await withWidth(session, () => navToMultiLevelBreak(args))
  const first = splitViews(session)[0]!
  session.addView('LinearGenomeView', {})
  expect((first as unknown as BreakpointViewModel).views).toHaveLength(2)

  await withWidth(session, () =>
    navToMultiLevelBreak({
      ...args,
      stops: [
        { refName: 'ctgA', pos: 60_000 },
        { refName: 'ctgB', pos: 20_000 },
        { refName: 'ctgA', pos: 10_000 },
      ],
    }),
  )

  const second = splitViews(session)[0]!
  expect(second).not.toBe(first)
  expect((second as unknown as BreakpointViewModel).views).toHaveLength(3)
  expect(session.views.indexOf(second)).toBe(0)
  expect(session.views).toHaveLength(2)
})

function featureTrack(trackId: string) {
  return {
    type: 'FeatureTrack',
    trackId,
    name: trackId,
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  }
}

function panelTrackIds(view: unknown) {
  return (view as BreakpointViewModel).views.map(v =>
    v.tracks.map(t => t.configuration.trackId),
  )
}

// The panels' feature tracks fetch after the views settle, so a test that
// ends first leaves the fetch to land on a torn-down environment
function displaysSettled(session: ReturnType<typeof createTestSession>) {
  return when(() =>
    splitViews(session).every(view =>
      (view as unknown as BreakpointViewModel).views.every(panel =>
        panel.tracks.every(track => track.displays.every(displaySettled)),
      ),
    ),
  )
}

// a display that fetches has landed its fetch for the region on screen
function displaySettled(display: object) {
  return (
    !('isLoadingOrCanceled' in display && display.isLoadingOrCanceled) &&
    (!('phaseViewportCurrent' in display) || !!display.phaseViewportCurrent)
  )
}

const threeStops = [
  { refName: 'ctgA', pos: 60_000 },
  { refName: 'ctgB', pos: 20_000 },
  { refName: 'ctgA', pos: 10_000 },
]

function stackedArgs(session: ReturnType<typeof createTestSession>) {
  session.addSessionTrackConf(featureTrack('calls'))
  session.addSessionTrackConf(featureTrack('reads'))
  return {
    session,
    assemblyName: 'volvox',
    stableViewId: STABLE_ID,
    windowSize: 5000,
    defaultTrackIds: ['calls'],
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  }
}

test('a chain of a different length keeps the tracks the reader opened', async () => {
  const session = setup()
  const args = stackedArgs(session)
  await withWidth(session, () => navToMultiLevelBreak(args))
  const first = splitViews(session)[0] as unknown as BreakpointViewModel
  expect(panelTrackIds(first)).toEqual([['calls'], ['calls']])
  await first.views[0]!.launchTrack('reads')

  await withWidth(session, () =>
    navToMultiLevelBreak({ ...args, stops: threeStops }),
  )

  expect(panelTrackIds(splitViews(session)[0])).toEqual([
    ['calls', 'reads'],
    ['calls', 'reads'],
    ['calls', 'reads'],
  ])
  await displaysSettled(session)
})

test('a default track the reader closed stays closed across a rebuild', async () => {
  const session = setup()
  const args = stackedArgs(session)
  await withWidth(session, () => navToMultiLevelBreak(args))
  const first = splitViews(session)[0] as unknown as BreakpointViewModel
  first.views[0]!.hideTrack('calls')

  await withWidth(session, () =>
    navToMultiLevelBreak({ ...args, stops: threeStops }),
  )

  expect(panelTrackIds(splitViews(session)[0])).toEqual([[], [], []])
  await displaysSettled(session)
})

test('a one-row relaunch of a stacked view rebuilds it with its tracks', async () => {
  const session = setup()
  const args = stackedArgs(session)
  await withWidth(session, () => navToMultiLevelBreak(args))

  await launch(session, args)

  expect(panelTrackIds(splitViews(session)[0])).toEqual([['calls']])
  await displaysSettled(session)
})

test('every stop opens a panel centred on it at the window the reader set', async () => {
  const session = setup()
  const stops = [
    { refName: 'ctgA', pos: 60_000 },
    { refName: 'ctgB', pos: 20_000 },
    { refName: 'ctgA', pos: 10_000 },
  ]
  await withWidth(session, () =>
    navToMultiLevelBreak({
      session,
      assemblyName: 'volvox',
      windowSize: 5000,
      feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
      stops,
    }),
  )
  const view = splitViews(session)[0] as unknown as BreakpointViewModel
  expect(view.views).toHaveLength(3)
  const bpPerPx = (5000 * 2) / 800
  for (const [idx, stop] of stops.entries()) {
    const lgv = view.views[idx]!
    expect(lgv.bpPerPx).toBeCloseTo(bpPerPx, 6)
    const centre = lgv.pxToBp(lgv.width / 2)
    expect(centre.refName).toBe(stop.refName)
    expectEdgeAt(centre, stop.pos, bpPerPx)
  }
})

// A split read's segments name their contigs the way the BAM does, which the
// assembly may know only as an alias. The record's own ends were already
// resolved; a stop spelled `A` failed with "region A not found".
test("a stop in the file's spelling resolves to the assembly's contig", async () => {
  const session = setup()
  await withWidth(session, () =>
    navToMultiLevelBreak({
      session,
      assemblyName: 'volvox',
      windowSize: 5000,
      feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
      stops: [
        { refName: 'A', pos: 60_000 },
        { refName: 'B', pos: 20_000 },
      ],
    }),
  )
  const view = splitViews(session)[0] as unknown as BreakpointViewModel
  expect(
    view.views.map(v => [...new Set(v.displayedRegions.map(r => r.refName))]),
  ).toEqual([['ctgA'], ['ctgB']])
  expectEdgeAt(view.views[1]!.pxToBp(400), 20_000, view.views[1]!.bpPerPx)
})

// A split read with a supplementary piece on a decoy the assembly lacks failed
// the whole launch, though the view could place every other piece.
test('a stop on a contig the assembly lacks gets no panel and the rest open', async () => {
  const session = setup()
  await withWidth(session, () =>
    navToMultiLevelBreak({
      session,
      assemblyName: 'volvox',
      windowSize: 5000,
      feature: new SimpleFeature({
        uniqueId: 'read1',
        refName: 'ctgA',
        start: 59_000,
        end: 60_000,
        strand: 1,
        mate: { refName: 'hs37d5', start: 100, end: 900, strand: 1 },
      }),
      stops: [
        { refName: 'ctgA', pos: 60_000 },
        { refName: 'hs37d5', pos: 100 },
        { refName: 'hs37d5', pos: 900 },
        { refName: 'ctgB', pos: 20_000 },
      ],
    }),
  )
  const view = splitViews(session)[0] as unknown as BreakpointViewModel
  expect(
    view.views.map(v => [...new Set(v.displayedRegions.map(r => r.refName))]),
  ).toEqual([['ctgA'], ['ctgB']])
})

function deletionToContigEnd() {
  return new SimpleFeature({
    uniqueId: 'del1',
    refName: 'ctgA',
    start: 89_999,
    end: CTG_LEN,
    name: 'del1',
    ALT: ['<DEL>'],
    INFO: { END: [CTG_LEN] },
  })
}

function expectRegionsInsideContig(view: BreakpointViewModel) {
  for (const region of view.views.flatMap(v => v.displayedRegions)) {
    expect(region.start).toBeLessThan(region.end)
    expect(region.end).toBeLessThanOrEqual(CTG_LEN)
  }
}

test.each([
  ['its own ends', undefined],
  [
    'given stops',
    [
      { refName: 'ctgA', pos: 89_999 },
      { refName: 'ctgA', pos: CTG_LEN },
    ],
  ],
])(
  'a deletion running to the contig end opens its far panel on the last base, from %s',
  async (_name, stops) => {
    const session = setup()
    await withWidth(session, () =>
      navToMultiLevelBreak({
        session,
        assemblyName: 'volvox',
        windowSize: 5000,
        feature: deletionToContigEnd(),
        stops,
      }),
    )
    const view = splitViews(session)[0] as unknown as BreakpointViewModel
    expect(view.views).toHaveLength(2)
    expectRegionsInsideContig(view)
  },
)

test('a focused row of a deletion running to the contig end keeps a base of its far end', async () => {
  const session = setup()
  await launch(session, {
    session,
    assemblyName: 'volvox',
    feature: deletionToContigEnd(),
    focusOnBreakends: true,
  })
  expectRegionsInsideContig(
    splitViews(session)[0] as unknown as BreakpointViewModel,
  )
})
