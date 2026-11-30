import { createTestSession } from '@jbrowse/web/testUtils'
import { observable, when } from 'mobx'

import { KIND_BASE, KIND_BASE_TILE } from '../LinearSyntenyRPC/syntenyKinds.ts'
import { packSyntenyFeatureData, syntenyFetchesLanded } from './testUtils.ts'

import type { SyntenyGeometry } from '../LinearSyntenyRPC/buildSyntenyGeometry.ts'
import type { LinearSyntenyViewModel } from '../LinearSyntenyView/model.ts'
import type { SyntenyRenderingBackend } from './syntenyRenderingBackendTypes.ts'

// **What the drift tables cannot see.** A cross-backend gate proves the two
// backends draw the same picture; nothing in it says how often the bytes behind
// that picture were re-sent. The clicked outline is an upload CELL now, so its
// schedule is a property of the model's getters rather than of a renderer's
// early-out — and the way that goes wrong is silent and expensive: a cell keyed
// on a value read through `renderParams` moves on every pan frame and every
// hover, because `renderParams` carries the two rows' `offsetPx` and `bpPerPx`.
// Each such tick is an O(instanceCount) scan in `packClickedOutlineInstances`
// plus a `hal.uploadBuffer`, for as long as a ribbon stays selected — at the
// 500k-instance whole-genome target that is every pointermove of a drag-pan.
//
// So this file asserts the schedule directly: what moves the outline cell, what
// does not, and that the installer's diff agrees.
jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// volvox.paf has no fixture: served as an empty file, a valid PAF with no rows
beforeEach(() => {
  fetchMock.mockResponse('')
})

const assembly = (name: string) => ({
  name,
  sequence: {
    type: 'ReferenceSequenceTrack',
    trackId: `${name}_refseq`,
    adapter: {
      type: 'FromConfigSequenceAdapter',
      features: [
        {
          refName: 'ctgA',
          uniqueId: `${name}-ctgA`,
          start: 0,
          end: 16000,
          seq: 'a'.repeat(16000),
        },
      ],
    },
  },
})

// Two features, one BASE instance each, so a second click is a different
// `clickedFeatureId` and therefore a different outline.
const GEOMETRY: SyntenyGeometry = {
  bp1: Float32Array.from([0, 200]),
  bp2: Float32Array.from([100, 300]),
  bp3: Float32Array.from([100, 300]),
  bp4: Float32Array.from([0, 200]),
  base0: 0,
  base1: 0,
  kinds: Uint8Array.from([KIND_BASE, KIND_BASE]),
  instanceFeatureIdx: Uint32Array.from([0, 1]),
  instanceCount: 2,
}

const FEATURES = packSyntenyFeatureData([
  { id: 'aln-a', start: 0, end: 100 },
  { id: 'aln-b', start: 200, end: 300 },
])

// The same two alignments a commit later, in the other order — `compareDrawOrder`
// sorts on on-screen pixels. A stored offset still reads 1 here and outlines the
// wrong ribbon.
const REORDERED = packSyntenyFeatureData([
  { id: 'aln-b', start: 200, end: 300 },
  { id: 'aln-a', start: 0, end: 100 },
])

const WITHOUT_A = packSyntenyFeatureData([
  { id: 'aln-b', start: 200, end: 300 },
])

const ONE_INSTANCE: SyntenyGeometry = {
  ...GEOMETRY,
  kinds: Uint8Array.from([KIND_BASE]),
  instanceFeatureIdx: Uint32Array.from([0]),
  instanceCount: 1,
}

// Records which keys the installer's diff pushed, which is the whole question
// here — the frame itself is not.
function recordingBackend() {
  // observable, so the `when`s below track it: the lifecycle autoruns are
  // synchronous at action end, and a plain array would make a `when` that
  // outlives that a hang rather than a failure
  const uploaded = observable.array<number>([])
  const backend: SyntenyRenderingBackend = {
    upload(key) {
      uploaded.push(key)
    },
    release() {},
    renderBlocks() {
      return true
    },
    setErrorHandler() {},
    releaseOffscreenTargets() {},
    dispose() {},
  }
  return { uploaded, backend }
}

async function openSelectedRibbon(geometry = GEOMETRY) {
  const session = createTestSession()
  session.addAssemblyConf(assembly('volvox'))
  session.addAssemblyConf(assembly('volvox2'))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'pair',
    name: 'pair',
    assemblyNames: ['volvox', 'volvox2'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'volvox.paf', locationType: 'UriLocation' },
      queryAssembly: 'volvox',
      targetAssembly: 'volvox2',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'volvox' }, { assembly: 'volvox2' }],
    tracks: ['pair'],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  const level = view.levels[0]!
  await when(() => level.linearSyntenyDisplays.length > 0)
  const display = level.linearSyntenyDisplays[0]!
  await when(() => display.renderParams !== undefined)
  await syntenyFetchesLanded(view)

  // the RPC's answer, then a click on the first ribbon
  display.setRpcData(FEATURES, geometry, display.regionSignature)
  display.setClickedInstance(0)
  const { uploaded, backend } = recordingBackend()
  level.startRenderingBackend(backend)
  await when(() => uploaded.includes(display.outlineKey))
  return { view, level, display, uploaded }
}

