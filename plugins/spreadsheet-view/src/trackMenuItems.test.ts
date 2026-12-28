import { buildExtraTrackMenuItems } from '@jbrowse/core/ui/buildExtraTrackMenuItems'
import { getEnv } from '@jbrowse/core/util'
import { setFileInCache } from '@jbrowse/core/util/tracks'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { SpreadsheetViewModel } from './SpreadsheetView/index.ts'
import type { MenuItem } from '@jbrowse/core/ui'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

const LABEL = 'Open in spreadsheet view'

const handle = {
  locationType: 'FileHandleLocation',
  name: 'calls.vcf',
  handleId: 'calls',
}

const calls = {
  type: 'VariantTrack',
  trackId: 'calls',
  name: 'calls',
  assemblyNames: ['other', 'volvox'],
  adapter: { type: 'VcfAdapter', vcfLocation: handle },
}

function setup() {
  const session = createTestSession()
  session.addAssemblyConf({
    name: 'volvox',
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: 'volvox_refseq',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: [
          {
            refName: 'ctgA',
            uniqueId: 'ctgA',
            start: 0,
            end: 1000,
            seq: 'a'.repeat(1000),
          },
        ],
      },
    },
  })
  session.addSessionTrackConf(calls)
  setFileInCache(
    'calls',
    new File(
      [
        '##fileformat=VCFv4.2\n#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\nctgA\t100\tone\tA\tT\t.\tPASS\t.\n',
      ],
      'calls.vcf',
    ),
  )
  const { pluginManager } = getEnv(session)
  const item = (trackId: string, view?: unknown) =>
    buildExtraTrackMenuItems(pluginManager, {
      session,
      config: session.getTrackById(trackId)!,
      view: view as LinearGenomeViewModel | undefined,
    }).find(i => 'label' in i && i.label === LABEL) as
      | (MenuItem & { onClick: () => void })
      | undefined
  const sheet = () =>
    session.views.find(v => v.type === 'SpreadsheetView') as
      | SpreadsheetViewModel
      | undefined
  return { session, item, sheet }
}

test('opens a local file with the reads and the assembly of the view it is in', async () => {
  const { item, sheet } = setup()
  const track = (type: string, trackId: string) => ({
    displays: [{ type }],
    configuration: { trackId },
  })
  item('calls', {
    assemblyNames: ['volvox'],
    tracks: [
      track('LinearAlignmentsDisplay', 'tumor'),
      track('LinearWiggleDisplay', 'coverage'),
      track('LinearVariantDisplay', 'calls'),
      track('LinearAlignmentsDisplay', 'normal'),
    ],
    showTrack() {},
    hideTrack() {},
  })!.onClick()
  await when(() => !!sheet()?.spreadsheet?.rows)

  const view = sheet()!
  expect(view.spreadsheet!.rows!.map(r => r.cellData.ID)).toEqual(['one'])
  expect(view.spreadsheet!.assemblyName).toBe('volvox')
  expect(view.importWizard.cachedFileLocation).toEqual(handle)
  // the callset itself first, and no second track of its file
  expect(view.drilldownTrackIds).toEqual(['calls', 'tumor', 'normal'])
})

test('is offered with no view, for the tracks a sheet can show alone', () => {
  const { session, item } = setup()
  const bed = (trackId: string, type: string, extra = {}) => {
    session.addSessionTrackConf({
      type,
      trackId,
      name: trackId,
      assemblyNames: ['volvox'],
      adapter: { type: 'BedAdapter', uri: `${trackId}.bed`, ...extra },
    })
  }
  bed('genes', 'FeatureTrack')
  bed('signal', 'QuantitativeTrack')
  bed('dump', 'FeatureTrack', {
    refNameColumn: 1,
    startColumn: 2,
    endColumn: 3,
  })
  expect(item('calls')).toBeDefined()
  expect(item('genes')).toBeDefined()
  expect(item('signal')).toBeUndefined()
  expect(item('dump')).toBeUndefined()
  expect(item('volvox_refseq')).toBeUndefined()
})

test('a launch names a track, and says when the session has none by that id', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {})
  const { session, sheet } = setup()
  await session.launchView('SpreadsheetView', {
    track: 'calls',
    assembly: 'volvox',
  })
  await when(() => !!sheet()?.spreadsheet?.rows)
  expect(sheet()!.importWizard.fileType).toBe('VCF')

  const missing = (await session.launchView('SpreadsheetView', {
    track: 'gone',
  })) as SpreadsheetViewModel
  await when(() => !!missing.importWizard.error)
  expect(`${missing.importWizard.error}`).toContain('"gone"')
})
