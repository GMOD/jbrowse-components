import { openFeatureWidget } from '@jbrowse/core/util'
import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { fireEvent, render, screen } from '@testing-library/react'
import { when } from 'mobx'

import { getFeatureAtIndex } from '../LinearSyntenyDisplay/model.ts'
import { syntenyWidgetFeature } from '../LinearSyntenyDisplay/syntenyWidgetFeature.ts'
import { syntenyFetchesLanded } from '../LinearSyntenyDisplay/testUtils.ts'
import LinkToSyntenyView from '../SyntenyFeatureDetail/LinkToSyntenyView.tsx'
import { runDiagonalize } from './util/runDiagonalize.ts'

import type { SyntenyFeatureDetailModel } from '../SyntenyFeatureDetail/types.ts'
import type { LinearSyntenyViewModel } from './model.ts'
import type { Feature } from '@jbrowse/core/util'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// Each test's file has its own name, since a worker keeps the adapter it opened
const files = new Map<string, string>()
beforeEach(() => {
  fetchMock.mockResponse(req =>
    Promise.resolve(files.get(req.url.split('/').at(-1)!) ?? ''),
  )
})

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup()
  }
})

const row = (...columns: (string | number)[]) => columns.join('\t')

/**
 * A two-row view of genome A over genome B, on a PAF of `rows` whose query
 * columns are A
 */
async function openPaf({
  a,
  b,
  rows,
  ...spec
}: {
  a: Record<string, number>
  b: Record<string, number>
  rows: string[]
} & Record<string, unknown>) {
  const uri = `alignments${files.size}.paf`
  files.set(uri, rows.join('\n'))
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('A', a))
  session.addAssemblyConf(sequenceAssembly('B', b))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'ab',
    name: 'ab',
    assemblyNames: ['A', 'B'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri, locationType: 'UriLocation' },
      queryAssembly: 'A',
      targetAssembly: 'B',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'A' }, { assembly: 'B' }],
    tracks: ['ab'],
    ...spec,
  })) as LinearSyntenyViewModel
  cleanups.push(() => {
    for (const open of [...session.views]) {
      session.removeView(open)
    }
  })
  view.setWidth(800)
  await when(() => view.levels[0]?.linearSyntenyDisplays.length === 1)
  await syntenyFetchesLanded(view)
  return {
    session,
    view,
    upper: view.views[0]!,
    lower: view.views[1]!,
    display: view.levels[0]!.linearSyntenyDisplays[0]!,
  }
}

// At 800px each contig is 2px wide, under the width a row draws a block at
test('two draft assemblies whose every contig is too thin for a row to draw still draw their alignments', async () => {
  const names = Array.from({ length: 400 }, (_, i) => i)
  const contigs = (prefix: string) =>
    Object.fromEntries(names.map(i => [`${prefix}${i}`, 1000]))
  const { upper, display } = await openPaf({
    a: contigs('a'),
    b: contigs('b'),
    rows: names.map(i =>
      row(`a${i}`, 1000, 0, 1000, '+', `b${i}`, 1000, 0, 1000, 1000, 1000, 60),
    ),
  })
  expect(upper.visibleBlocks).toHaveLength(0)
  expect(display.numFeats).toBe(400)
}, 30000)

