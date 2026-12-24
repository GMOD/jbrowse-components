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
function slowDown({ session }: Opened, method: string) {
  const { rpcManager } = session
  const call = rpcManager.call.bind(rpcManager)
  jest
    .spyOn(rpcManager, 'call')
    .mockImplementation(async (...args: Parameters<typeof call>) => {
      if (args[1] === method) {
        await sleep(RECORDED_MS)
      }
      return call(...args)
    })
}

function historyOf({ rootModel }: Opened) {
  return (rootModel as WebRootModel).history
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
