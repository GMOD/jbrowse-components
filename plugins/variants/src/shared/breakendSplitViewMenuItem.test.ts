import { SimpleFeature } from '@jbrowse/core/util'
import { junctionRecordOf } from '@jbrowse/core/util/svAlt'
import { types } from '@jbrowse/mobx-state-tree'
import { launchBreakpointSplitView } from '@jbrowse/sv-core'

import { breakendSplitViewMenuItem } from './breakendSplitViewMenuItem.ts'

import type { Feature } from '@jbrowse/core/util'

let mockHost = { id: 'lgv1', type: 'LinearGenomeView' }

jest.mock('@jbrowse/sv-core', () => ({
  ...jest.requireActual('@jbrowse/sv-core'),
  hasBreakpointSplitView: () => true,
  launchBreakpointSplitView: jest.fn(),
  makeFindJunctionsNear: () => () => Promise.resolve([]),
}))
jest.mock('@jbrowse/plugin-linear-genome-view', () => ({
  containingLgv: () => mockHost,
}))
jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({
    assemblyManager: {
      get: () => ({
        initialized: true,
        isValidRefName: (refName: string) => refName.startsWith('ctg'),
      }),
    },
  }),
  getContainingTrack: () => ({ configuration: { trackId: 'calls' } }),
  viewAssemblyNameFor: () => 'volvox',
}))

const clicked = new SimpleFeature({
  uniqueId: 'bnd1',
  refName: 'ctgA',
  start: 100,
  end: 101,
  type: 'breakend',
  ALT: ['N[ctgB:500['],
})
const full = new SimpleFeature({
  ...clicked.toJSON(),
  INFO: { MATEID: ['bnd2'], EVENT: ['ev1'] },
})

function displayShowing(
  record: Feature,
  fetchFullRecord: (feature: Feature) => Promise<Feature> = () =>
    Promise.resolve(full),
) {
  return types
    .model({})
    .volatile(() => ({
      adapterConfig: {},
      filters: [],
      cellData: { junctions: [junctionRecordOf(record) ?? []].flat() },
    }))
    .actions(() => ({ fetchFullRecord }))
    .create()
}

// the click's record is the cell payload's, with no INFO, and the junction
// walk follows MATEID and EVENT off the record it launches from
test('the split view launches from the full record, INFO included', async () => {
  const fetchFullRecord = jest.fn(() => Promise.resolve(full))
  const self = displayShowing(clicked, fetchFullRecord)
  const [item] = breakendSplitViewMenuItem(self, clicked)
  if (!item || !('onClick' in item)) {
    throw new Error('no split view row')
  }
  item.onClick()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(fetchFullRecord).toHaveBeenCalledWith(clicked)
  const args = jest.mocked(launchBreakpointSplitView).mock.calls[0]![0]
  expect(args.feature.get('INFO')).toEqual({
    MATEID: ['bnd2'],
    EVENT: ['ev1'],
  })
  expect(args.callset).toEqual({ trackId: 'calls', filters: [] })
})

test('repeated launches from one view name the same split view to reuse', async () => {
  const self = displayShowing(clicked)
  const [item] = breakendSplitViewMenuItem(self, clicked)
  if (!item || !('onClick' in item)) {
    throw new Error('no split view row')
  }
  item.onClick()
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(
    jest.mocked(launchBreakpointSplitView).mock.lastCall![0].stableViewId,
  ).toBe('lgv1_volvox_breakpointsplitview')
})

// a ring's tracks have displays a split view's panels cannot draw
test('a launch from a ring copies no tracks and opens the callset', async () => {
  mockHost = { id: 'circle-rings', type: 'CircularRingHost' }
  const self = displayShowing(clicked)
  const [item] = breakendSplitViewMenuItem(self, clicked)
  if (!item || !('onClick' in item)) {
    throw new Error('no split view row')
  }
  item.onClick()
  await new Promise(resolve => setTimeout(resolve, 0))
  mockHost = { id: 'lgv1', type: 'LinearGenomeView' }
  const args = jest.mocked(launchBreakpointSplitView).mock.lastCall![0]
  expect(args.view).toBeUndefined()
  expect(args.defaultTrackIds).toEqual(['calls'])
})

// typed `breakend` too, and with no other end the view opened two panels of
// the record's own locus
test.each(['G.', '.A', 'G<DEL>', 'N[hs37d5:500['])(
  'a breakend naming no mate in this assembly (%s) offers no split view',
  alt => {
    const record = new SimpleFeature({ ...clicked.toJSON(), ALT: [alt] })
    expect(breakendSplitViewMenuItem(displayShowing(record), record)).toEqual(
      [],
    )
  },
)

// VcfFeature types a multiallelic record with its ALTs' SO terms joined, and
// the feature widget offers this record its split view link
test('a multiallelic record whose first ALT is a mated breakend offers the split view', () => {
  const record = new SimpleFeature({
    ...clicked.toJSON(),
    REF: 'AT',
    ALT: ['AT[ctgB:500[', 'A'],
    type: 'breakend,deletion',
  })
  expect(
    breakendSplitViewMenuItem(displayShowing(record), record),
  ).toHaveLength(1)
})

// the click's record holds none of what names the other end
test.each([
  ['translocation', { ALT: ['<TRA>'], INFO: { CHR2: ['ctgB'], END: [900] } }],
  ['fusion', { ALT: undefined, mate: { refName: 'ctgB', start: 9, end: 10 } }],
])('a %s offers the split view', (type, fields) => {
  const record = new SimpleFeature({ ...clicked.toJSON(), ...fields, type })
  const click = new SimpleFeature({
    uniqueId: 'bnd1',
    refName: 'ctgA',
    start: 100,
    end: 101,
    type,
  })
  expect(breakendSplitViewMenuItem(displayShowing(record), click)).toHaveLength(
    1,
  )
})

// the details panel offers a call inside one chromosome the same from 10 kb
test.each([
  ['a 9,999 bp deletion', 'deletion', { end: 10_099, ALT: ['<DEL>'] }, 0],
  ['a 10 kb deletion', 'deletion', { end: 10_100, ALT: ['<DEL>'] }, 1],
  ['a 10 kb inversion', 'inversion', { end: 10_100, ALT: ['<INV>'] }, 1],
  [
    'a short translocation in one contig',
    'translocation',
    { ALT: ['<TRA>'], INFO: { CHR2: ['ctgA'], END: [900] } },
    1,
  ],
  ['a short breakend', 'breakend', { ALT: ['N[ctgA:500['] }, 1],
  [
    'a short fusion',
    'fusion',
    { ALT: undefined, mate: { refName: 'ctgA', start: 499, end: 500 } },
    1,
  ],
])('the split view on %s', (_name, type, fields, rows) => {
  const { end = 101 } = fields as { end?: number }
  const record = new SimpleFeature({
    ...clicked.toJSON(),
    INFO: { END: [end] },
    ...fields,
    type,
  })
  expect(
    breakendSplitViewMenuItem(displayShowing(record), record),
  ).toHaveLength(rows)
})
