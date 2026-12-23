import { getConf } from '@jbrowse/core/configuration'
import { SimpleFeature } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { navToMultiLevelBreak, navToSingleLevelBreak } from '@jbrowse/sv-core'
import { createTestSession } from '@jbrowse/web/testUtils'
import { autorun, when } from 'mobx'

import type { BreakpointViewModel } from './model.ts'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const CTG_LEN = 100_000

// Two contigs of a round 100kb each, so every expected bpPerPx below is exact
// arithmetic rather than a tolerance.
const assembly = {
  ...sequenceAssembly('volvox', { ctgA: CTG_LEN, ctgB: CTG_LEN }),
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
      if (v.type === 'BreakpointSplitView' || v.type === 'LinearGenomeView') {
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
  return rows(session)[0]!
}

function focusedRow(
  args: Omit<Parameters<typeof navToSingleLevelBreak>[0], 'session'>,
) {
  const session = setup()
  return launch(session, { ...args, session, focusOnBreakends: true })
}

function rows(session: ReturnType<typeof createTestSession>) {
  return session.views.filter(
    v => v.type === 'LinearGenomeView',
  ) as unknown as LinearGenomeViewModel[]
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
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, '[ctgA:20001[A'),
    windowSize: 5000,
  })

  // Built in record order the two windows are [0,65001] and [15000,100000],
  // which overlap and merge into the whole contig — so the elided middle of the
  // rearrangement is exactly what the row shows.
  expect(displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: 25_001 }),
    expect.objectContaining({ refName: 'ctgA', start: 55_000, end: CTG_LEN }),
  ])
})

test('a same-contig pair a few windows apart keeps its middle hidden', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    feature: breakend('ctgA', 40_000, 'A[ctgA:55001['),
    windowSize: 5000,
  })

  expect(displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: 45_001 }),
    expect.objectContaining({ refName: 'ctgA', start: 50_000, end: CTG_LEN }),
  ])
})

test('a same-contig pair whose windows overlap is one region', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    feature: breakend('ctgA', 40_000, 'A[ctgA:48001['),
    windowSize: 5000,
  })

  expect(displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: CTG_LEN }),
  ])
})

// The panels turn by the rule the spreadsheet row menu's `pairedEndsLocString`
// already applied to the same junction, so the two routes to it agree on which
// way it reads. `]ctgB:20001]A` keeps the sequence to the RIGHT of ctgA:60000
// and to the LEFT of ctgB:20000, so both panels turn.
test('each panel is turned the way the join reads across the seam', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, ']ctgB:20001]A'),
    windowSize: 5000,
  })

  expect(displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', reversed: true }),
    expect.objectContaining({ refName: 'ctgB', reversed: true }),
  ])
})

// A turned region keeps the other side of its breakend, so the junction still
// sits beside the seam. Trimmed as if unturned, ctgA kept [0, 65001] and read
// from 65001 down to 0 — the junction 60 kb from the seam, off screen.
test('a turned panel keeps the side of its breakend that faces the seam', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, ']ctgB:20001]A'),
    windowSize: 5000,
  })

  expect(displayedRegions).toEqual([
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
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
    windowSize: 5000,
  })

  expect(displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', reversed: false }),
    expect.objectContaining({ refName: 'ctgB', reversed: false }),
  ])
})

