import { waitFor } from '@testing-library/react'

import { adapterConfigCacheKey } from '../data_adapters/dataAdapterCache.ts'
import { ABANDONED_SETUP_GRACE_MS } from '../util/cachedSetup.ts'
import { Assembly } from './assembly.ts'
import { loadRefNameMap } from './loadRefNameMap.ts'

import type { RefNameMapAssembly } from './loadRefNameMap.ts'

const adapterConfig = { type: 'BamAdapter', bamLocation: { uri: 'x.bam' } }

function setup({
  fileRefNames,
  assemblyRefNames,
  aliases = {},
  fileLength,
}: {
  fileRefNames: string[]
  assemblyRefNames: string[]
  aliases?: Record<string, string>
  fileLength?: number
}) {
  const setRefNameMismatch = jest.fn()
  const setContigLengthMismatch = jest.fn()
  const assembly = {
    name: 'hg38',
    load: async () => {},
    error: undefined,
    configuration: undefined,
    regions: assemblyRefNames.map(refName => ({
      refName,
      start: 0,
      end: 1000,
    })),
    refNames: assemblyRefNames,
    refNameAliases: Object.fromEntries(
      assemblyRefNames.map(n => [n, n] as const),
    ),
    rpcManager: {
      call: jest.fn(async () => ({
        refNames: fileRefNames,
        lengths: fileRefNames.map(() => fileLength),
      })),
    },
    getCanonicalRefName: (name: string) =>
      assemblyRefNames.includes(name) ? name : aliases[name],
    hasName: (name: string) => name === 'hg38' || name === 'GRCh38',
    setRefNameMismatch,
    setContigLengthMismatch,
  } as unknown as RefNameMapAssembly
  return { assembly, setRefNameMismatch, setContigLengthMismatch }
}

// a source that declares its lanes reads an index per lane named, so the lanes
// a fetch is for travel with the refNames call rather than being dropped here
test('forwards the lanes the fetch names', async () => {
  const { assembly } = setup({ fileRefNames: CHR, assemblyRefNames: CHR })
  await loadRefNameMap(assembly, adapterConfig, {
    sessionId: 'sesh',
    haplotypes: ['panTro6', 'mm39'],
  })
  expect(assembly.rpcManager.call).toHaveBeenCalledWith(
    'sesh',
    'CoreGetContigs',
    expect.objectContaining({ haplotypes: ['panTro6', 'mm39'] }),
  )
})

const CHR = ['chr1', 'chr2', 'chr3']

// The worker compares the assembly name against the config's text, with no
// assembly manager to resolve an alias, so the alias is picked before the call.
test('asks a comparative adapter under the spelling its config names the assembly by', async () => {
  const { assembly } = setup({ fileRefNames: CHR, assemblyRefNames: CHR })
  await loadRefNameMap(
    assembly,
    { type: 'PAFAdapter', assemblyNames: ['mm39', 'GRCh38'] },
    { sessionId: 'sesh' },
  )
  expect(assembly.rpcManager.call).toHaveBeenCalledWith(
    'sesh',
    'CoreGetContigs',
    expect.objectContaining({ assemblyName: 'GRCh38' }),
  )
})

// GRCh38 is an alias of hg38 here, and a config can list it for another
// assembly of that name; the assembly's own name is the one that cannot be
// anyone else's.
test('asks under the assembly name where the config lists it beside one of its aliases', async () => {
  const { assembly } = setup({ fileRefNames: CHR, assemblyRefNames: CHR })
  await loadRefNameMap(
    assembly,
    { type: 'PAFAdapter', assemblyNames: ['GRCh38', 'hg38'] },
    { sessionId: 'sesh' },
  )
  expect(assembly.rpcManager.call).toHaveBeenCalledWith(
    'sesh',
    'CoreGetContigs',
    expect.objectContaining({ assemblyName: 'hg38' }),
  )
})

test('asks an adapter naming no assembly under the assembly name', async () => {
  const { assembly } = setup({ fileRefNames: CHR, assemblyRefNames: CHR })
  await loadRefNameMap(assembly, adapterConfig, { sessionId: 'sesh' })
  expect(assembly.rpcManager.call).toHaveBeenCalledWith(
    'sesh',
    'CoreGetContigs',
    expect.objectContaining({ assemblyName: 'hg38' }),
  )
})

