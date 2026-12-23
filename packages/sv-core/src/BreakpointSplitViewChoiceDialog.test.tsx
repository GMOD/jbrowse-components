import { SimpleFeature } from '@jbrowse/core/util'
import { fireEvent, render, waitFor } from '@testing-library/react'

import BreakpointSplitViewChoiceDialog from './BreakpointSplitViewChoiceDialog.tsx'
import { navToMultiLevelBreak } from './navToMultiLevelBreak.ts'
import { navToSingleLevelBreak } from './navToSingleLevelBreak.ts'

import type { BreakpointSplitViewHost } from './util.ts'
import type { ComponentProps } from 'react'

jest.mock('./navToMultiLevelBreak.ts', () => ({
  ...jest.requireActual('./navToMultiLevelBreak.ts'),
  navToMultiLevelBreak: jest.fn(async () => {}),
}))
jest.mock('./navToSingleLevelBreak.ts', () => ({
  navToSingleLevelBreak: jest.fn(async () => {}),
}))

beforeEach(() => {
  jest.clearAllMocks()
  localStorage.clear()
})

const feature = new SimpleFeature({
  uniqueId: 'r-split',
  refName: 'chr22',
  start: 10_000,
  end: 10_500,
  mate: {
    uniqueId: 'r-split-mate',
    refName: 'chr9',
    start: 20_000,
    end: 20_300,
  },
})

const hg38 = {
  regions: [
    { refName: 'chr22' },
    { refName: 'chr9' },
    { refName: 'chr3' },
    { refName: 'chr1' },
  ],
  getCanonicalRefName2: (refName: string) => refName,
  getRegionForRefName: (refName: string) =>
    hg38.regions.find(r => r.refName === refName),
}

function open(
  stops?: { refName: string; pos: number }[],
  assemblyLoaded = true,
  launchFeature = feature,
  props: Partial<ComponentProps<typeof BreakpointSplitViewChoiceDialog>> = {},
) {
  return render(
    <BreakpointSplitViewChoiceDialog
      session={
        {
          assemblyManager: {
            get: () => (assemblyLoaded ? hg38 : undefined),
            requireAssembly: async () => hg38,
          },
        } as unknown as BreakpointSplitViewHost
      }
      handleClose={() => {}}
      feature={launchFeature}
      assemblyName="hg38"
      findJunctionsNear={async () => []}
      stops={stops}
      {...props}
    />,
  )
}

test('a record offers both shapes and the chain to follow', () => {
  const { queryByText } = open()
  expect(queryByText('One row')).not.toBeNull()
  expect(queryByText('Follow further breakends at each end')).not.toBeNull()
})

test('the split row counts what the launch opens: the chain, or the two ends', () => {
  const { getByText, queryByText } = open()
  expect(
    queryByText(
      'Opens stacked linear genome views, one per locus along the chain',
    ),
  ).not.toBeNull()
  fireEvent.click(getByText('Follow further breakends at each end'))
  expect(
    queryByText('Opens two stacked linear genome views, one for each breakend'),
  ).not.toBeNull()
})

test('an event counts its loci, ends a window apart sharing one', () => {
  const { getByText, queryByText } = open(undefined, true, feature, {
    event: {
      label: 'EV1',
      junctions: [
        {
          refName: 'chr22',
          pos: 10_000,
          mateRefName: 'chr9',
          matePos: 20_000,
        },
        {
          refName: 'chr9',
          pos: 20_300,
          mateRefName: 'chr3',
          matePos: 30_000,
        },
      ],
    },
  })
  expect(
    queryByText('Opens 3 stacked linear genome views, one per locus of EV1'),
  ).not.toBeNull()
  fireEvent.click(getByText('Open every locus of EV1'))
  expect(
    queryByText(
      'Opens stacked linear genome views, one per locus along the chain',
    ),
  ).not.toBeNull()
})

test('given stops stand the event row down, as they do its launch', () => {
  const { queryByText } = open(
    [
      { refName: 'chr22', pos: 10_250 },
      { refName: 'chr9', pos: 20_150 },
    ],
    true,
    feature,
    {
      event: {
        label: 'EV1',
        junctions: [
          {
            refName: 'chr22',
            pos: 10_000,
            mateRefName: 'chr9',
            matePos: 20_000,
          },
        ],
      },
    },
  )
  expect(queryByText('Open every locus of EV1')).toBeNull()
})