// One contig turns nothing, whatever the record says it keeps: the row is
// sorted into genomic order and its windows merge where they touch, so the
// record does not decide which panel its own end is on. `[ctgA:20001[A` keeps
// the sequence to the right at both ends, which is the turn this drops.
test('a same-contig pair turns no panel', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    feature: breakend('ctgA', 60_000, '[ctgA:20001[A'),
    windowSize: 5000,
  })

  expect(
    displayedRegions.map(r => (r as { reversed?: boolean }).reversed),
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
  const lgv = rows(session)[0]!

  await launch(session, {
    ...args,
    feature: breakend('ctgA', 30_000, 'A[ctgB:70001['),
  })

  // the same node, not a rebuilt one, and it moved to the second record
  expect(rows(session)).toHaveLength(1)
  expect(rows(session)[0]).toBe(lgv)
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
  const first = session.views[0]!
  session.addView('LinearGenomeView', {})

  await launch(session, { ...args, tracks: [] })

  const second = session.views[0]!
  expect(second).not.toBe(first)
  expect(second.id).toBe(STABLE_ID)
  // the slot, not appended below the view the reader was looking at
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

test('overlapping launches leave one view, showing the newer', async () => {
  const session = setup()
  const args = { ...stackedArgs(session), defaultTrackIds: [] }
  await withWidth(session, () => {
    // its view is replaced under it, so it is not waited for
    void navToMultiLevelBreak({ ...args, stops: threeStops.slice(0, 2) })
    return navToMultiLevelBreak({ ...args, stops: threeStops })
  })

  expect(session.views.map(v => v.id)).toEqual([STABLE_ID])
  expect(panelTrackIds(splitViews(session)[0])).toHaveLength(3)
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

function rowTrackIds(session: ReturnType<typeof createTestSession>) {
  return rows(session).map(v => v.tracks.map(t => t.configuration.trackId))
}

function rowsSettled(session: ReturnType<typeof createTestSession>) {
  return when(() =>
    rows(session).every(v =>
      v.tracks.every(track => track.displays.every(displaySettled)),
    ),
  )
}

test('switching between stacked panels and one row keeps the slot and the open tracks', async () => {
  const session = setup()
  const args = stackedArgs(session)
  await withWidth(session, () => navToMultiLevelBreak(args))
  const stacked = splitViews(session)[0] as unknown as BreakpointViewModel
  await stacked.views[0]!.launchTrack('reads')
  session.addView('LinearGenomeView', { id: 'below' })

  await launch(session, args)

  expect(splitViews(session)).toHaveLength(0)
  expect(session.views.map(v => v.id)).toEqual([STABLE_ID, 'below'])
  expect(rowTrackIds(session)[0]).toEqual(['calls', 'reads'])
  await rowsSettled(session)

  await withWidth(session, () => navToMultiLevelBreak(args))

  expect(session.views.map(v => v.id)).toEqual([STABLE_ID, 'below'])
  expect(panelTrackIds(splitViews(session)[0])).toEqual([
    ['calls', 'reads'],
    ['calls', 'reads'],
  ])
  await displaysSettled(session)
})

test('a row lays a route out in its own order and pans outward from its ends', async () => {
  const session = setup()
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    windowSize: 5000,
    focusOnBreakends: true,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
    stops: [
      { refName: 'B', pos: 70_000 },
      { refName: 'ctgA', pos: 60_000 },
      { refName: 'ctgB', pos: 20_000, flip: true },
    ],
  })

  // ctgB:70000 has ctgB:20000 out to its left, so that side stays a window; the
  // last stop is turned, so its outside is the low coordinate, which is clear
  expect(lgv.displayedRegions).toEqual([
    expect.objectContaining({
      refName: 'ctgB',
      start: 65_000,
      end: 75_001,
      reversed: false,
    }),
    expect.objectContaining({ refName: 'ctgA', start: 55_000, end: 65_001 }),
    expect.objectContaining({
      refName: 'ctgB',
      start: 0,
      end: 25_001,
      reversed: true,
    }),
  ])
  expect(lgv.bpPerPx).toBeCloseTo(30_003 / 800, 1)
})

test('a route whose ends stand alone on their contigs opens both arms', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    windowSize: 5000,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
    stops: [
      { refName: 'ctgA', pos: 20_000 },
      { refName: 'ctgA', pos: 60_000 },
      { refName: 'ctgB', pos: 20_000 },
    ],
  })
  expect(displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: 25_001 }),
    expect.objectContaining({ refName: 'ctgA', start: 55_000, end: 65_001 }),
    expect.objectContaining({ refName: 'ctgB', start: 15_000, end: CTG_LEN }),
  ])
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

