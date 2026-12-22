import { SimpleFeature } from '@jbrowse/core/util'
import createJexlInstance from '@jbrowse/core/util/jexl'

import { orderedGroups } from '../LinearAlignmentsDisplay/groupedDataMaps.ts'
import { fetchFeaturesFromAdapter } from '../shared/fetchFeaturesFromAdapter.ts'
import { sectionOrder } from '../shared/groupFeatures.ts'
import PileupGetExportReads from './GetExportReads.ts'
import RenderAlignmentData from './RenderAlignmentData.ts'
import { executeGetExportReads } from './executeGetExportReads.ts'
import { groupsOfFetch } from './executeRenderAlignmentData.ts'
import { filterChainFeatures } from './filterChainFeatures.ts'
import { respellRefNamesForAdapter } from './respellRefNames.ts'

import type { RenderAlignmentDataArgs } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { RpcExecuteArgs } from '@jbrowse/core/rpc/RpcRegistry'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

jest.mock('../shared/fetchFeaturesFromAdapter.ts')

// An assembly canonicalized `chr9` over a BAM whose header spells it `9`
const CANONICAL: Record<string, string> = { '9': 'chr9', '1': 'chr1' }

function assemblies(fileNames: Record<string, string>) {
  const assembly = {
    getCanonicalRefName2: (refName: string) => CANONICAL[refName] ?? refName,
    getSeqAdapterRefName: (refName: string) => refName,
    getRefNameMapForAdapter: async () => fileNames,
    getRefNamesForAdapter: async () => ({
      refNameMap: fileNames,
      splitRefNames: new Map(),
    }),
  }
  return {
    requireAssembly: jest.fn(async () => assembly),
    confByName: new Map(),
  }
}

const source = () => assemblies({ chr9: '9', chr1: '1' })

const callArgs = (
  settings: Partial<
    Pick<RenderAlignmentDataArgs, 'filter' | 'facet' | 'colorField'>
  >,
) => ({
  sessionId: 'sess',
  adapterConfig: { type: 'BamAdapter' },
  regions: [{ assemblyName: 'hg38', refName: 'chr1', start: 0, end: 100 }],
  ...settings,
})

// a read on the adapter's `1` whose mate the file names `mate`
function read(name: string, mate: string, SA = '') {
  return new SimpleFeature({
    uniqueId: name,
    refName: '1',
    start: 0,
    end: 100,
    name,
    flags: 0x1,
    next_ref: mate,
    tags: { SA },
  })
}

const READS = [read('onNine', '9'), read('onOne', '1'), read('onX', 'X')]

describe('the filter', () => {
  test.each([
    ['the canonical name', 'chr9'],
    ['the file spelling', '9'],
  ])('%s keeps the mates the file names 9', async (_, written) => {
    const { filter } = await respellRefNamesForAdapter(
      source(),
      callArgs({ filter: [{ field: 'mateRefName', equal: written }] }),
    )
    expect(filterChainFeatures(READS, filter).map(f => f.id())).toEqual([
      'onNine',
    ])
  })

  test('a name the assembly does not have is kept as written', async () => {
    const { filter } = await respellRefNamesForAdapter(
      source(),
      callArgs({
        filter: [{ field: 'mateRefName', oneOf: ['chr9', 'HG002#1#chr3'] }],
      }),
    )
    expect(filter).toEqual([
      { field: 'mateRefName', oneOf: ['chr9', '9', 'HG002#1#chr3'] },
    ])
  })
})

test('settings naming no reference read no assembly', async () => {
  const unread = source()
  const args = callArgs({
    filter: [{ field: 'pairing', equal: 'discordant' }],
    facet: { field: 'tags.HP' },
    colorField: 'tags.RG',
  })
  expect(await respellRefNamesForAdapter(unread, args)).toBe(args)
  expect(unread.requireAssembly).not.toHaveBeenCalled()
})

test('the worker is sent only the names the file spells another way', async () => {
  const { refNames } = await respellRefNamesForAdapter(
    assemblies({ chr9: '9', chrX: 'chrX' }),
    callArgs({ facet: { field: 'mateRefName' } }),
  )
  expect([...refNames!]).toEqual([['9', 'chr9']])
})

// From the display's args, through the RPC's serialization, to the sections
describe('sections, colors and exports by reference', () => {
  const pluginManager = {
    jexl: createJexlInstance(),
    rootModel: { session: { assemblyManager: source() } },
  } as unknown as PluginManager

  async function groupsBy(
    field: string,
    featuresArray: SimpleFeature[],
    unit?: 'chain',
    filter: FieldPredicate[] = [],
  ) {
    const args = await new RenderAlignmentData(
      pluginManager,
    ).serializeArguments(
      callArgs({ facet: { field, unit }, colorField: field, filter }),
    )
    return groupsOfFetch({
      pluginManager,
      args: args as unknown as RpcExecuteArgs<'RenderAlignmentData'>,
      featuresArray,
    })
  }

  test.each([undefined, 'chain'] as const)(
    'a mate reference is named as the assembly names it, unit %s',
    async unit => {
      const groups = await groupsBy('mateRefName', READS, unit)
      expect(groups.map(g => [g.key, g.label, g.data.readTagValues])).toEqual([
        ['X', 'X', ['X']],
        ['chr1', 'chr1', ['chr1']],
        ['chr9', 'chr9', ['chr9']],
      ])
    },
  )

  test("a set of references sorts by the assembly's names", async () => {
    const split = read('split', '1', 'X,5,+,40S60M,60,0;9,5,+,40S60M,60,0;')
    const [group] = await groupsBy('alignedRefNames', [split])
    expect(group!.key).toBe('X + chr1 + chr9')
    expect(group!.data.readTagValues).toEqual(['X + chr1 + chr9'])
  })

  test("the facet's sort and hidden sections match", async () => {
    const groups = await groupsBy('mateRefName', READS)
    expect(
      orderedGroups(
        new Map([[0, { groups }]]),
        new Set(['chr1']),
        sectionOrder('mateRefName', ['chr9']),
      ).map(g => g.key),
    ).toEqual(['chr9', 'X'])
  })

  test('the filter still finds the reads it names', async () => {
    const groups = await groupsBy('mateRefName', READS, undefined, [
      { field: 'mateRefName', equal: 'chr9' },
    ])
    expect(
      groups.filter(g => g.data.readKeys.length > 0).map(g => g.key),
    ).toEqual(['chr9'])
  })

  test("a synteny block's query contig keeps the file's name", async () => {
    const block = new SimpleFeature({
      uniqueId: 'block',
      refName: '1',
      start: 0,
      end: 100,
      mate: { refName: '9', assemblyName: 'other', start: 0, end: 100 },
    })
    const groups = await groupsBy('mateRefName', [block])
    expect(groups.map(g => g.key)).toEqual(['9'])
  })

  test('an exported read is in the lane it is drawn in', async () => {
    jest
      .mocked(fetchFeaturesFromAdapter)
      .mockResolvedValue({ featuresArray: READS })
    const args = await new PileupGetExportReads(
      pluginManager,
    ).serializeArguments(callArgs({ facet: { field: 'mateRefName' } }))
    const reads = await executeGetExportReads({
      pluginManager,
      args: args as unknown as RpcExecuteArgs<'PileupGetExportReads'>,
    })
    expect(reads.map(r => r.lane)).toEqual(['X', 'chr1', 'chr9'])
  })
})