// 6,000 contigs at 2 px each, so a pan brings one in every other pixel
test('a pan over contigs thinner than its buffer refetches once per buffer', async () => {
  const names = Array.from({ length: 6000 }, (_, i) => i)
  const contigs = (prefix: string) =>
    Object.fromEntries(names.map(i => [`${prefix}${i}`, 1000]))
  const { view, upper, display } = await openPaf({
    a: contigs('a'),
    b: contigs('b'),
    rows: names
      .filter(i => i % 100 === 0)
      .map(i =>
        row(
          ...[
            `a${i}`,
            1000,
            0,
            1000,
            '+',
            `b${i}`,
            1000,
            0,
            1000,
            1e3,
            1e3,
            60,
          ],
        ),
      ),
  })
  upper.setNewView(500, 100)
  await syntenyFetchesLanded(view)
  expect(display.featureData!.refNameDict).toContain('a100')
  expect(display.featureData!.refNameDict).not.toContain('a4000')

  const keys = new Set([display.fetchRegionsKey])
  for (let px = 0; px < 300; px += 10) {
    upper.horizontalScroll(10)
    upper.settleCoarseBlocks()
    keys.add(display.fetchRegionsKey)
  }
  expect(keys.size).toBe(1)
  expect(display.dataCurrent).toBe(true)

  upper.horizontalScroll(6000)
  upper.settleCoarseBlocks()
  expect(display.dataCurrent).toBe(false)
  await syntenyFetchesLanded(view)
  expect(display.featureData!.refNameDict).toContain('a4000')
}, 30000)

const shownLoci = (view: LinearGenomeViewModel) =>
  view.dynamicBlocks.contentBlocks.map(
    b => `${b.refName}:${Math.round(b.start)}-${Math.round(b.end)}`,
  )

test('a launch that names a locus and re-orders keeps the locus on a row it flips', async () => {
  const { view, lower } = await openPaf({
    a: { a1: 100000 },
    b: { b1: 100000 },
    rows: [
      row('a1', 100000, 0, 100000, '-', 'b1', 100000, 0, 100000, 1e5, 1e5, 60),
    ],
    views: [
      { assembly: 'A', loc: 'a1:10,001-12,000' },
      { assembly: 'B', loc: 'b1:88,001-90,000' },
    ],
    autoDiagonalize: true,
  })
  await when(() => !view.pendingAutoDiagonalize)
  expect(lower.displayedRegions.map(r => r.reversed)).toEqual([true])
  expect(shownLoci(lower)).toEqual(['b1:88000-90000'])
}, 30000)

test('Re-order chromosomes on zoomed-in rows leaves each row on its locus', async () => {
  const { view, upper, lower } = await openPaf({
    a: { a1: 100000, a2: 100000 },
    b: { b1: 100000, b2: 100000 },
    rows: [
      row('a1', 100000, 0, 100000, '+', 'b2', 100000, 0, 100000, 1e5, 1e5, 60),
      row('a2', 100000, 0, 100000, '+', 'b1', 100000, 0, 100000, 1e5, 1e5, 60),
    ],
  })
  upper.navTo({ refName: 'a2', start: 50000, end: 52000 })
  lower.navTo({ refName: 'b1', start: 50000, end: 52000 })
  await runDiagonalize(view)
  expect(lower.displayedRegions.map(r => r.refName)).toEqual(['b2', 'b1'])
  expect(shownLoci(upper)).toEqual(['a2:50000-52000'])
  expect(shownLoci(lower)).toEqual(['b1:50000-52000'])
}, 30000)

// 40 kb of B that A lacks sits 10 kb in. Straight across the whole block
// a1:20000-21000 is b1:33333-35000, and through the CIGAR it is b1:60000-61000
test("a clicked ribbon's links open the mate where its CIGAR puts it", async () => {
  const { session, view, upper, display } = await openPaf({
    a: { a1: 60000 },
    b: { b1: 100000 },
    rows: [
      row(
        ...['a1', 60000, 0, 60000, '+', 'b1', 100000, 0, 100000, 6e4, 1e5, 60],
        'cg:Z:10000M40000D50000M',
      ),
    ],
  })
  upper.navTo({ refName: 'a1', start: 20000, end: 21000 })
  await syntenyFetchesLanded(view)
  const feat = display.getFeature(0)!
  const widget = openFeatureWidget(display, syntenyWidgetFeature(feat), {
    widget: display.featureWidgetType,
    extra: { lodTier: feat.lodTier },
  }) as unknown as SyntenyFeatureDetailModel
  render(
    <LinkToSyntenyView model={widget} feat={widget.unformattedFeatureData!} />,
  )

  fireEvent.click(screen.getByText('Linear synteny view with B'))
  await when(() => session.DialogProps !== undefined)
  const { feature } = session.DialogProps as { feature: Feature }
  // written from B's side in the file, and read here from A's
  expect(feature.get('CIGAR')).toBe('10000M40000I50000M')

  fireEvent.click(screen.getByText('Open B at the matching region'))
  await when(() => session.views.length === 2)
  const mate = session.views[1] as unknown as LinearGenomeViewModel
  mate.setWidth(800)
  await when(() => shownLoci(mate).length > 0)
  // the matching kilobase and the launch's 1 kb either side, to the pixel
  const [shown] = mate.dynamicBlocks.contentBlocks
  expect(Math.abs(shown!.start - 59000)).toBeLessThan(2 * mate.bpPerPx)
  expect(Math.abs(shown!.end - 62000)).toBeLessThan(2 * mate.bpPerPx)
}, 30000)