function expectRegionsInsideContig(views: LinearGenomeViewModel[]) {
  for (const region of views.flatMap(v => v.displayedRegions)) {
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
    expectRegionsInsideContig(view.views)
  },
)

test('a focused row of a deletion running to the contig end keeps a base of its far end', async () => {
  const session = setup()
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    feature: deletionToContigEnd(),
    focusOnBreakends: true,
  })
  expectRegionsInsideContig([lgv])
})

// The dialog folds a split read's stops into its panels, so two of them need not
// be the feature's ends: here the read's first two segments are both on ctgA.
test('two stops that are not the record ends open at the stops', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    windowSize: 5000,
    feature: new SimpleFeature({
      uniqueId: 'read1',
      refName: 'ctgA',
      start: 59_000,
      end: 60_000,
      strand: 1,
      mate: { refName: 'ctgA', start: 60_500, end: 62_000, strand: 1 },
    }),
    stops: [
      { refName: 'ctgA', pos: 61_000 },
      { refName: 'ctgB', pos: 20_000 },
    ],
  })
  expect(displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgA', start: 0, end: 66_001 }),
    expect.objectContaining({ refName: 'ctgB', start: 15_000, end: CTG_LEN }),
  ])
})

// A templated insertion: the first and last loci share a window, so framing
// from one to the other left ctgA off screen past the rest of ctgB.
test('a route returning beside its start keeps every locus in frame', async () => {
  const lgv = await focusedRow({
    assemblyName: 'volvox',
    windowSize: 5000,
    feature: breakend('ctgB', 70_000, 'A[ctgA:60001['),
    stops: [
      { refName: 'ctgB', pos: 70_000 },
      { refName: 'ctgA', pos: 60_000 },
      { refName: 'ctgB', pos: 72_000 },
    ],
  })
  expect(lgv.displayedRegions).toEqual([
    expect.objectContaining({ refName: 'ctgB', start: 0, end: 77_001 }),
    expect.objectContaining({ refName: 'ctgA', start: 55_000, end: CTG_LEN }),
  ])
  const left = lgv.pxToBp(0)
  const right = lgv.pxToBp(lgv.width)
  expect(left.refName).toBe('ctgB')
  expectEdgeAt(left, 65_000, lgv.bpPerPx)
  expect(right.refName).toBe('ctgA')
  expectEdgeAt(right, 65_000, lgv.bpPerPx)
})

test('a route whose first end keeps its right is turned from the start', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    windowSize: 5000,
    feature: breakend('ctgA', 60_000, ']ctgB:20001]A'),
    stops: [
      { refName: 'ctgA', pos: 60_000, keeps: 1 },
      { refName: 'ctgB', pos: 20_000, flip: false },
      { refName: 'ctgB', pos: 80_000, flip: false },
    ],
  })
  // the arm each outer end keeps is the one left open
  expect(displayedRegions).toEqual([
    expect.objectContaining({
      refName: 'ctgA',
      start: 55_000,
      end: CTG_LEN,
      reversed: true,
    }),
    expect.objectContaining({
      refName: 'ctgB',
      start: 15_000,
      end: 25_001,
      reversed: true,
    }),
    expect.objectContaining({
      refName: 'ctgB',
      start: 75_000,
      end: 85_001,
      reversed: true,
    }),
  ])
})

