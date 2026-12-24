import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { createTestSession } from '@jbrowse/web/testUtils'

import type { SvInspectorViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

let warn: jest.SpyInstance

beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
  warn.mockRestore()
})

const warnings = () => warn.mock.calls.map(c => `${c[0]}`)

async function open(snap: Record<string, unknown>) {
  return (await createTestSession().launchView(
    'SvInspectorView',
    snap,
  )) as SvInspectorViewModel
}

// no uri, so nothing loads
test('a launch key written on the view object reaches the child sheet', async () => {
  const view = await open({ assembly: 'volvox', fileType: 'BEDPE' })
  const { importWizard } = view.spreadsheetView
  expect(importWizard.selectedAssemblyName).toBe('volvox')
  expect(importWizard.fileType).toBe('BEDPE')
  expect(view.launch).toBeUndefined()
  expect(warnings()).toEqual([])
})

test('drilldownTracks lands on the sheet and persists', async () => {
  const view = await open({
    assembly: 'volvox',
    drilldownTracks: ['tumor', 'normal'],
  })
  expect(view.spreadsheetView.drilldownTrackIds).toEqual(['tumor', 'normal'])
  expect(warnings()).toEqual([])
  const snap = getSnapshot(view) as {
    spreadsheetView: { drilldownTracks?: string[] }
  }
  expect(snap.spreadsheetView.drilldownTracks).toEqual(['tumor', 'normal'])
})

test('the callset track opens ahead of the drilldownTracks', async () => {
  const session = createTestSession()
  const uri = 'https://example.com/calls.vcf'
  session.addSessionTrackConf({
    type: 'VariantTrack',
    trackId: 'calls',
    name: 'calls',
    assemblyNames: ['volvox'],
    adapter: { type: 'VcfAdapter', vcfLocation: { uri } },
  })
  const view = (await session.launchView('SvInspectorView', {
    drilldownTracks: ['tumor'],
  })) as SvInspectorViewModel
  view.spreadsheetView.importWizard.setFileSource({
    uri,
    locationType: 'UriLocation',
  })
  expect(view.spreadsheetView.drilldownTrackIds).toEqual(['calls', 'tumor'])
})

test('a declared property lands natively, named nowhere in the launch path', async () => {
  const view = await open({
    assembly: 'volvox',
    height: 900,
    spreadsheetWidthFraction: 0.4,
    onlyDisplayRelevantRegionsInCircularView: true,
  })
  expect(view.height).toBe(900)
  expect(view.spreadsheetWidthFraction).toBe(0.4)
  expect(view.onlyDisplayRelevantRegionsInCircularView).toBe(true)
})

test('a persisted child view stays on its property', async () => {
  const view = await open({
    circularView: { type: 'CircularView', bpPerPx: 42, autoFit: false },
  })
  expect(view.circularView.bpPerPx).toBe(42)
  expect(view.circularView.autoFit).toBe(false)
  expect(warnings()).toEqual([])
})

describe('the v4 nested form', () => {
  const DEPRECATED =
    'SvInspectorView nests its settings under "init", which is deprecated: write every setting directly on the view object.'

  test('a nested spec launches, and says the spelling is deprecated', async () => {
    const view = await open({ init: { assembly: 'volvox', fileType: 'BEDPE' } })
    expect(view.spreadsheetView.importWizard.selectedAssemblyName).toBe(
      'volvox',
    )
    expect(warnings()).toContain(DEPRECATED)
  })

  test('a declared property nested inside it lands', async () => {
    const view = await open({ init: { assembly: 'volvox', height: 900 } })
    expect(view.height).toBe(900)
    expect(warnings()).toEqual([DEPRECATED])
  })
})

test('a key naming neither a launch key nor a property is named on attach', async () => {
  await open({ assembly: 'volvox', fileTypes: 'BEDPE' })
  expect(warnings()).toContain(
    'SvInspectorView ignored unknown key(s): fileTypes',
  )
})

test('an unknown key is reported once', async () => {
  await open({ fileTypes: 'BEDPE' })
  expect(warnings()).toHaveLength(1)
})

test('a typo alone leaves nothing pending', async () => {
  const view = await open({ fileTypes: 'BEDPE' })
  expect(view.launch).toEqual({ unknown: { fileTypes: 'BEDPE' } })
  expect(view.pendingLaunch).toBeUndefined()
  expect(view.spreadsheetView.importWizard.selectedAssemblyName).toBeUndefined()
})

test('the launch state is never persisted', async () => {
  const snap = getSnapshot(await open({ assembly: 'volvox' })) as {
    launch?: unknown
  }
  expect(snap.launch).toBeUndefined()
})

describe('the panes the inspector sizes itself', () => {
  const parts = ({ spreadsheetView, circularView }: SvInspectorViewModel) => [
    spreadsheetView.showResizeHandle,
    circularView.showResizeHandle,
    circularView.showTrackSelectorButton,
    circularView.offersImportForm,
  ]

  test('come up with no handle and no import form', async () => {
    expect(parts(await open({}))).toEqual([false, false, true, false])
  })

  // the pane keys every v4.3.0 inspector session saved
  test('restore from a v4.3.0 session', async () => {
    const view = await open({
      spreadsheetView: {
        type: 'SpreadsheetView',
        hideVerticalResizeHandle: true,
      },
      circularView: {
        type: 'CircularView',
        hideVerticalResizeHandle: true,
        hideTrackSelectorButton: true,
        disableImportForm: true,
      },
    })
    expect(parts(view)).toEqual([false, false, false, false])
    expect(warnings()).toEqual([])
    const snap = JSON.stringify(getSnapshot(view))
    expect(snap).not.toMatch(/hideVertical|hideTrackSelector|disableImport/)
    expect(parts(await open(JSON.parse(snap)))).toEqual(parts(view))
  })

  test('a new spelling in a pane wins over the old one beside it', async () => {
    const view = await open({
      circularView: {
        type: 'CircularView',
        disableImportForm: true,
        importForm: { show: true },
      },
    })
    expect(view.circularView.offersImportForm).toBe(true)
  })
})
