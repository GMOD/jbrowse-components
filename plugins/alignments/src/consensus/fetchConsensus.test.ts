import { applyConfSettings } from '@jbrowse/core/configuration'

import { createRpcTestEnvironment } from '../LinearAlignmentsDisplay/testUtils.ts'
import { resolveConsensusRequest } from './fetchConsensus.ts'

import type { ConsensusVariant } from '@jbrowse/alignments-core'
import type { Region } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

type Call = [string, string, Record<string, unknown>]

const SNV: ConsensusVariant = {
  pos: 99,
  ref: 'A',
  alt: 'G',
  depth: 12,
  af: 0.9,
  type: 'snv',
}

function setup() {
  const { createDisplay, mockRpcCall } = createRpcTestEnvironment()
  const env = createDisplay()
  env.view.zoomTo(100)
  mockRpcCall.mockClear()
  mockRpcCall.mockImplementation(((_sessionId: string, name: string) =>
    Promise.resolve(
      name === 'GetConsensusSequence'
        ? { consensus: 'ACGT', variants: [SNV] }
        : undefined,
    )) as never)
  const consensusCalls = () =>
    (mockRpcCall.mock.calls as unknown as Call[])
      .filter(c => c[1] === 'GetConsensusSequence')
      .map(c => c[2])
  return { ...env, consensusCalls }
}

const r1 = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 }
const r2 = { assemblyName: 'volvox', refName: 'ctgA', start: 5000, end: 6000 }

test('one call per region, with the dialog defaults', async () => {
  const { display, consensusCalls } = setup()
  await display.fetchConsensus({ regions: [r1, r2] })
  const calls = consensusCalls()
  expect(calls.map(c => c.regions)).toEqual([[r1], [r2]])
  expect(calls[0]).toMatchObject({
    minDepth: 1,
    callFract: 0.75,
    includeInsertions: true,
  })
  expect(calls[0]!.hetFract).toBeUndefined()
})

test('hetFract is sent only when passed', async () => {
  const { display, consensusCalls } = setup()
  await display.fetchConsensus({ regions: [r1], hetFract: 0.4 })
  expect(consensusCalls()[0]!.hetFract).toBe(0.4)
})

test('flags.SECONDARY is set or dropped over the track filter', async () => {
  const { display, consensusCalls } = setup()
  applyConfSettings(display, {
    filter: [
      { field: 'flags.SECONDARY', equal: true },
      { field: 'mapq', gte: 20 },
    ],
  })
  await display.fetchConsensus({ regions: [r1] })
  await display.fetchConsensus({ regions: [r1], excludeSecondary: false })
  const [excluded, included] = consensusCalls().map(
    c => c.filter as FieldPredicate[],
  )
  const secondary = (f: FieldPredicate[]) =>
    f.filter(p => p.field === 'flags.SECONDARY')
  expect(secondary(excluded!)).toEqual([
    { field: 'flags.SECONDARY', equal: false },
  ])
  expect(secondary(included!)).toEqual([])
  expect(included).toContainEqual({ field: 'mapq', gte: 20 })
})

test('regions default to the view visible regions', async () => {
  const { display, view, consensusCalls } = setup()
  expect(view.visibleRegions.length).toBeGreaterThan(0)
  await display.fetchConsensus()
  expect(consensusCalls().map(c => c.regions)).toEqual(
    view.visibleRegions.map((r: Region) => [r]),
  )
})

test("the default leaves out another genome's regions", async () => {
  const { display } = setup()
  const { regions } = await resolveConsensusRequest(
    display,
    {
      initialized: true,
      visibleRegions: [{ ...r1, assemblyName: 'other' }, r2],
      assemblyNames: ['other', 'volvox'],
    },
    {},
  )
  expect(regions).toEqual([r2])
})

test('over 500 kb throws before any RPC', async () => {
  const { display, consensusCalls } = setup()
  await expect(
    display.fetchConsensus({ regions: [{ ...r1, end: 500_001 }] }),
  ).rejects.toThrow(/too large for a consensus/)
  expect(consensusCalls()).toEqual([])
})

test('answers FASTA, VCF and records', async () => {
  const { display } = setup()
  const result = await display.fetchConsensus({ regions: [r1] })
  expect(result.fasta).toBe('>ctgA:1-1000 consensus\nACGT')
  expect(result.vcf).toContain(
    'ctgA\t100\t.\tA\tG\t.\t.\tDP=12;AF=0.900;TYPE=snv\n',
  )
  expect(result.variantCount).toBe(1)
  expect(result.records).toEqual([
    {
      region: r1,
      header: 'ctgA:1-1000 consensus',
      seq: 'ACGT',
      variants: [SNV],
    },
  ])
})

test('a region without assemblyName gets the view assembly, whole bases', async () => {
  const { display, consensusCalls } = setup()
  await display.fetchConsensus({
    regions: [{ refName: 'ctgA', start: 0.4, end: 99.2 }],
  })
  expect(consensusCalls()[0]!.regions).toEqual([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 100 },
  ])
})

test('an alias refName is made canonical', async () => {
  const { display, session, consensusCalls } = setup()
  const asm = session.assemblyManager.get('volvox') as unknown as {
    getCanonicalRefName2: (refName: string) => string
  }
  asm.getCanonicalRefName2 = refName => (refName === 'A' ? 'ctgA' : refName)
  await display.fetchConsensus({
    regions: [{ refName: 'A', start: 0, end: 100 }],
  })
  expect(consensusCalls()[0]!.regions).toEqual([
    { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 100 },
  ])
})

test.each([
  ['an unknown refName', { refName: 'ctgZ', start: 0, end: 100 }, /ctgZ/],
  ['a reversed region', { refName: 'ctgA', start: 100, end: 0 }, /reversed/],
  ['a zero-length region', { refName: 'ctgA', start: 5, end: 5 }, /reversed/],
])('%s throws before any RPC', async (_, region, message) => {
  const { display, consensusCalls } = setup()
  await expect(display.fetchConsensus({ regions: [region] })).rejects.toThrow(
    message,
  )
  expect(consensusCalls()).toEqual([])
})

test('an unknown option key throws', async () => {
  const { display, consensusCalls } = setup()
  await expect(
    display.fetchConsensus({ regions: [r1], mindepth: 3 } as never),
  ).rejects.toThrow(/takes no mindepth/)
  expect(consensusCalls()).toEqual([])
})

test('a view not yet measured asks for regions', async () => {
  const { display, view, consensusCalls } = setup()
  view.setWidth(undefined)
  await expect(display.fetchConsensus()).rejects.toThrow(/pass regions/)
  expect(consensusCalls()).toEqual([])
})
