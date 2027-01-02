import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import { findMenuItem, sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { CircularViewModel } from '../CircularView/model.ts'
import type { DisplayModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { MenuItem } from '@jbrowse/core/ui'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

interface RingMenuDisplay extends DisplayModel {
  loadedRegions: ReadonlyMap<number, unknown>
  contextMenuItems: () => MenuItem[]
  openContextMenu: (info: Record<string, unknown>) => void
  setSort: (sort: { field: string; pos: number; refName: string }) => void
}

/** One track as a ring, or as the same display in a linear view. */
async function openDisplay(
  viewType: 'CircularView' | 'LinearGenomeView',
  type: string,
  track: Record<string, unknown>,
) {
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('volvox', { ctgA: 10_000 }))
  session.addSessionTrackConf({
    trackId: 't',
    name: 't',
    assemblyNames: ['volvox'],
    ...track,
  })
  const view = (await session.launchView(viewType, {
    assembly: 'volvox',
    ...(viewType === 'LinearGenomeView' ? { loc: 'ctgA:1-10,000' } : {}),
    tracks: [{ trackId: 't', displaySnapshot: { type } }],
  })) as CircularViewModel
  view.setWidth(800)
  await session.assemblyManager.waitForAssembly('volvox')
  await when(() => view.tracks.length > 0)
  const display = view.tracks[0]!.displays[0] as unknown as RingMenuDisplay
  await when(() => display.loadedRegions.size > 0, { timeout: 20000 })
  return display
}

function labels(items: MenuItem[]) {
  return items.flatMap(i => ('label' in i ? [String(i.label)] : []))
}

const gene = {
  uniqueId: 'g1',
  type: 'gene',
  refName: 'ctgA',
  start: 100,
  end: 1900,
  strand: 1,
  subfeatures: [
    {
      uniqueId: 't1',
      type: 'mRNA',
      refName: 'ctgA',
      start: 100,
      end: 1900,
      strand: 1,
      subfeatures: [
        { type: 'exon', refName: 'ctgA', start: 100, end: 300, strand: 1 },
        { type: 'exon', refName: 'ctgA', start: 1500, end: 1900, strand: 1 },
      ],
    },
  ],
}

async function geneMenu(viewType: 'CircularView' | 'LinearGenomeView') {
  const display = (await openDisplay(viewType, 'LinearBasicDisplay', {
    type: 'FeatureTrack',
    adapter: { type: 'FromConfigAdapter', features: [gene] },
  })) as RingMenuDisplay & {
    laidOutDataMap: ReadonlyMap<number, { flatbushItems: unknown[] }>
  }
  display.openContextMenu({
    item: display.laidOutDataMap.get(0)!.flatbushItems[0],
    displayedRegionIndex: 0,
    clientX: 0,
    clientY: 0,
  })
  return labels(display.contextMenuItems())
}

test('a gene ring leaves out the rows that move a linear view', async () => {
  const moves = ['Zoom to feature', 'Collapse introns...']
  expect(await geneMenu('LinearGenomeView')).toEqual(
    expect.arrayContaining(moves),
  )
  const ring = await geneMenu('CircularView')
  expect(ring).toContain('Get sequence...')
  expect(ring.filter(l => moves.includes(l))).toEqual([])
}, 40000)

test('a reads ring sorts by no center line', async () => {
  const sorts = async (viewType: 'CircularView' | 'LinearGenomeView') => {
    const display = await openDisplay(viewType, 'LinearAlignmentsDisplay', {
      type: 'AlignmentsTrack',
      adapter: {
        type: 'FromConfigAdapter',
        features: [{ uniqueId: 'r', refName: 'ctgA', start: 100, end: 900 }],
      },
    })
    const items = () => {
      const sort = findMenuItem(display.trackMenuItems(), 'Sort by')
      return sort && 'subMenu' in sort ? resolveSubMenu(sort) : []
    }
    const offered = labels(items())
    // the sort a read's own menu writes, on a ring too
    display.setSort({ field: 'base', pos: 500, refName: 'ctgA' })
    const ticked = items().filter(i => 'checked' in i && i.checked)
    return { offered, ticked: labels(ticked) }
  }
  const linear = await sorts('LinearGenomeView')
  expect(linear.offered).toContain('Base')
  expect(linear.ticked).toEqual(['Base'])
  const ring = await sorts('CircularView')
  expect(ring.offered).toContain('Start position')
  expect(ring.offered).not.toContain('Base')
  expect(ring.ticked).toEqual([])
}, 40000)
