import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { LinearSyntenyViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// the report calls chr1 and chr2 assembled molecules, and the other two not
const report =
  require.resolve('../../../config/src/NcbiSequenceReportAliasAdapter/test_data/sequence_report.tsv')
const CHROMOSOMES = ['chr1', 'chr2']
const SCAFFOLDS = ['chr1_KI270706v1_random', 'chrUn_GL000195v1']

async function launch() {
  const session = createTestSession()
  session.addAssemblyConf({
    ...sequenceAssembly('reported', {
      chr1: 1_000_000,
      chr1_KI270706v1_random: 600_000,
      chr2: 900_000,
      chrUn_GL000195v1: 500_000,
    }),
    refNameAliases: {
      adapter: {
        type: 'NcbiSequenceReportAliasAdapter',
        location: { localPath: report, locationType: 'LocalPathLocation' },
      },
    },
  })
  session.addAssemblyConf(
    sequenceAssembly('silent', { ctgA: 900_000, ctgB: 600_000 }),
  )
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'reported' }, { assembly: 'silent' }],
  })) as LinearSyntenyViewModel
  view.setWidth(800)
  await when(() => view.pendingLaunch === undefined)
  return view
}

const names = (view: LinearSyntenyViewModel, row: number) =>
  view.views[row]!.displayedRegions.map(r => r.refName)

test('adds and removes the scaffolds of the row whose assembly names them', async () => {
  const view = await launch()
  expect(names(view, 0)).toEqual(CHROMOSOMES)
  expect(view.unplacedScaffolds).toEqual({
    count: 2,
    bp: 1_100_000,
    shown: false,
    canToggle: true,
  })

  view.setUnplacedScaffoldsShown(true)
  expect(names(view, 0)).toEqual([...CHROMOSOMES, ...SCAFFOLDS])
  expect(names(view, 1)).toEqual(['ctgA', 'ctgB'])
  expect(view.unplacedScaffolds?.shown).toBe(true)

  view.setUnplacedScaffoldsShown(false)
  expect(names(view, 0)).toEqual(CHROMOSOMES)
})

test('rows on one shared scale stay on one', async () => {
  const view = await launch()
  const [reported, silent] = view.views
  view.showAllRegionsAcrossRows(true)
  const before = reported!.bpPerPx

  view.setUnplacedScaffoldsShown(true)
  expect(reported!.bpPerPx).toBeGreaterThan(before)
  expect(silent!.bpPerPx).toBeCloseTo(reported!.bpPerPx)

  view.setUnplacedScaffoldsShown(false)
  expect(reported!.bpPerPx).toBeCloseTo(before)
  expect(silent!.bpPerPx).toBeCloseTo(before)
})

test('a row zoomed in to a locus stays there', async () => {
  const view = await launch()
  const [reported] = view.views
  reported!.navTo({ refName: 'chr2', start: 400_000, end: 420_000 })
  const { bpPerPx, coarseVisibleLocStrings } = reported!

  view.setUnplacedScaffoldsShown(true)
  expect(names(view, 0)).toHaveLength(4)
  expect(reported!.bpPerPx).toBeCloseTo(bpPerPx)
  expect(reported!.centerLineInfo?.refName).toBe('chr2')
  expect(reported!.centerLineInfo?.coord0).toBeCloseTo(410_000, -2)
  expect(reported!.coarseVisibleLocStrings).toBe(coarseVisibleLocStrings)
})