test('an empty stops list is no stops given', () => {
  const { queryByText } = open([])
  expect(queryByText(/Opens 0/)).toBeNull()
  expect(queryByText('Follow further breakends at each end')).not.toBeNull()
})

// A launcher holding the panels already leaves nothing to infer.
test('given stops stand the chain row down and open in either shape', () => {
  const two = open([
    { refName: 'chr22', pos: 10_250 },
    { refName: 'chr9', pos: 20_150 },
  ])
  expect(two.queryByText('Follow further breakends at each end')).toBeNull()
  expect(two.queryByText('One row')).not.toBeNull()
  two.unmount()

  // six junction ends, two of them a few hundred bases apart on one contig
  const three = open([
    { refName: 'chr22', pos: 10_500 },
    { refName: 'chr9', pos: 20_300 },
    { refName: 'chr9', pos: 20_100 },
    { refName: 'chr3', pos: 30_000 },
    { refName: 'chr3', pos: 30_400 },
    { refName: 'chr22', pos: 10_200 },
  ])
  expect(
    three.queryByText('Opens one linear genome view with 3 loci side by side'),
  ).not.toBeNull()
  expect(
    three.queryByText(
      'Opens 3 stacked linear genome views, one per locus the read visits',
    ),
  ).not.toBeNull()
})

test('a stop on a contig the assembly lacks is no panel, and one placed locus no single row', () => {
  const decoy = open([
    { refName: 'chr22', pos: 10_250 },
    { refName: 'chrUn_KI270742v1', pos: 20_150 },
  ])
  expect(decoy.queryByText('One row')).toBeNull()
  expect(
    decoy.queryByText(
      'Opens 1 stacked linear genome view, one per locus the read visits',
    ),
  ).not.toBeNull()
  decoy.unmount()

  const twoOfThree = open([
    { refName: 'chr22', pos: 10_250 },
    { refName: 'chrUn_KI270742v1', pos: 20_150 },
    { refName: 'chr9', pos: 20_150 },
  ])
  expect(twoOfThree.queryByText('One row')).not.toBeNull()
  expect(
    twoOfThree.queryByText(
      'Opens 2 stacked linear genome views, one per locus the read visits',
    ),
  ).not.toBeNull()
})

test('before the assembly loads every stop counts', () => {
  const { queryByText } = open(
    [
      { refName: 'chr22', pos: 10_250 },
      { refName: 'chrUn_KI270742v1', pos: 20_150 },
    ],
    false,
  )
  expect(queryByText('One row')).not.toBeNull()
  expect(
    queryByText(
      'Opens 2 stacked linear genome views, one per locus the read visits',
    ),
  ).not.toBeNull()
})

// splitReadLaunch's shape for a read chr1 -> decoy -> chr1: the feature is the
// first two segments, the stops every junction's ends
test('a read whose first junction leaves the assembly offers no single row', () => {
  const read = new SimpleFeature({
    uniqueId: 'r-decoy-split',
    refName: 'chr1',
    start: 1000,
    end: 1500,
    strand: 1,
    mateDirection: -1,
    mate: {
      uniqueId: 'r-decoy-split-mate',
      refName: 'hs38d1_decoy',
      start: 5000,
      end: 5300,
      strand: 1,
      mateDirection: 1,
    },
  })
  const { queryByText } = open(
    [
      { refName: 'chr1', pos: 1500 },
      { refName: 'hs38d1_decoy', pos: 5000 },
      { refName: 'hs38d1_decoy', pos: 5300 },
      { refName: 'chr1', pos: 3000 },
    ],
    true,
    read,
  )
  expect(queryByText('One row')).toBeNull()
  expect(
    queryByText(
      'Opens 1 stacked linear genome view, one per locus the read visits',
    ),
  ).not.toBeNull()
})

test.each(['5,000', '5kb', '5 kb', '5000 '])(
  'a window written "%s" is 5000 bp',
  async typed => {
    const { getByLabelText, getByText } = open()
    fireEvent.change(getByLabelText('Window size (bp)'), {
      target: { value: typed },
    })
    fireEvent.click(getByText('One row'))
    fireEvent.click(getByText('Open'))
    await waitFor(() => {
      expect(navToSingleLevelBreak).toHaveBeenLastCalledWith(
        expect.objectContaining({ windowSize: 5000 }),
      )
    })
  },
)

