import { suppressTeardownNoise } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { fireEvent, waitFor } from '@testing-library/react'

import {
  createView,
  doBeforeEach,
  hts,
  setup,
  volvoxConfigWithTracks,
} from './util.tsx'

import type { WebRootModel } from '../rootModel/rootModel.ts'
import type { Instance } from '@jbrowse/mobx-state-tree'
import type { LinearManhattanDisplayStateModel } from '@jbrowse/plugin-gwas'
import type { LinearMarkDisplayModel } from '@jbrowse/plugin-marks/LinearMarkDisplay/stateModel'

setup()

beforeEach(() => {
  doBeforeEach()
})

// undo destroys a track or a display in place (ADR-069)
suppressTeardownNoise()

const delay = { timeout: 40000 }

// What a display works out from its loaded data and writes by itself joins the
// step before it. As a step of its own, Undo cleared it, the display wrote it
// again, and no Undo got past it.

// Past the 300 ms an edit waits to be recorded, and the 400 ms a track edit
// waits to reach the session.
const RECORDED_MS = 900

const sleep = (ms: number) =>
  new Promise(resolve => {
    setTimeout(resolve, ms)
  })

type Opened = Awaited<ReturnType<typeof createView>>

// A file far enough away that what a display picks off it comes after the edit
// that opened the display is recorded.
function slowDown({ session }: Opened, ...methods: string[]) {
  const { rpcManager } = session
  const call = rpcManager.call.bind(rpcManager)
  jest
    .spyOn(rpcManager, 'call')
    .mockImplementation(async (...args: Parameters<typeof call>) => {
      if (methods.includes(args[1])) {
        await sleep(RECORDED_MS)
      }
      return call(...args)
    })
}

function historyOf({ rootModel }: Opened) {
  return (rootModel as WebRootModel).history
}

// The session is what the history holds there, still so once an answer to the
// undo would have been recorded, and redo is in reach.
async function landsOn(opened: Opened, index: number) {
  const history = historyOf(opened)
  await sleep(RECORDED_MS)
  expect(history.undoIdx).toBe(index)
  expect(history.canRedo).toBe(true)
  const state = history.history[index] as object
  expect({
    ...getSnapshot<object>(opened.session),
    focusedViewId: undefined,
  }).toEqual({
    ...state,
    focusedViewId: undefined,
  })
}

test('the index SNP a Manhattan plot picks is part of the step that opened it', async () => {
  const base = volvoxConfigWithTracks(['volvox_gwas'])
  const opened = await createView({
    ...base,
    tracks: base.tracks.map(t => ({
      ...t,
      adapter: {
        ...(t.adapter as object),
        ldAdapter: {
          type: 'PlinkLDAdapter',
          ldLocation: { uri: 'volvox.ld', locationType: 'UriLocation' },
        },
      },
      displays: [
        {
          type: 'LinearManhattanDisplay',
          marks: [{ mark: 'point', encoding: { y: 'score', color: 'r2' } }],
        },
      ],
    })),
  })
  const { view, findByTestId } = opened
  slowDown(opened, 'CoreGetEncodedLayers')
  const history = historyOf(opened)
  view.setNewView(5, 0)
  await sleep(RECORDED_MS)
  const before = history.undoIdx
  fireEvent.click(await findByTestId(hts('volvox_gwas'), {}, delay))
  await waitFor(() => {
    const display = view.tracks[0]?.displays[0] as
      | Instance<LinearManhattanDisplayStateModel>
      | undefined
    expect(display?.indexSnp).toBeDefined()
  }, delay)
  await sleep(RECORDED_MS)

  expect(history.undoIdx).toBe(before + 1)
  expect(JSON.stringify(history.history.at(-1))).toContain('indexSnp')

  history.undo()
  await landsOn(opened, before)
  expect(view.tracks).toHaveLength(0)
}, 60000)

