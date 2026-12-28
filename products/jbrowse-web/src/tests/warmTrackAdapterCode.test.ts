import path from 'node:path'

import RpcManager from '@jbrowse/core/rpc/RpcManager'
import { getEnv } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { waitFor } from '@testing-library/react'

import { createTestSessionAsync } from '../rootModel/test_util.ts'

import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('../makeWorkerInstance', () => () => {})

const gff = path.join(__dirname, '../../test_data/volvox/volvox.sort.gff3.gz')

// The pool gives each id its own worker, so a warm-up sent under any id but the
// one the track's requests use boots and warms a worker the track never asks.
// A config.json track is frozen, and its raw adapter snapshot hashes to another
// id than the one its config node reads.
test('a pending track loads its adapter code and reads its index under the id its requests use', async () => {
  const call = jest.spyOn(RpcManager.prototype, 'call')
  await createTestSessionAsync({
    jbrowseConfig: {
      assemblies: [sequenceAssembly('volvox', { ctgA: 'A'.repeat(100) })],
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'genes',
          assemblyNames: ['volvox'],
          adapter: {
            type: 'Gff3TabixAdapter',
            gffGzLocation: { localPath: gff },
            index: { location: { localPath: `${gff}.tbi` } },
          },
        },
      ],
    },
    sessionSnapshot: {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'volvox',
          loc: 'ctgA:1-50',
          tracks: ['genes'],
        },
      ],
    },
  })
  const idOf = (method: string) =>
    call.mock.calls.find(([, m]) => m === method)?.[0]
  await waitFor(() => {
    expect(idOf('RenderFeatureData')).toBeDefined()
  })
  await Promise.allSettled(call.mock.results.map(r => r.value))
  expect(call.mock.calls[0]).toEqual([
    idOf('RenderFeatureData'),
    'CoreLoadTrackCode',
    { adapterTypes: ['Gff3TabixAdapter'], rpcMethods: ['RenderFeatureData'] },
  ])
  expect(call.mock.calls[1]).toEqual([
    idOf('RenderFeatureData'),
    'CoreGetRefNames',
    expect.objectContaining({ assemblyName: 'volvox', prewarm: true }),
  ])
})

// A star of 241 liftOver files answers the anchor's refNames from every child's
// index unless told which lanes, and only its display knows; the warm-up
// still loads its code. The PAFs do not exist, so the display's own fetch fails.
test('a pending track whose source declares its lanes loads its code and reads no index', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const call = jest.spyOn(RpcManager.prototype, 'call')
  call.mockClear()
  await createTestSessionAsync({
    jbrowseConfig: {
      assemblies: [sequenceAssembly('volvox', { ctgA: 'A'.repeat(100) })],
      tracks: [
        {
          type: 'SyntenyTrack',
          trackId: 'star',
          assemblyNames: ['volvox', 'volvox_random', 'volvox_del'],
          adapter: {
            type: 'MultiPairwiseSyntenyAdapter',
            subadapters: [
              {
                type: 'PAFAdapter',
                pafLocation: { localPath: '/nonexistent/a.paf' },
                assemblyNames: ['volvox_random', 'volvox'],
              },
              {
                type: 'PAFAdapter',
                pafLocation: { localPath: '/nonexistent/b.paf' },
                assemblyNames: ['volvox_del', 'volvox'],
              },
            ],
          },
        },
      ],
    },
    sessionSnapshot: {
      views: [
        {
          type: 'LinearGenomeView',
          assembly: 'volvox',
          loc: 'ctgA:1-50',
          tracks: ['star'],
        },
      ],
    },
  })
  const isWarmUp = ([, m, a]: [unknown, string, unknown]) =>
    m === 'CoreLoadTrackCode' &&
    (a as { adapterTypes: string[] }).adapterTypes.includes(
      'MultiPairwiseSyntenyAdapter',
    )
  await waitFor(() => {
    expect(call.mock.calls.some(c => isWarmUp(c as never))).toBe(true)
  })
  await Promise.allSettled(call.mock.results.map(r => r.value))
  // the warm-up sends its two calls back to back; the display's own fetch
  // renames later, naming its lanes
  const next = call.mock.calls[call.mock.calls.findIndex(c => isWarmUp(c)) + 1]
  expect(next?.[1]).not.toBe('CoreGetRefNames')
})

// A saved session or share link holds its tracks already open, with no launch
// pending; their workers boot before the view has a width to fetch at.
test('a restored open track loads its adapter code before the view has a width', async () => {
  const call = jest.spyOn(RpcManager.prototype, 'call')
  call.mockClear()
  const session = await createTestSessionAsync({
    jbrowseConfig: {
      assemblies: [sequenceAssembly('volvox', { ctgA: 'A'.repeat(100) })],
      tracks: ['open', 'minimized'].map(trackId => ({
        type: 'FeatureTrack',
        trackId,
        assemblyNames: ['volvox'],
        adapter: {
          type: 'Gff3TabixAdapter',
          gffGzLocation: { localPath: gff },
          index: { location: { localPath: `${gff}.tbi` } },
          ...(trackId === 'minimized' ? { dontRedispatch: ['x'] } : {}),
        },
      })),
    },
  })
  // `createTestSessionAsync` measures the views it restores, which a page does
  // only once React has laid them out
  const snapshot = {
    bpPerPx: 1,
    offsetPx: 0,
    displayedRegions: [
      { refName: 'ctgA', start: 0, end: 100, assemblyName: 'volvox' },
    ],
    tracks: ['open', 'minimized'].map(trackId => ({
      type: 'FeatureTrack',
      configuration: trackId,
      minimized: trackId === 'minimized',
      displays: [
        {
          type: 'LinearBasicDisplay',
          configuration: `${trackId}-LinearBasicDisplay`,
        },
      ],
    })),
  }
  await getEnv(session).pluginManager.preloadSessionTypes({
    views: [{ ...snapshot, type: 'LinearGenomeView' }],
  })
  const openView = () =>
    session.addView('LinearGenomeView', snapshot) as LinearGenomeViewModel
  const view = openView()
  await waitFor(() => {
    expect(call.mock.calls.some(([, m]) => m === 'CoreLoadTrackCode')).toBe(
      true,
    )
  })
  await Promise.allSettled(call.mock.results.map(r => r.value))
  expect(call.mock.calls.some(([, m]) => m === 'CoreGetRefNames')).toBe(false)
  const warmed = call.mock.calls.filter(([, m]) => m === 'CoreLoadTrackCode')
  expect(warmed).toHaveLength(1)
  const [open] = view.tracks
  expect(warmed[0]![0]).toBe(open!.rpcSessionId)
  expect(warmed[0]![2]).toEqual({
    adapterTypes: ['Gff3TabixAdapter'],
    rpcMethods: ['RenderFeatureData'],
  })
  // a view measured as it opens is about to fetch, which boots the workers
  call.mockClear()
  openView().setWidth(800)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(call).not.toHaveBeenCalled()
})