// The fold's two ends share a window, which took the turn of the lower one and
// so opened the arm the fold discards.
test('a fold-back keeps the arm its route enters by, whichever end is lower', async () => {
  for (const [first, second] of [
    [60_000, 58_000],
    [58_000, 60_000],
  ]) {
    const { displayedRegions } = await focusedRow({
      assemblyName: 'volvox',
      windowSize: 5000,
      feature: breakend('ctgA', first!, `A]ctgA:${second! + 1}]`),
      stops: [
        { refName: 'ctgA', pos: first!, keeps: -1 },
        { refName: 'ctgA', pos: second!, flip: true },
        { refName: 'ctgB', pos: 20_000 },
      ],
    })
    expect(displayedRegions[0]).toEqual(
      expect.objectContaining({
        refName: 'ctgA',
        start: 0,
        end: 65_001,
        reversed: false,
      }),
    )
  }
})

test('no window still leaves every locus of a route room to be seen', async () => {
  const { displayedRegions } = await focusedRow({
    assemblyName: 'volvox',
    windowSize: 0,
    feature: breakend('ctgB', 70_000, 'A[ctgA:60001['),
    stops: [
      { refName: 'ctgB', pos: 70_000 },
      { refName: 'ctgA', pos: 60_000 },
      { refName: 'ctgB', pos: 20_000 },
    ],
  })
  expect(displayedRegions.map(({ start, end }) => [start, end])).toEqual([
    [65_000, 75_001],
    [55_000, 65_001],
    [15_000, 25_001],
  ])
})

const deletion = new SimpleFeature({
  uniqueId: 'del2',
  refName: 'ctgA',
  start: 20_000,
  end: 60_000,
  name: 'del2',
  type: 'deletion',
  ALT: ['<DEL>'],
  INFO: { END: [60_000] },
})

function callsetSession() {
  const session = setup()
  session.addSessionTrackConf({
    type: 'VariantTrack',
    trackId: 'svs',
    name: 'svs',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  return {
    session,
    args: {
      session,
      assemblyName: 'volvox',
      stableViewId: STABLE_ID,
      windowSize: 5000,
      defaultTrackIds: ['svs'],
      callset: { trackId: 'svs' },
    },
  }
}

function drawnAs(session: ReturnType<typeof createTestSession>) {
  return rows(session)[0]!.tracks[0]!.displays[0]!.type
}

test('a breakend opens its callset as links, on the row an earlier call opened too', async () => {
  const { session, args } = callsetSession()
  // a deletion's own glyph spans both of its ends
  await launch(session, { ...args, feature: deletion })
  expect(drawnAs(session)).toBe('LinearVariantDisplay')

  await launch(session, {
    ...args,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  })
  expect(rows(session)).toHaveLength(1)
  expect(drawnAs(session)).toBe('LinearMarkDisplay')
  await rowsSettled(session)
})

// Built in the variant display and switched after, the row flashed it and left
// its fetch reading a dead display.
test('a copied callset is built as links, in its place among the tracks', async () => {
  const { session, args } = callsetSession()
  session.addSessionTrackConf(featureTrack('genes'))
  const source = session.addView('LinearGenomeView', {
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: CTG_LEN, assemblyName: 'volvox' },
    ],
  }) as unknown as LinearGenomeViewModel
  await source.launchTrack('svs')
  await source.launchTrack('genes')
  const addView = jest.spyOn(session, 'addView')

  await withWidth(session, () =>
    navToSingleLevelBreak({
      ...args,
      tracks: getSnapshot(source.tracks),
      feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
    }),
  )

  const row = rows(session).find(v => v.id === STABLE_ID)!
  expect(row.tracks.map(t => t.displays[0]!.type)).toEqual([
    'LinearMarkDisplay',
    'LinearBasicDisplay',
  ])
  const built = (addView.mock.lastCall?.[1] ?? {}) as {
    tracks?: { displays: { type: string }[] }[]
  }
  expect(built.tracks?.map(t => t.displays[0]!.type)).toEqual([
    'LinearMarkDisplay',
    'LinearBasicDisplay',
  ])
  expect(source.tracks[0]!.displays[0]!.type).toBe('LinearVariantDisplay')
  await rowsSettled(session)
})

