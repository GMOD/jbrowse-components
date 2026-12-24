import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { tickReachPx } from './rulerLabels.ts'

import type { CircularViewModel } from './model.ts'
import type { MenuItem } from '@jbrowse/core/ui'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

async function circle(assembly: string[], spec: Record<string, unknown> = {}) {
  const session = createTestSession() as any
  session.addAssemblyConf(
    sequenceAssembly('A', { a1: 3000, a2: 2000, a3: 1000 }),
  )
  session.addAssemblyConf(sequenceAssembly('B', { b1: 3000, b2: 2000 }))
  session.addSessionTrackConf({
    trackId: 'genesA',
    type: 'FeatureTrack',
    assemblyNames: ['A'],
    adapter: { type: 'FromConfigAdapter', features: [] },
  })
  const view = (await session.launchView('CircularView', {
    assembly,
    ...spec,
  })) as CircularViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined, { timeout: 30000 })
  return { session, view }
}

function names(view: CircularViewModel) {
  return view.displayedRegions.map(r => r.refName)
}

function menuOn(view: CircularViewModel, refName: string) {
  const slice = view.staticSlices.find(
    s => !s.region.elided && s.region.refName === refName,
  )!
  return view.chromosomeMenuItems(slice.key)
}

function labels(items: MenuItem[]) {
  return items.map(i => ('label' in i ? i.label : undefined))
}

function click(items: MenuItem[], label: string) {
  const item = items.find(i => 'label' in i && i.label === label)
  if (!item || !('onClick' in item)) {
    throw new Error(`no "${label}" among ${labels(items).join(', ')}`)
  }
  item.onClick({})
}

test('hiding chromosomes is undone at once, in the order they were in', async () => {
  const { view } = await circle(['A'], { regions: ['a3', 'a1', 'a2'] })
  expect(labels(menuOn(view, 'a1'))).toEqual([
    'Show only a1',
    'Hide a1',
    'Open in linear genome view',
  ])
  click(menuOn(view, 'a1'), 'Hide a1')
  expect(names(view)).toEqual(['a3', 'a2'])
  click(menuOn(view, 'a2'), 'Show only a2')
  expect(names(view)).toEqual(['a2'])
  expect(labels(menuOn(view, 'a2'))).toEqual([
    'Show all chromosomes',
    'Open in linear genome view',
  ])
  click(view.menuItems(), 'Show all chromosomes')
  expect(names(view)).toEqual(['a3', 'a1', 'a2'])
  expect(labels(view.menuItems())).not.toContain('Show all chromosomes')
}, 40000)

test('a circle opened on some chromosomes offers the rest of its genome', async () => {
  const { view } = await circle(['A'], { regions: ['a2'] })
  click(menuOn(view, 'a2'), 'Show all chromosomes')
  expect(names(view)).toEqual(['a1', 'a2', 'a3'])
}, 40000)

test('showing one chromosome of two genomes keeps the other genome whole', async () => {
  const { view } = await circle(['A', 'B'], { autoDiagonalize: false })
  click(menuOn(view, 'a2'), 'Show only a2 of A')
  expect(names(view)).toEqual(['a2', 'b1', 'b2'])
  expect(labels(menuOn(view, 'b1'))).toContain('Hide b1 of B')
  click(menuOn(view, 'a2'), 'Show all chromosomes')
  expect(names(view)).toEqual(['a1', 'a2', 'a3', 'b1', 'b2'])
}, 40000)

// a re-order replaces the regions, and so forgets the ones before the hide
test('two genomes still offer the rest after the regions are replaced', async () => {
  const { view } = await circle(['A', 'B'], { autoDiagonalize: false })
  click(menuOn(view, 'a1'), 'Hide a1 of A')
  view.setDisplayedRegions(view.displayedRegions.toReversed())
  expect(names(view)).toEqual(['b2', 'b1', 'a3', 'a2'])
  click(view.menuItems(), 'Show all chromosomes')
  expect(names(view)).toEqual(['b1', 'b2', 'a1', 'a2', 'a3'])
}, 40000)

test('a saved session brings hidden chromosomes back in the order they were in', async () => {
  const { session, view } = await circle(['A'], { regions: ['a3', 'a1', 'a2'] })
  click(menuOn(view, 'a1'), 'Hide a1')
  const { id, ...saved } = JSON.parse(JSON.stringify(getSnapshot(view)))
  const reopened = session.addView('CircularView', saved) as CircularViewModel
  expect(names(reopened)).toEqual(['a3', 'a2'])
  reopened.showAllRegions()
  expect(names(reopened)).toEqual(['a3', 'a1', 'a2'])
}, 40000)

test('a chromosome drawn twice is not hidden down to an empty circle', async () => {
  const { view } = await circle(['A'], { regions: ['a1'] })
  view.setDisplayedRegions([...view.displayedRegions, ...view.displayedRegions])
  expect(labels(menuOn(view, 'a1'))).not.toContain('Hide a1')
}, 40000)

// the SV inspector sets its circle's regions from its sheet, and would put a
// hidden chromosome straight back
test('a circle whose host picks the regions offers none of them', async () => {
  const { view } = await circle(['A'], {
    importForm: { show: false },
    regions: ['a1', 'a2'],
  })
  expect(labels(menuOn(view, 'a1'))).toEqual(['Open in linear genome view'])
  expect(labels(view.menuItems())).not.toContain('Show all chromosomes')
}, 40000)

// the names stand outside the circle, and the 80 px margin the view once kept
// hid that opening their ring did not refit it
test('a gene ring opened on one chromosome makes room for its names', async () => {
  const { view } = await circle(['A'], { regions: ['a1'] })
  view.setHeight(780)
  const bare = view.radiusPx
  await view.launchTrack('genesA')
  expect(view.namesFeaturesOutside).toBe(true)
  // a leader ends 18 px past the ticks with a 13 px line centred on it, clear
  // of the 6 px resize handle
  expect(view.height / 2 - view.radiusPx).toBeGreaterThan(
    tickReachPx + 18 + 6.5 + 6,
  )
  view.hideTrack('genesA')
  expect(view.radiusPx).toBeCloseTo(bare)
}, 40000)

// dragging the view a pixel past square moved the circle 30 px up
test('a circle naming its features keeps its place as the view passes square', async () => {
  const { view } = await circle(['A'], { regions: ['a1'], tracks: ['genesA'] })
  view.setWidth(500)
  view.setHeight(500)
  const [, square] = view.circleCenterXY
  view.setHeight(501)
  expect(Math.abs(view.circleCenterXY[1] - square)).toBeLessThan(1)
}, 40000)

test('a chromosome opens in a linear view with its rings', async () => {
  const { session, view } = await circle(['A'], { tracks: ['genesA'] })
  await when(() => view.tracks.length === 1, { timeout: 30000 })
  click(menuOn(view, 'a2'), 'Open in linear genome view')
  await when(() => session.views.length === 2, { timeout: 30000 })
  const linear = session.views[1]
  linear.setWidth(800)
  await when(() => linear.tracks.length === 1, { timeout: 30000 })
  expect(linear.displayedRegions.map((r: any) => r.refName)).toEqual(['a2'])
  expect(linear.tracks[0].configuration.trackId).toBe('genesA')
}, 40000)
