import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import PluginManager from '@jbrowse/core/PluginManager'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { registerComparativeAdapters } from '../registerComparativeAdapters.ts'
import { contigTables } from '../tables.ts'
import Adapter from './PAFAdapter.ts'
import configSchema from './configSchema.ts'

const writePaf = (rows: string[]) => {
  const path = join(mkdtempSync(join(tmpdir(), 'read-mode-')), 'in.paf')
  writeFileSync(path, `${rows.join('\n')}\n`)
  return { localPath: path, locationType: 'LocalPathLocation' as const }
}

const row = (q: string, qs: number, t: string, ts: number) =>
  `${q}\t1000\t${qs}\t${qs + 100}\t+\t${t}\t1000\t${ts}\t${ts + 100}\t95\t100\t60`

const makeAdapter = (assemblyNames: string[], rows: string[]) =>
  new Adapter(
    configSchema.create({ pafLocation: writePaf(rows), assemblyNames }),
  )

const feats = (adapter: Adapter, assemblyName: string, refName: string) =>
  firstValueFrom(
    adapter
      .getFeatures({ refName, start: 0, end: 1000, assemblyName })
      .pipe(toArray()),
  )

const allVsAll = [
  row('grape#1#chr1', 100, 'peach#1#G1', 300),
  row('peach#1#G1', 300, 'cacao#1#I', 500),
]

test('a two-genome file whose contigs carry a separator reads by column', async () => {
  const adapter = makeAdapter(
    ['hg19', 'hg38'],
    [row('scaffold#12', 100, 'ctg#3', 300)],
  )
  const [feature] = await feats(adapter, 'hg19', 'scaffold#12')
  expect(feature?.get('mate')).toMatchObject({
    refName: 'ctg#3',
    assemblyName: 'hg38',
  })
})

test('a self-alignment by column keeps its diagonal', async () => {
  const adapter = makeAdapter(
    ['grape', 'grape'],
    [row('chr1', 100, 'chr1', 100), row('chr1', 500, 'chr1', 100)],
  )
  const features = await feats(adapter, 'grape', 'chr1')
  expect(features.map(f => [f.get('start'), f.get('mate')])).toContainEqual([
    100,
    expect.objectContaining({ start: 100 }),
  ])
})

// a pggb pair names one side by PanSN and the reference bare; read by name,
// the reference side matched no prefix and its mates took the contig as their
// assembly
test('a two-genome file with one PanSN side reads by column on both sides', async () => {
  const adapter = makeAdapter(
    ['HG002', 'hg38'],
    [row('HG002#1#chr1', 100, 'chr1', 300)],
  )
  expect(await adapter.getRefNames({ assemblyName: 'hg38' })).toEqual(['chr1'])
  const [feature] = await feats(adapter, 'HG002', 'HG002#1#chr1')
  expect(feature?.get('mate')).toMatchObject({
    refName: 'chr1',
    assemblyName: 'hg38',
  })
})

// read by name, the two haplotypes merged under `chr1`, which no refNameAliases
// can split again
test('a two-genome file keeps each haplotype its own refName', async () => {
  const adapter = makeAdapter(
    ['HG002', 'CHM13'],
    [
      row('HG002#1#chr1', 100, 'chr1', 300),
      row('HG002#2#chr1', 100, 'chr1', 500),
    ],
  )
  expect(await adapter.getRefNames({ assemblyName: 'HG002' })).toEqual([
    'HG002#1#chr1',
    'HG002#2#chr1',
  ])
  expect(await feats(adapter, 'HG002', 'HG002#1#chr1')).toHaveLength(1)
})

test('a PanSN-named self-alignment keeps its diagonal', async () => {
  const adapter = makeAdapter(
    ['grape', 'grape'],
    [
      row('grape#1#chr1', 100, 'grape#1#chr1', 100),
      row('grape#1#chr1', 500, 'grape#1#chr1', 100),
    ],
  )
  const features = await feats(adapter, 'grape', 'grape#1#chr1')
  expect(features.map(f => [f.get('start'), f.get('mate')])).toContainEqual([
    100,
    expect.objectContaining({ start: 100 }),
  ])
})

test('a PanSN file with one stale assembly name reads by name, and only the stale one throws', async () => {
  const adapter = makeAdapter(['grape', 'peach', 'mistyped'], allVsAll)
  const [feature] = await feats(adapter, 'grape', 'chr1')
  expect(feature?.get('mate')).toMatchObject({
    refName: 'G1',
    assemblyName: 'peach',
  })
  await expect(feats(adapter, 'mistyped', 'chr1')).rejects.toThrow(
    /No sequences in this file belong to assembly "mistyped"/,
  )
})

test('a config naming three assemblies the file never prefixes throws rather than reading columns', async () => {
  const adapter = makeAdapter(['a', 'b', 'c'], allVsAll)
  await expect(feats(adapter, 'a', 'chr1')).rejects.toThrow(
    /No sequences in this file belong to assembly "a".*samples are: cacao, grape, peach/s,
  )
})

test('a multi-genome file names its star anchor', async () => {
  const star = makeAdapter(
    ['grape', 'peach', 'cacao'],
    [
      row('peach#1#G1', 100, 'grape#1#chr1', 100),
      row('cacao#1#I', 100, 'grape#1#chr1', 300),
    ],
  )
  expect(await star.getHeader()).toEqual({ anchorAssemblyName: 'grape' })
})

// a side read by name holds several genomes, so it states no lengths, and an
// axis takes the queried assembly's own contigs from getRefNames
test('a multi-genome file lays an axis out of each assembly refNames', async () => {
  const pluginManager = new PluginManager()
  registerComparativeAdapters(pluginManager)
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const { query, target } = await contigTables(pluginManager, {
    adapterConfig: {
      type: 'PAFAdapter',
      pafLocation: writePaf(allVsAll),
      assemblyNames: ['grape', 'peach', 'cacao'],
    },
  })
  expect(query).toEqual({
    assemblyName: 'grape',
    refName: ['chr1'],
    length: [null],
  })
  expect(target).toEqual({
    assemblyName: 'peach',
    refName: ['G1'],
    length: [null],
  })
})
