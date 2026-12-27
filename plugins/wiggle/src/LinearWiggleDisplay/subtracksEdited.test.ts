import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { applySnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'
import { waitFor } from '@testing-library/react'

import type { LinearWiggleDisplayModel } from './model.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const LENGTH = 100_000
const refNames = ['ctgA', 'ctgB']

function scored(start: number, extra = {}) {
  return refNames.map(refName => ({
    uniqueId: `${refName}-${start}`,
    refName,
    start,
    end: start + 100,
    score: 1,
    ...extra,
  }))
}

const subtrack = (source: string, color: string) => ({
  type: 'FromConfigAdapter',
  source,
  color,
  features: scored(0),
})

// The real adapter, RPC and worker code on this thread, for the row list the
// display and the worker hand each other
async function openTrack(adapter: Record<string, unknown>) {
  const session = await createTestSessionAsync({
    jbrowseConfig: {
      assemblies: [sequenceAssembly('volvox', { ctgA: LENGTH, ctgB: LENGTH })],
      tracks: [
        {
          type: 'MultiQuantitativeTrack',
          trackId: 'multi',
          name: 'multi',
          assemblyNames: ['volvox'],
          adapter,
        },
      ],
    },
    sessionSnapshot: {
      views: [
        {
          id: 'lgv',
          type: 'LinearGenomeView',
          bpPerPx: 1,
          displayedRegions: refNames.map(refName => ({
            assemblyName: 'volvox',
            refName,
            start: 0,
            end: LENGTH,
          })),
          tracks: [
            {
              type: 'MultiQuantitativeTrack',
              configuration: 'multi',
              displays: [{ type: 'LinearWiggleDisplay' }],
            },
          ],
        },
      ],
    },
  })
  const view = session.views[0] as LinearGenomeViewModel
  const track = view.tracks[0]!
  return {
    view,
    config: track.configuration as AnyConfigurationModel & {
      adapter: AnyConfigurationModel
    },
    display: track.displays[0] as LinearWiggleDisplayModel,
  }
}

const settled = { timeout: 10000 }

test('an edit of the subtracks redraws the rows, with a contig off screen still holding the old ones', async () => {
  const { view, config, display } = await openTrack({
    type: 'MultiWiggleAdapter',
    subadapters: [subtrack('a', 'blue'), subtrack('b', 'blue')],
  })
  const rows = () => display.discoveredRows.map(r => `${r.name}:${r.color}`)
  view.setNewView(300, 0)
  await waitFor(() => {
    expect(display.loadedRegions.size).toBe(2)
  }, settled)
  expect(rows()).toEqual(['a:blue', 'b:blue'])
  view.setNewView(1, 0)

  applySnapshot(config.adapter, {
    type: 'MultiWiggleAdapter',
    subadapters: [subtrack('a', 'red'), subtrack('c', 'green')],
  })
  await waitFor(() => {
    expect(rows()).toEqual(['a:red', 'c:green'])
  }, settled)
  expect(display.rpcDataMap.get(0)!.sources.map(s => s.numFeatures)).toEqual([
    1, 1,
  ])
  expect(display.rpcDataMap.get(1)!.sources.map(s => s.name)).toEqual([
    'a',
    'b',
  ])

  display.reload()
  expect(display.loadedRegions.size).toBe(0)
  await waitFor(() => {
    expect(rows()).toEqual(['a:red', 'c:green'])
  }, settled)
}, 30000)

test('a one-file adapter keeps the row a pan leaves behind', async () => {
  const { view, display } = await openTrack({
    type: 'FromConfigAdapter',
    features: [
      ...scored(0, { source: 'a' }),
      ...scored(50_000, { source: 'b' }),
    ],
  })
  view.setNewView(1, 0)
  await waitFor(() => {
    expect(display.discoveredRows.map(r => r.name)).toEqual(['a'])
  }, settled)
  view.setNewView(1, 50_000)
  await waitFor(() => {
    expect(display.discoveredRows.map(r => r.name)).toEqual(['a', 'b'])
  }, settled)
}, 30000)