test('records the mismatch when nothing canonicalizes, and still returns the map', async () => {
  const { assembly, setRefNameMismatch } = setup({
    fileRefNames: ['1', '2', '3'],
    assemblyRefNames: CHR,
  })

  // the diagnostic is not a gate: the map comes back whole, so the track loads,
  // fetches and draws whatever it can. It is the identity map that makes this a
  // problem worth reporting — no region will ever hit one of these keys
  const { refNameMap } = await loadRefNameMap(assembly, adapterConfig, {
    sessionId: 'sesh',
  })
  expect(refNameMap).toEqual({ 1: '1', 2: '2', 3: '3' })

  expect(setRefNameMismatch).toHaveBeenCalledTimes(1)
  const [key, mismatch] = setRefNameMismatch.mock.calls[0]!
  // Keyed the way the map load itself is keyed, which is also what a track
  // computes as its `rpcSessionId` — that identity is the whole lookup, since
  // nothing here can reach a track. Compared against a structural CLONE rather
  // than the same object, because the track and the RPC each read their own
  // `getConf(track, 'adapter')` snapshot: it is value-stability, not object
  // identity, that makes the track find its own record.
  expect(key).toBe(adapterConfigCacheKey(structuredClone(adapterConfig)))
  expect(mismatch).toMatchObject({
    assemblyName: 'hg38',
    adapter: { names: ['1', '2', '3'], total: 3 },
  })
})

// Partial overlap is what most real tracks look like. Reporting on it would fire
// on a sample-specific VCF, a chr1-only test file, or any track that stops at
// the primary assembly.
test('does not record on partial overlap', async () => {
  const { assembly, setRefNameMismatch } = setup({
    fileRefNames: ['chr1', 'chrUn_scaffold_9'],
    assemblyRefNames: CHR,
  })
  const { refNameMap } = await loadRefNameMap(assembly, adapterConfig, {
    sessionId: 'sesh',
  })
  expect(refNameMap).toEqual({
    chr1: 'chr1',
    chrUn_scaffold_9: 'chrUn_scaffold_9',
  })
  expect(setRefNameMismatch).not.toHaveBeenCalled()
})

test('does not record when refNameAliases already resolve the file names', async () => {
  const { assembly, setRefNameMismatch } = setup({
    fileRefNames: ['1', '2', '3'],
    assemblyRefNames: CHR,
    aliases: { 1: 'chr1', 2: 'chr2', 3: 'chr3' },
  })
  const { refNameMap } = await loadRefNameMap(assembly, adapterConfig, {
    sessionId: 'sesh',
  })
  expect(refNameMap).toEqual({ chr1: '1', chr2: '2', chr3: '3' })
  expect(setRefNameMismatch).not.toHaveBeenCalled()
})

// A stack of files from different sources, which the map can hold one name of
test('lists every name of a contig its files disagree on, and no other', async () => {
  const { assembly } = setup({
    fileRefNames: ['1', '2', 'chr1', 'NC_000001.11'],
    assemblyRefNames: CHR,
    aliases: { 1: 'chr1', 2: 'chr2', 'NC_000001.11': 'chr1' },
  })
  const { refNameMap, splitRefNames } = await loadRefNameMap(
    assembly,
    adapterConfig,
    { sessionId: 'sesh' },
  )
  expect(refNameMap).toEqual({ chr1: 'NC_000001.11', chr2: '2' })
  expect([...splitRefNames]).toEqual([['chr1', ['NC_000001.11', '1', 'chr1']]])
})

// An adapter that is not a refName source answers [] rather than failing, so an
// empty file-side list says nothing about the configuration
test('does not record when the adapter reports no refNames', async () => {
  const { assembly, setRefNameMismatch } = setup({
    fileRefNames: [],
    assemblyRefNames: CHR,
  })
  expect(
    await loadRefNameMap(assembly, adapterConfig, { sessionId: 'sesh' }),
  ).toEqual({ refNameMap: {}, splitRefNames: new Map() })
  expect(setRefNameMismatch).not.toHaveBeenCalled()
})