test('with the off-screen marks off, the follow still leads from the lower row', async () => {
  const { view, upper, lower, display } = await openPaf({
    a: { a1: 1000000 },
    b: { b1: 1000000 },
    rows: Array.from({ length: 100 }, (_, i) => i * 10000).map(at =>
      row(
        ...['a1', 1000000, at, at + 9000, '+'],
        ...['b1', 1000000, at, at + 9000, 9000, 9000, 60],
      ),
    ),
  })
  view.setOffscreenDrawn(false)
  upper.navTo({ refName: 'a1', start: 1000, end: 5000 })
  view.setNavigation({ follow: true, anchor: 0 })
  const signature = display.viewSignature
  view.setFollowAnchorIndex(1)
  expect(display.viewSignature).toBe(signature)
  lower.navTo({ refName: 'b1', start: 501000, end: 505000 })
  await when(() => shownLoci(upper)[0] === 'a1:501000-505000', {
    timeout: 20000,
  })
  expect(view.followReport.unaligned).toBe(false)
}, 30000)

test.each(['Hide this feature', 'a filter'])(
  'Follow lines a row up on a ribbon that %s left drawn',
  async how => {
    const { view, upper, lower, display } = await openPaf({
      a: { a1: 100000 },
      b: { b1: 100000, b2: 100000 },
      rows: [
        // the wider of the two, at 50% identity
        row('a1', 100000, 0, 90000, '+', 'b1', 100000, 0, 90000, 45e3, 9e4, 60),
        row('a1', 100000, 0, 80000, '+', 'b2', 100000, 0, 80000, 8e4, 8e4, 60),
      ],
    })
    if (how === 'a filter') {
      view.setFilter([{ field: 'identity', gte: 0.9 }])
    } else {
      const wide = [...display.featureData!.ends].indexOf(90000)
      display.hideFeature(getFeatureAtIndex(display.featureData!, wide))
    }
    view.setNavigation({ follow: true, anchor: 0 })
    upper.navTo({ refName: 'a1', start: 20000, end: 22000 })
    await when(() => shownLoci(lower).join(',') === 'b2:20000-22000', {
      timeout: 20000,
    })
  },
  30000,
)

// The lower row's two thin scaffolds and one chromosome, seen a pan short of
// the chromosome: it is queried before it is on screen, and they are not
test('the lower row is queried for the contigs it draws, those a pan brings on included', async () => {
  const { lower, display } = await openPaf({
    a: { a1: 2000000 },
    b: { b1: 2000000, s1: 1000, s2: 1000, b2: 2000000 },
    rows: [
      row('a1', 2000000, 0, 1000, '+', 'b1', 2000000, 0, 1000, 1000, 1000, 60),
    ],
  })
  const names = (regions: { refName: string }[]) => regions.map(r => r.refName)
  lower.setNewView(1000, 1100)
  expect(names(lower.visibleBlocks)).toEqual(['b1'])
  expect(names(display.targetWindowRegions)).toEqual(['b1', 's1', 's2', 'b2'])
  expect(names(display.lowerRowFetchRegions)).toEqual(['b1', 'b2'])
}, 30000)