test('a pan and a hover leave the outline cell alone', async () => {
  const { view, level, display, uploaded } = await openSelectedRibbon()
  // the rows open fit-to-width, where a pan has nowhere to go
  for (const row of view.views) {
    row.zoomTo(row.bpPerPx / 2)
  }
  const cell = display.outlineCell
  expect(cell?.kind).toBe('outline')
  expect(level.syntenyCells.get(display.outlineKey)).toBe(cell)
  const before = uploaded.length
  const params = display.renderParams

  view.views[0]!.horizontalScroll(120)
  view.views[1]!.horizontalScroll(120)
  display.setHoveredInstanceIdx(1)

  // the pan really did move the frame — otherwise the assertions below are
  // about a view that never changed
  expect(display.renderParams).not.toBe(params)
  expect(display.renderParams!.offsetPx0).not.toBe(params!.offsetPx0)

  expect(display.outlineCell).toBe(cell)
  expect(level.syntenyCells.get(display.outlineKey)).toBe(cell)
  expect(uploaded).toHaveLength(before)
}, 20000)

// The other half, and what keeps the test above from passing vacuously on a
// dead autorun: a click DOES move the cell, and reaches the backend under the
// outline's own key while the track's ribbon buffer stays where it is.
test('a new selection re-uploads the outline and nothing else', async () => {
  const { display, level, uploaded } = await openSelectedRibbon()
  const countOf = (key: number) => uploaded.filter(k => k === key).length
  const cell = display.outlineCell
  const ribbons = level.syntenyCells.get(display.displayKey)
  const outlineUploads = countOf(display.outlineKey)
  const ribbonUploads = countOf(display.displayKey)

  display.setClickedInstance(1)

  expect(display.outlineCell).not.toBe(cell)
  await when(() => countOf(display.outlineKey) > outlineUploads)
  expect(level.syntenyCells.get(display.displayKey)).toBe(ribbons)
  expect(countOf(display.displayKey)).toBe(ribbonUploads)
}, 20000)

// The click's own side effect causes the commit: the details drawer narrows the
// view, which moves the snapped fetch window. See
// `agent-docs/mechanisms/ui-state-holds-keys-not-indices.md`.
test('a refetch still carrying the feature keeps the outline on it', async () => {
  const { display } = await openSelectedRibbon()
  expect(display.clickedFeatureId).toBe(1)

  display.setRpcData(REORDERED, { ...GEOMETRY }, display.regionSignature)

  expect(display.clickedFeatureId).toBe(2)
  expect(display.outlineCell?.kind).toBe('outline')
}, 20000)

// The other half, and what makes the survival above safe: an id the new payload
// does not carry resolves to 0, which is the release.
test('a refetch that dropped the feature releases the outline', async () => {
  const { display } = await openSelectedRibbon()

  display.setRpcData(WITHOUT_A, ONE_INSTANCE, display.regionSignature)

  expect(display.clickedFeatureId).toBe(0)
  expect(display.outlineCell).toBeUndefined()
}, 20000)

// The drawer shows one feature, so one ribbon is outlined across the whole
// stack: a click in one band releases whatever another band had selected.
test('a click in one band releases the outline in every other band', async () => {
  const session = createTestSession()
  session.addAssemblyConf(assembly('volvox'))
  session.addAssemblyConf(assembly('volvox2'))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'pair',
    name: 'pair',
    assemblyNames: ['volvox', 'volvox2'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'volvox.paf', locationType: 'UriLocation' },
      queryAssembly: 'volvox',
      targetAssembly: 'volvox2',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [
      { assembly: 'volvox' },
      { assembly: 'volvox2' },
      { assembly: 'volvox' },
    ],
    tracks: [['pair'], ['pair']],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  await when(() =>
    view.levels.every(level => level.linearSyntenyDisplays.length > 0),
  )
  const [upper, lower] = view.levels.map(level => ({
    level,
    display: level.linearSyntenyDisplays[0]!,
  }))
  await syntenyFetchesLanded(view)
  for (const { display } of [upper!, lower!]) {
    display.setRpcData(FEATURES, GEOMETRY, display.regionSignature)
  }

  upper!.level.setClickedFeature({
    key: upper!.display.displayKey,
    instanceIndex: 0,
  })
  expect(upper!.display.clickedFeatureId).toBe(1)

  lower!.level.setClickedFeature({
    key: lower!.display.displayKey,
    instanceIndex: 1,
  })
  expect(lower!.display.clickedFeatureId).toBe(2)
  expect(upper!.display.clickedFeatureId).toBe(0)
}, 20000)

// One alignment walked as three match tiles: the first two meet edge to edge,
// and a deletion splits off the third.
const TILED: SyntenyGeometry = {
  bp1: Float32Array.from([0, 50, 150]),
  bp2: Float32Array.from([50, 100, 200]),
  bp3: Float32Array.from([50, 100, 150]),
  bp4: Float32Array.from([0, 50, 100]),
  base0: 0,
  base1: 0,
  kinds: Uint8Array.from([KIND_BASE_TILE, KIND_BASE_TILE, KIND_BASE_TILE]),
  instanceFeatureIdx: Uint32Array.from([0, 0, 0]),
  instanceCount: 3,
}

test('a hover moving along one stretch hands the frame the same params', async () => {
  const { display } = await openSelectedRibbon(TILED)
  display.setHoveredInstanceIdx(0)
  const params = display.renderParams

  display.setHoveredInstanceIdx(1)
  expect(display.renderParams).toBe(params)

  display.setHoveredInstanceIdx(2)
  expect(display.renderParams).not.toBe(params)
}, 20000)