test('the plot a mark display picks is part of the step that switched to it', async () => {
  const opened = await createView(volvoxConfigWithTracks(['bedtabix_genes']))
  const { view, findByTestId } = opened
  slowDown(opened, 'MarkScanPlotFields')
  const history = historyOf(opened)
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('bedtabix_genes'), {}, delay))
  await waitFor(() => {
    expect(view.tracks[0]?.displays[0]).toBeDefined()
  }, delay)
  await sleep(RECORDED_MS)
  const before = history.undoIdx
  const track = view.tracks[0]!
  const marks = track.compatibleDisplays.find(
    d => d.type === 'LinearMarkDisplay',
  )!
  await track.launchDisplay(marks.displayId)
  await waitFor(() => {
    const display = track.displays[0] as LinearMarkDisplayModel
    expect(display.conf.marks).toHaveLength(1)
  }, delay)
  await sleep(RECORDED_MS)

  expect(history.undoIdx).toBe(before + 1)
  expect(JSON.stringify(history.history.at(-1))).toContain('"marks":[{')

  history.undo()
  await landsOn(opened, before)
  expect(view.tracks[0]).toBe(track)
  expect(track.activeDisplay.type).toBe('LinearBasicDisplay')
}, 60000)

test('undo of opening a view drops the plot its mark display picked, and keeps redo', async () => {
  const opened = await createView(volvoxConfigWithTracks(['bedtabix_genes']))
  const { session } = opened
  const history = historyOf(opened)
  await sleep(RECORDED_MS)
  const before = history.undoIdx
  const second = await session.launchView('LinearGenomeView', {
    assembly: 'volvox',
    loc: 'ctgA:1..8000',
    tracks: [{ trackId: 'bedtabix_genes', type: 'LinearMarkDisplay' }],
  })
  await waitFor(() => {
    const display = second.tracks[0]?.displays[0] as
      | LinearMarkDisplayModel
      | undefined
    expect(display?.conf.marks).toHaveLength(1)
  }, delay)
  await sleep(RECORDED_MS)
  expect(history.undoIdx).toBe(before + 1)

  history.undo()
  await landsOn(opened, before)
  expect(session.views).toHaveLength(1)
}, 60000)

test('undo of opening a view asks nothing for a display it takes out', async () => {
  const opened = await createView(volvoxConfigWithTracks(['arc_test']))
  const { session } = opened
  const history = historyOf(opened)
  await sleep(RECORDED_MS)
  const before = history.undoIdx
  const second = await session.launchView('LinearGenomeView', {
    assembly: 'volvox',
    loc: 'ctgA:1..8000',
    tracks: [
      {
        trackId: 'arc_test',
        type: 'LinearMultiRowFeatureDisplay',
        rows: { field: 'name' },
      },
    ],
  })
  await waitFor(() => {
    const display = second.tracks[0]?.displays[0] as
      | { featuresCarryRowsField?: boolean }
      | undefined
    expect(display?.featuresCarryRowsField).toBe(true)
  }, delay)
  await sleep(RECORDED_MS)
  expect(history.undoIdx).toBe(before + 1)

  history.undo()
  await landsOn(opened, before)
  expect(session.queueOfDialogs).toHaveLength(0)
}, 60000)

test('undo of a pan made before the features decided a plot keeps the plot', async () => {
  const opened = await createView(volvoxConfigWithTracks(['bedtabix_genes']))
  const { view, findByTestId } = opened
  slowDown(opened, 'MarkScanPlotFields')
  const history = historyOf(opened)
  view.setNewView(5, 0)
  fireEvent.click(await findByTestId(hts('bedtabix_genes'), {}, delay))
  await waitFor(() => {
    expect(view.tracks[0]?.displays[0]).toBeDefined()
  }, delay)
  await sleep(RECORDED_MS)
  const track = view.tracks[0]!
  const marks = track.compatibleDisplays.find(
    d => d.type === 'LinearMarkDisplay',
  )!
  await track.launchDisplay(marks.displayId)
  await sleep(RECORDED_MS / 2)
  view.horizontalScroll(200)
  const plotted = () =>
    (track.displays[0] as LinearMarkDisplayModel).conf.marks.length
  await waitFor(() => {
    expect(plotted()).toBe(1)
  }, delay)
  await sleep(RECORDED_MS)
  const panned = history.undoIdx

  history.undo()
  await waitFor(() => {
    expect(plotted()).toBe(1)
  }, delay)
  await sleep(RECORDED_MS)
  expect(history.undoIdx).toBe(panned - 1)
  expect(history.canRedo).toBe(true)
}, 60000)

