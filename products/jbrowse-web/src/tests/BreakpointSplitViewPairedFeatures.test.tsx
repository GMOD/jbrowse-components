import { waitFor } from '@testing-library/react'

import { utilizeFetchMockForTest, volvoxGetFile } from './generateReadBuffer.ts'
import { getPluginManager, setup } from './util.tsx'

import type { JunctionRecord } from '@jbrowse/core/util/svAlt'
import type { BreakpointViewModel } from '@jbrowse/plugin-breakpoint-split-view'

setup()

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation()
  jest.spyOn(console, 'error').mockImplementation()
})

jest.mock('../makeWorkerInstance', () => () => {})

utilizeFetchMockForTest(volvoxGetFile)

// The two halves of a paired record arrive as separate features, one per row,
// so these drive the real flow (adapter -> each row's display -> its
// junctionRecords -> drawnVariantJunctionsByTrack) to assert the view rejoins
// them into a drawable connection, rather than only checking the helper in
// isolation.
async function createBreakpointView(trackId: string, locs: [string, string]) {
  const { rootModel } = await getPluginManager()
  rootModel.setDefaultSession()
  const session = rootModel.session!
  const view = await session.launchView('BreakpointSplitView', {
    views: locs.map(loc => ({ loc, assembly: 'volvox', tracks: [trackId] })),
  })
  view.setWidth(800)
  return view
}

type Junction = NonNullable<
  ReturnType<BreakpointViewModel['drawnVariantJunctionsByTrack']['get']>
>[number]

// the drawn junction holding the record `which` names, once both rows'
// displays hold both of its halves
async function waitForPair(
  view: BreakpointViewModel,
  trackId: string,
  which: (record: JunctionRecord) => boolean,
) {
  let pair: Junction | undefined
  await waitFor(
    () => {
      pair = view.drawnVariantJunctionsByTrack
        .get(trackId)
        ?.find(({ near, far }) => which(near.record) || (far && which(far)))
      expect(pair?.far).toBeTruthy()
    },
    { timeout: 30000 },
  )
  return pair!
}

test('pairs the two halves of an interchromosomal bedpe record', async () => {
  // volvox.bedpe row 2 spans A:21681-21682 <-> B:1982-1983
  const view = await createBreakpointView('volvox_bedpe', [
    'ctgA:21,000..24,000',
    'ctgB:1,500..2,500',
  ])
  const pair = await waitForPair(
    view,
    'volvox_bedpe',
    record => record.start === 21681,
  )

  // the halves must land on different rows, and be the two ends of one record.
  // refNames stay as the adapter emitted them ('A'/'B'); canonicalization to
  // ctgA/ctgB happens where they're resolved against a view, not on the feature
  expect([pair.near.level, pair.farLevel].sort()).toEqual([0, 1])
  expect([pair.near.record.refName, pair.far?.refName].sort()).toEqual([
    'A',
    'B',
  ])
}, 40000)

test('pairs the two halves of an interchromosomal STAR-Fusion record', async () => {
  // volvox.star-fusion.tsv EDEN--IPKMT2 spans A:2700 <-> B:1982. Fusion rows
  // rejoin exactly as bedpe ones do: on the two ends the record names
  const view = await createBreakpointView('volvox_star_fusion', [
    'ctgA:2,000..3,500',
    'ctgB:1,500..2,500',
  ])
  const pair = await waitForPair(
    view,
    'volvox_star_fusion',
    record => record.name === 'EDEN--IPKMT2',
  )
  expect([pair.near.level, pair.farLevel].sort()).toEqual([0, 1])
}, 40000)