test('the links carry their names, over the default the display saved and not over marks somebody wrote', async () => {
  const { session, args } = callsetSession()
  const call = {
    ...args,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  }
  const marks = () =>
    (
      getConf(rows(session)[0]!.tracks[0]!.displays[0]!, 'marks') as {
        mark: { type: string }
      }[]
    ).map(m => m.mark.type)
  const write = (link: object) =>
    rows(session)[0]!.launchTrack('svs', {
      settings: {
        marks: [{ mark: 'link', transform: [{ type: 'mate' }], ...link }],
      },
    })
  await launch(session, call)
  expect(marks()).toEqual(['link', 'text'])

  // what the display saves when it draws a paired callset by itself
  await write({})
  await launch(session, call)
  expect(marks()).toEqual(['link', 'text'])

  await write({ encoding: { strokeWidth: 3 } })
  await launch(session, call)
  expect(marks()).toEqual(['link'])
  await rowsSettled(session)
})

const pass = [{ field: 'FILTER', equal: 'PASS' }]
const junction = breakend('ctgA', 60_000, 'A[ctgB:20001[')

function linkSettings(view: LinearGenomeViewModel) {
  const display = view.getTrack('svs')!.displays[0]!
  const marks: { mark: { type: string }; filter?: object[] }[] = getConf(
    display,
    'marks',
  )
  return {
    filter: getConf(display, 'filter'),
    marks: marks.map(m => [m.mark.type, m.filter ?? []]),
  }
}

test('the links draw through the filter of the launcher that opened them last', async () => {
  const { session, args } = callsetSession()
  const launchThrough = async (filters?: typeof pass) =>
    linkSettings(
      await launch(session, {
        ...args,
        callset: { trackId: 'svs', filters },
        feature: junction,
      }),
    ).marks
  const passing = [
    ['link', pass],
    ['text', pass],
  ]
  expect(await launchThrough(pass)).toEqual(passing)
  // a launcher that cannot say
  expect(await launchThrough()).toEqual(passing)
  // one that read every record
  expect(await launchThrough([])).toEqual([
    ['link', []],
    ['text', []],
  ])
  await rowsSettled(session)
})

async function otherView(
  session: ReturnType<typeof createTestSession>,
  settings: object,
) {
  const view = session.addView('LinearGenomeView', {
    id: 'other',
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: CTG_LEN, assemblyName: 'volvox' },
    ],
  }) as unknown as LinearGenomeViewModel
  await view.launchTrack('svs', {
    settings: { type: 'LinearMarkDisplay', ...settings },
  })
  return view
}

test("a row leaves the reader's own filter on the link display", async () => {
  const { session, args } = callsetSession()
  const other = await otherView(session, { marks: [], filter: pass })
  await launch(session, {
    ...args,
    callset: { trackId: 'svs', filters: [] },
    feature: junction,
  })
  expect(linkSettings(other).filter).toEqual(pass)
  await rowsSettled(session)
})

test.each([
  ['default tracks', false],
  ['copied tracks', true],
])(
  'a callset saved as a plot with no links keeps its variant glyphs, from %s',
  async (_name, copied) => {
    const { session, args } = callsetSession()
    const marks = [{ mark: 'point', encoding: { y: 'QUAL' } }]
    const other = await otherView(session, { marks })
    await withWidth(session, () =>
      navToSingleLevelBreak({
        ...args,
        tracks: copied
          ? [
              {
                id: 'copied',
                type: 'VariantTrack',
                configuration: 'svs',
                displays: [
                  {
                    id: 'copied-display',
                    type: 'LinearVariantDisplay',
                    configuration: 'svs-LinearVariantDisplay',
                  },
                ],
              },
            ]
          : undefined,
        callset: { trackId: 'svs', filters: pass },
        feature: junction,
      }),
    )
    const row = rows(session).find(v => v.id === STABLE_ID)!
    expect(row.getTrack('svs')!.displays[0]!.type).toBe('LinearVariantDisplay')
    expect(linkSettings(other)).toEqual({ filter: [], marks: [['point', []]] })
    await rowsSettled(session)
  },
)

