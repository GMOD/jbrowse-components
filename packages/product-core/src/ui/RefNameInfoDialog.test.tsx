import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { ThemeProvider } from '@mui/material'
import { render, waitForElementToBeRemoved } from '@testing-library/react'

import RefNameInfoDialog from './RefNameInfoDialog.tsx'
import {
  ReferenceSequenceTrackConf,
  aboutTestPluginManager,
  makeTrackConf,
} from './testUtils.ts'

import type { TrackConfigModel } from '@jbrowse/core/pluggableElementTypes/models'
import type { AbstractSessionModel } from '@jbrowse/core/util'

interface CallArgs {
  assemblyName: string
}
type Call = (a: unknown, b: unknown, args: CallArgs) => Promise<unknown>

// volvox.fa
const assemblyManager = {
  has: (name: string) => name === 'volvox' || name === 'vvx',
  get: () => ({
    name: 'volvox',
    hasName: (name: string) => name === 'volvox' || name === 'vvx',
    regions: [
      { refName: 'ctgA', start: 0, end: 50_001 },
      { refName: 'ctgB', start: 0, end: 6079 },
    ],
    getCanonicalRefName2: (name: string) => name,
  }),
}

function makeSession(call: Call) {
  return {
    rpcManager: { call },
    assemblyManager,
  } as unknown as AbstractSessionModel
}

function contigs(...refNames: string[]) {
  return { refNames, lengths: [] }
}

function renderConfig(config: TrackConfigModel, call: Call) {
  return render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <RefNameInfoDialog
        config={config}
        session={makeSession(call)}
        onClose={() => {}}
      />
    </ThemeProvider>,
  )
}

function renderDialog(assemblyNames: string[], call: Call) {
  return renderConfig(makeTrackConf({ trackId: 'track1', assemblyNames }), call)
}

test('renders ref names grouped by assembly', async () => {
  const { findByText, queryByText } = renderDialog(['volvox'], async () =>
    contigs('ctgA', 'ctgB'),
  )
  await waitForElementToBeRemoved(() => queryByText('Loading refNames'))
  expect(await findByText(/--- volvox ---/)).toBeTruthy()
  expect(await findByText(/ctgA/)).toBeTruthy()
})

test('dedups repeated assembly names into a single fetch', async () => {
  const call = jest.fn<Promise<unknown>, [unknown, unknown, CallArgs]>(
    async () => contigs('ctgA'),
  )
  const { findByText } = renderDialog(['volvox', 'volvox'], call)
  await findByText(/ctgA/)
  expect(call.mock.calls.length).toBe(1)
})

// an adapter answers only for the name its own config uses
test("asks the file under its adapter's name and heads the list with the track's", async () => {
  const call = jest.fn<Promise<unknown>, [unknown, unknown, CallArgs]>(
    async () => contigs('ctgA'),
  )
  const { findByText } = renderConfig(
    makeTrackConf({
      trackId: 'track1',
      assemblyNames: ['volvox'],
      adapter: { type: 'TestAdapter', assemblyNames: ['vvx'] },
    }),
    call,
  )
  expect(await findByText(/--- volvox ---/)).toBeTruthy()
  expect(call.mock.calls[0]![2].assemblyName).toBe('vvx')
})

test('truncates long ref name lists with a copy hint', async () => {
  const names = Array.from({ length: 10_001 }, (_, i) => `ctg${i}`)
  const { findByText } = renderDialog(['big'], async () => contigs(...names))
  expect(await findByText(/Too many refNames to show/)).toBeTruthy()
})

test('shows an error banner when the rpc rejects', async () => {
  const { findByText } = renderDialog(['volvox'], () =>
    Promise.reject(new Error('refnames boom')),
  )
  expect(await findByText(/refnames boom/)).toBeTruthy()
})

test("lists the stated lengths, and the assembly's where they differ", async () => {
  const { findByText } = renderDialog(['volvox'], async () => ({
    refNames: ['ctgA', 'ctgB', 'ctgC', 'notInVolvox'],
    lengths: [1_078_177, 6079, undefined, 10],
  }))
  const text = (await findByText(/--- volvox ---/)).textContent
  expect(text.split('\n')).toEqual([
    '--- volvox ---',
    'ctgA\t1078177\tassembly: 50001',
    'ctgB\t6079',
    'ctgC',
    'notInVolvox\t10',
  ])
})

// regression: a ReferenceSequenceTrack config declares no `assemblyNames` slot,
// so reading one gave undefined, which useFetch reads as "key incomplete, don't
// fetch" — the dialog said "Loading refNames" forever, on every assembly's
// sequence track. The name comes from the assembly config holding it.
const AssemblyConf = ConfigurationSchema(
  'Assembly',
  { sequence: ReferenceSequenceTrackConf },
  { explicitIdentifier: 'name' },
)

test('resolves a reference sequence track to its assembly', async () => {
  const assembly = AssemblyConf.create(
    {
      name: 'volvox',
      sequence: { type: 'ReferenceSequenceTrack', trackId: 'volvox_refseq' },
    },
    { pluginManager: aboutTestPluginManager },
  )
  const call = jest.fn<Promise<unknown>, [unknown, unknown, CallArgs]>(
    async () => contigs('ctgA'),
  )
  const { findByText } = renderConfig(assembly.sequence, call)
  expect(await findByText(/--- volvox ---/)).toBeTruthy()
  expect(await findByText(/ctgA/)).toBeTruthy()
  expect(call.mock.calls[0]![2].assemblyName).toBe('volvox')
})

// an unanswerable question lands in the banner rather than spinning forever
test('says so when a config names no assembly and hangs off none', async () => {
  const { findByText } = renderConfig(
    ReferenceSequenceTrackConf.create(
      { type: 'ReferenceSequenceTrack', trackId: 'track1' },
      { pluginManager: aboutTestPluginManager },
    ),
    async () => contigs(),
  )
  expect(await findByText(/unknown assembly names/)).toBeTruthy()
})