test('undo of opening a view opens no plot dialog for a scan that answers after it', async () => {
  const opened = await createView(volvoxConfigWithTracks(['gff3tabix_genes']))
  const { session } = opened
  const { rpcManager } = session
  const history = historyOf(opened)
  await sleep(RECORDED_MS)
  const before = history.undoIdx

  let release = () => {}
  const held = new Promise<void>(resolve => {
    release = resolve
  })
  let scanned = false
  const call = rpcManager.call.bind(rpcManager)
  jest
    .spyOn(rpcManager, 'call')
    .mockImplementation(async (...args: Parameters<typeof call>) => {
      const answer = await call(...args)
      if (args[1] === 'MarkScanPlotFields') {
        scanned = true
        await held
      }
      return answer
    })
  const launch = () =>
    session.launchView('LinearGenomeView', {
      assembly: 'volvox',
      loc: 'ctgA:1..8000',
      tracks: [{ trackId: 'gff3tabix_genes', type: 'LinearMarkDisplay' }],
    })
  await launch()
  await waitFor(() => {
    expect(scanned).toBe(true)
  }, delay)
  await sleep(RECORDED_MS)
  expect(history.undoIdx).toBe(before + 1)

  // answered within the task the detached view lives on for
  history.undo()
  release()
  await sleep(RECORDED_MS)
  expect(session.queueOfDialogs).toHaveLength(0)

  // and the same scan in a view still open does ask
  await launch()
  await waitFor(() => {
    expect(session.queueOfDialogs).toHaveLength(1)
  }, delay)
}, 60000)

// Each display with a row sidebar, with the call that brings its rows and the
// one that clusters them.
const ROW_DISPLAYS = [
  {
    trackId: 'gff3tabix_genes',
    display: {
      type: 'LinearMarkDisplay',
      marks: [{ mark: 'rect' }],
      rows: { field: 'type' },
    },
    pos: 1200,
    fetches: 'CoreGetEncodedLayers',
    clusters: 'MarkClusterRows',
  },
  {
    trackId: 'volvox_microarray_multi_multirowxy',
    display: { type: 'LinearWiggleDisplay' },
    pos: 1200,
    fetches: 'RenderMultiWiggleData',
    clusters: 'MultiWiggleClusterScoreMatrix',
  },
  {
    trackId: 'volvox_test_vcf',
    display: { type: 'LinearVariantDisplay' },
    pos: 5005,
    fetches: 'MultiSampleVariantGetCellData',
    clusters: 'MultiSampleVariantClusterGenotypeMatrix',
  },
  {
    trackId: 'volvox_maf',
    display: { type: 'LinearMafDisplay' },
    pos: 1200,
    fetches: 'LinearMafGetAlignmentData',
    clusters: 'LinearMafClusterIdentityMatrix',
  },
]

test.each(
  ROW_DISPLAYS.flatMap(d => [
    { ...d, launch: { sortRowsBy: { refName: 'ctgA', pos: d.pos } } },
    { ...d, launch: { runClustering: true } },
  ]),
)(
  'the rows of a $display.type launched with $launch are ordered in the step that launched it',
  async ({ trackId, display, launch, fetches, clusters }) => {
    const opened = await createView(volvoxConfigWithTracks([trackId]))
    const { session } = opened
    slowDown(opened, fetches, clusters)
    const history = historyOf(opened)
    await sleep(RECORDED_MS)
    const before = history.undoIdx
    const second = await session.launchView('LinearGenomeView', {
      assembly: 'volvox',
      loc: 'ctgA:1..8000',
      tracks: [{ trackId, ...display, ...launch }],
    })
    const rowSort = () =>
      (second.tracks[0]?.displays[0] as { rowSort?: string[] } | undefined)
        ?.rowSort ?? []
    await waitFor(() => {
      expect(rowSort().length).toBeGreaterThan(1)
    }, delay)
    await sleep(RECORDED_MS)
    expect(history.undoIdx).toBe(before + 1)

    history.undo()
    await landsOn(opened, before)
    expect(session.views).toHaveLength(1)

    history.redo()
    await sleep(RECORDED_MS)
    expect(history.undoIdx).toBe(before + 1)
    expect(session.views).toHaveLength(2)
  },
  60000,
)