test('records a length mismatch, keyed like the name one', async () => {
  const { assembly, setContigLengthMismatch } = setup({
    fileRefNames: CHR,
    assemblyRefNames: CHR,
    fileLength: 1500,
  })
  await loadRefNameMap(assembly, adapterConfig, { sessionId: 'sesh' })
  expect(setContigLengthMismatch).toHaveBeenCalledTimes(1)
  const [key, mismatch] = setContigLengthMismatch.mock.calls[0]!
  expect(key).toBe(adapterConfigCacheKey(structuredClone(adapterConfig)))
  expect(mismatch.differences).toHaveLength(2)
})

test('does not record when the lengths agree', async () => {
  const { assembly, setContigLengthMismatch } = setup({
    fileRefNames: CHR,
    assemblyRefNames: CHR,
    fileLength: 1000,
  })
  await loadRefNameMap(assembly, adapterConfig, { sessionId: 'sesh' })
  expect(setContigLengthMismatch).not.toHaveBeenCalled()
})

test('compares lengths under the assembly names the aliases resolve to', async () => {
  const { assembly, setContigLengthMismatch } = setup({
    fileRefNames: ['1', '2', '3'],
    assemblyRefNames: CHR,
    aliases: { 1: 'chr1', 2: 'chr2', 3: 'chr3' },
    fileLength: 1500,
  })
  await loadRefNameMap(assembly, adapterConfig, { sessionId: 'sesh' })
  expect(setContigLengthMismatch.mock.calls[0]![1].differences).toEqual([
    { refName: 'chr1', fileLength: 1500, assemblyLength: 1000 },
    { refName: 'chr2', fileLength: 1500, assemblyLength: 1000 },
  ])
})

// #2221: one load serves every track on a file, so one of them closing must
// not fail the others
test('a shared load outlives a caller that aborts, reports to the ones left, and stops with the last', async () => {
  const loads: {
    signal: AbortSignal
    statusCallback: (status: string) => void
    answer: (contigs: { refNames: string[]; lengths: number[] }) => void
  }[] = []
  const call = (
    _sessionId: string,
    _method: string,
    handles: Pick<(typeof loads)[number], 'signal' | 'statusCallback'>,
  ) =>
    new Promise((resolve, reject) => {
      loads.push({ ...handles, answer: resolve })
      handles.signal.addEventListener('abort', () => {
        reject(new DOMException('aborted', 'AbortError'))
      })
    })
  const assembly = Object.assign(
    new Assembly({} as never, {} as never, { rpcManager: { call } } as never),
    {
      getConf: () => 'hg38',
      loadingP: Promise.resolve(),
      refNameAliases: { chr1: 'chr1' },
      lowerCaseRefNameAliases: {},
      hasName: (name: string) => name === 'hg38',
    },
  )
  const track = (config = adapterConfig) => {
    const controller = new AbortController()
    const heard: unknown[] = []
    return {
      heard,
      close: () => {
        controller.abort()
      },
      names: assembly
        .getRefNamesForAdapter(config, {
          sessionId: 'sesh',
          signal: controller.signal,
          statusCallback: status => heard.push(status),
        })
        .then(
          ({ refNameMap }) => refNameMap,
          (e: unknown) => `${e}`,
        ),
    }
  }
  const pastGrace = () =>
    new Promise(resolve => {
      setTimeout(resolve, ABANDONED_SETUP_GRACE_MS + 50)
    })

  const closed = track()
  const open = track()
  await waitFor(() => {
    expect(loads).toHaveLength(1)
  })
  closed.close()
  await pastGrace()
  loads[0]!.statusCallback('Downloading index')
  loads[0]!.answer({ refNames: ['chr1'], lengths: [] })
  expect(await closed.names).toContain('AbortError')
  expect(await open.names).toEqual({ chr1: 'chr1' })
  expect(open.heard).toContain('Downloading index')
  expect(closed.heard).not.toContain('Downloading index')

  const only = track({ ...adapterConfig, bamLocation: { uri: 'y.bam' } })
  await waitFor(() => {
    expect(loads).toHaveLength(2)
  })
  only.close()
  await pastGrace()
  expect(loads[1]!.signal.aborted).toBe(true)
})