test.each(['-500', 'wide', ''])(
  'a window written "%s" cannot be opened',
  typed => {
    const { getByLabelText, getByText } = open()
    fireEvent.change(getByLabelText('Window size (bp)'), {
      target: { value: typed },
    })
    expect(getByText('Open').closest('button')?.disabled).toBe(true)
  },
)

const chr3Junction = {
  refName: 'chr9',
  pos: 20_300,
  mateRefName: 'chr3',
  matePos: 30_000,
}

test('one row takes the whole chain, the callset and the read layout', async () => {
  const { getByText } = open(undefined, true, feature, {
    stableViewId: 'inspector_split',
    callset: { trackId: 'calls' },
    findJunctionsNear: async ({ refName }) =>
      refName === 'chr9' ? [chr3Junction] : [],
  })
  fireEvent.click(getByText('One row'))
  fireEvent.click(getByText('Open'))
  await waitFor(() => {
    expect(navToSingleLevelBreak).toHaveBeenCalledWith(
      expect.objectContaining({
        stableViewId: 'inspector_split',
        callset: { trackId: 'calls' },
        linkedReads: true,
        stops: [
          expect.objectContaining({ refName: 'chr22' }),
          expect.objectContaining({ refName: 'chr9' }),
          expect.objectContaining({ refName: 'chr3' }),
        ],
      }),
    )
  })
})

test('one row opens every locus of an event', async () => {
  const { getByText, queryByText } = open(undefined, true, feature, {
    event: {
      label: 'EV1',
      junctions: [
        {
          refName: 'chr22',
          pos: 10_000,
          mateRefName: 'chr9',
          matePos: 20_000,
        },
        chr3Junction,
      ],
    },
  })
  expect(
    queryByText(
      'Opens one linear genome view with 3 loci side by side, the loci of EV1',
    ),
  ).not.toBeNull()
  fireEvent.click(getByText('One row'))
  fireEvent.click(getByText('Open'))
  await waitFor(() => {
    expect(
      jest.mocked(navToSingleLevelBreak).mock.lastCall![0].stops,
    ).toHaveLength(3)
  })
})

test('both shapes open in the one view the launcher owns', async () => {
  const { getByText } = open(undefined, true, feature, {
    stableViewId: 'inspector_split',
  })
  fireEvent.click(getByText('Stacked panels'))
  fireEvent.click(getByText('Open'))
  await waitFor(() => {
    expect(navToMultiLevelBreak).toHaveBeenCalledWith(
      expect.objectContaining({ stableViewId: 'inspector_split' }),
    )
  })
})

test('unticking the read links launches without asking for them', async () => {
  const { getByText } = open()
  fireEvent.click(getByText('One row'))
  fireEvent.click(getByText("Link each read's pieces and mates"))
  fireEvent.click(getByText('Open'))
  await waitFor(() => {
    expect(navToSingleLevelBreak).toHaveBeenCalledWith(
      expect.objectContaining({ linkedReads: false }),
    )
  })
})

test('a launch opens one row until the reader picks panels, then panels', async () => {
  const first = open()
  fireEvent.click(first.getByText('Open'))
  await waitFor(() => {
    expect(navToSingleLevelBreak).toHaveBeenCalledTimes(1)
  })
  expect(navToMultiLevelBreak).not.toHaveBeenCalled()
  first.unmount()

  const second = open()
  fireEvent.click(second.getByText('Stacked panels'))
  second.unmount()

  const third = open()
  fireEvent.click(third.getByText('Open'))
  await waitFor(() => {
    expect(navToMultiLevelBreak).toHaveBeenCalledTimes(1)
  })
})

test.each(['One row', 'Stacked panels'])(
  '%s scrolls to the view it opened in, once it has loaded',
  async shape => {
    const view = document.createElement('div')
    view.dataset.viewId = 'inspector_split'
    view.scrollIntoView = jest.fn()
    document.body.append(view)
    const { getByText } = open(undefined, true, feature, {
      stableViewId: 'inspector_split',
    })
    fireEvent.click(getByText(shape))
    fireEvent.click(getByText('Open'))
    expect(view.scrollIntoView).not.toHaveBeenCalled()
    await waitFor(() => {
      expect(view.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' })
    })
    view.remove()
  },
)