test('a filter the reader put on the link itself stands', async () => {
  const { session, args } = callsetSession()
  const other = await otherView(session, {
    marks: [{ mark: 'link', transform: [{ type: 'mate' }], filter: pass }],
  })
  await launch(session, {
    ...args,
    callset: { trackId: 'svs', filters: [] },
    feature: junction,
  })
  expect(linkSettings(other).marks).toEqual([['link', pass]])
  await rowsSettled(session)
})

const styledLink = { mark: 'link', encoding: { strokeWidth: 3 } }

// the variant display is listed first, so the row alone picks the links
test.each([
  ['styled links', [styledLink], 'LinearMarkDisplay', [['link', []]]],
  [
    'the default link',
    [{ mark: 'link', transform: [{ type: 'mate' }] }],
    'LinearMarkDisplay',
    [
      ['link', pass],
      ['text', pass],
    ],
  ],
  ['a scatter', [{ mark: 'point' }], 'LinearVariantDisplay', undefined],
  ['bars', [{ mark: 'bar' }], 'LinearVariantDisplay', undefined],
  [
    'bars beside a link',
    [{ mark: 'bar' }, styledLink],
    'LinearMarkDisplay',
    undefined,
  ],
])(
  'a config.json track saved in short form as %s',
  async (_name, marks, type, drawn) => {
    const session = createTestSession({
      jbrowseConfig: {
        assemblies: [assembly],
        tracks: [
          {
            type: 'VariantTrack',
            trackId: 'svs',
            name: 'svs',
            assemblyNames: ['volvox'],
            adapter: { type: 'FromConfigAdapter', features: [] },
            displays: [
              { type: 'LinearVariantDisplay', displayId: 'glyphs' },
              { type: 'LinearMarkDisplay', displayId: 'mine', marks },
            ],
          },
        ],
      },
    })
    const row = await launch(session, {
      session,
      assemblyName: 'volvox',
      defaultTrackIds: ['svs'],
      callset: { trackId: 'svs', filters: pass },
      feature: junction,
    })
    expect(row.getTrack('svs')!.displays[0]!.type).toBe(type)
    if (drawn) {
      expect(linkSettings(row).marks).toEqual(drawn)
    }
    await rowsSettled(session)
  },
)

test.each([
  [true, 'chain'],
  [false, 'read'],
])('linkedReads %s opens the reads as %s', async (linkedReads, unit) => {
  const session = setup()
  session.addSessionTrackConf({
    type: 'AlignmentsTrack',
    trackId: 'bam',
    name: 'bam',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const lgv = await launch(session, {
    session,
    assemblyName: 'volvox',
    windowSize: 5000,
    defaultTrackIds: ['bam'],
    linkedReads,
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  })
  expect(getConf(lgv.tracks[0]!.displays[0]!, 'unit')).toBe(unit)
  await rowsSettled(session)
})

test('asking for linked reads links them on a reused row too', async () => {
  const session = setup()
  session.addSessionTrackConf({
    type: 'AlignmentsTrack',
    trackId: 'bam',
    name: 'bam',
    assemblyNames: ['volvox'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const args = {
    session,
    assemblyName: 'volvox',
    stableViewId: STABLE_ID,
    windowSize: 5000,
    defaultTrackIds: ['bam'],
    feature: breakend('ctgA', 60_000, 'A[ctgB:20001['),
  }
  const first = await launch(session, { ...args, linkedReads: false })
  const again = await launch(session, { ...args, linkedReads: true })
  expect(again).toBe(first)
  expect(getConf(again.tracks[0]!.displays[0]!, 'unit')).toBe('chain')
  await rowsSettled(session)
})
