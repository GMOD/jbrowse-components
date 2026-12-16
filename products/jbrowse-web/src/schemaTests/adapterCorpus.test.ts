import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import PluginManager from '@jbrowse/core/PluginManager'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import { parseBedPEBuffer } from '../../../../plugins/spreadsheet-view/src/SpreadsheetView/importAdapters/BedpeImport.ts'
import corePlugins from '../corePlugins.ts'

type Rec = Record<string, unknown>

type Source = { type: string; [slot: string]: unknown } | Reader

type Reader = () => Rec[]

const repoRoot = path.resolve(__dirname, '../../../..')
const bed = 'plugins/bed/src'
const sniffles =
  'plugins/spreadsheet-view/src/SpreadsheetView/test_data/reads_lr_skbr3.fa_ngmlr-0.2.3_mapped.bam.sniffles1kb_auto_l8_s5_noalt.bedpe'
const unmappedMate = `${bed}/BedpeAdapter/test_data/unmapped-mate.bedpe`
const volvoxVcf =
  'plugins/variants/src/VcfTabixAdapter/test_data/volvox.filtered.vcf.gz'

function fileLocation(file: string) {
  return {
    uri: pathToFileURL(path.join(repoRoot, file)).href,
    locationType: 'UriLocation',
  }
}

function spreadsheetBedpe(file: string): Reader {
  return () =>
    parseBedPEBuffer(
      fs.readFileSync(path.join(repoRoot, file)),
    ).rowSet.rows.map(r => r.feature)
}

const corpus: Record<string, Source> = {
  'BED12 plain': {
    type: 'BedAdapter',
    uri: `${bed}/BedAdapter/test_data/volvox-bed12.bed`,
  },
  'BED12 tabix': {
    type: 'BedTabixAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/volvox-bed12.bed.gz`,
  },
  'BED3 plain': {
    type: 'BedAdapter',
    uri: `${bed}/BedAdapter/test_data/volvox.sort.with.header.bed`,
  },
  'BED3 tabix': {
    type: 'BedTabixAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/volvox.sort.with.header.bed.gz`,
  },
  'autoSql BED plain': {
    type: 'BedAdapter',
    uri: `${bed}/BedAdapter/test_data/volvox-autosql.bed`,
  },
  'autoSql BED tabix': {
    type: 'BedTabixAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/volvox-autosql.bed.gz`,
  },
  'bedGraph plain': {
    type: 'BedGraphAdapter',
    uri: `${bed}/BedGraphAdapter/test_data/test.bg`,
  },
  'bedGraph tabix': {
    type: 'BedGraphTabixAdapter',
    uri: `${bed}/BedGraphTabixAdapter/test_data/test.bg.gz`,
  },
  'lone position plain BED': {
    type: 'BedAdapter',
    uri: `${bed}/BedAdapter/test_data/gwas.bed`,
    startColumn: 1,
    endColumn: 1,
  },
  'lone position 1-based tabix BED': {
    type: 'BedTabixAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/gwas.bed.gz`,
  },
  'lone position 1-based GWAS': {
    type: 'GWASAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/gwas.bed.gz`,
  },
  'lone position 1-based bedGraph tabix': {
    type: 'BedGraphTabixAdapter',
    uri: `${bed}/BedGraphTabixAdapter/test_data/gwas.txt.gz`,
  },
  'lone position -0 bedGraph tabix': {
    type: 'BedGraphTabixAdapter',
    uri: `${bed}/BedGraphTabixAdapter/test_data/gwas0.txt.gz`,
  },
  'lone position -0 tabix BED': {
    type: 'BedTabixAdapter',
    uri: 'test_data/gwas/SLE_gwas.bed.gz',
  },
  'lone position -0 GWAS': {
    type: 'GWASAdapter',
    uri: 'test_data/gwas/SLE_gwas.bed.gz',
  },
  'no end column (-e0) bedGraph tabix': {
    type: 'BedGraphTabixAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/gwas_point_noend.tsv.bgz`,
  },
  'no end column (-e0) tabix BED': {
    type: 'BedTabixAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/gwas_point_noend.tsv.bgz`,
  },
  'no end column (-e0) GWAS': {
    type: 'GWASAdapter',
    uri: `${bed}/BedTabixAdapter/test_data/gwas_point_noend.tsv.bgz`,
  },
  'volvox GWAS': {
    type: 'GWASAdapter',
    uri: 'test_data/volvox/volvox.gwas.tsv.gz',
  },
  'volvox GWAS as tabix BED': {
    type: 'BedTabixAdapter',
    uri: 'test_data/volvox/volvox.gwas.tsv.gz',
  },
  'unmapped-mate BEDPE adapter': { type: 'BedpeAdapter', uri: unmappedMate },
  'unmapped-mate BEDPE spreadsheet': spreadsheetBedpe(unmappedMate),
  'Sniffles BEDPE adapter': { type: 'BedpeAdapter', uri: sniffles },
  'Sniffles BEDPE spreadsheet': spreadsheetBedpe(sniffles),
  'volvox VCF tabix': { type: 'VcfTabixAdapter', uri: volvoxVcf },
  'volvox VCF split, its CSI index named': {
    type: 'SplitVcfTabixAdapter',
    vcfGzLocationMap: { ctgA: fileLocation(volvoxVcf) },
    indexLocationMap: { ctgA: fileLocation(`${volvoxVcf}.csi`) },
  },
  'touching same-named BigBed transcripts': {
    type: 'BigBedAdapter',
    uri: `${bed}/BigBedAdapter/test_data/samename.bb`,
    aggregateField: 'name',
  },
}

interface Twins {
  members: string[]
  except?: Record<string, string>
  view?: (records: Rec[]) => Rec[]
}

function locus(r: Rec) {
  return `${r.refName}:${r.start}-${r.end}:${r.strand}`
}

function unorderedEndPairs(records: Rec[]) {
  const byPair = new Map(
    records.map(({ refName, start, end, strand, mate, ...rest }) => {
      const pair = {
        ...rest,
        ends: [
          locus({ refName, start, end, strand }),
          ...(mate && typeof mate === 'object' ? [locus({ ...mate })] : []),
        ].sort(),
      }
      return [canonical(withoutIds(pair)), pair]
    }),
  )
  return [...byPair.values()]
}

const twins: Twins[] = [
  { members: ['volvox VCF tabix', 'volvox VCF split, its CSI index named'] },
  { members: ['BED12 plain', 'BED12 tabix'] },
  { members: ['BED3 plain', 'BED3 tabix'] },
  { members: ['autoSql BED plain', 'autoSql BED tabix'] },
  { members: ['bedGraph plain', 'bedGraph tabix'] },
  {
    members: [
      'lone position plain BED',
      'lone position 1-based tabix BED',
      'lone position 1-based GWAS',
    ],
    except: { score: 'GWAS reads neg_log_pvalue, BED its score column' },
  },
  {
    members: ['lone position -0 tabix BED', 'lone position -0 GWAS'],
    except: { score: 'GWAS reads neg_log_pvalue, BED its score column' },
  },
  {
    members: ['no end column (-e0) tabix BED', 'no end column (-e0) GWAS'],
    except: { score: 'GWAS reads neg_log_pvalue, BED its score column' },
  },
  {
    members: ['volvox GWAS', 'volvox GWAS as tabix BED'],
    except: { score: 'GWAS reads neg_log_pvalue, BED its score column' },
  },
  {
    members: ['unmapped-mate BEDPE adapter', 'unmapped-mate BEDPE spreadsheet'],
    view: unorderedEndPairs,
  },
  {
    members: ['Sniffles BEDPE adapter', 'Sniffles BEDPE spreadsheet'],
    except: {
      field_0:
        'the importer names an unnamed 11th column, the adapter reads it only as ALT and svType',
    },
    view: unorderedEndPairs,
  },
]

const locusFields = new Set(['uniqueId', 'refName', 'start', 'end'])

const pluginManager = new PluginManager(corePlugins.map(P => new P()))
pluginManager.createPluggableElements()
pluginManager.configure()

async function readAdapter(source: Exclude<Source, Reader>) {
  const adapter = await getFeatureAdapterOrThrow({
    pluginManager,
    sessionId: 'adapterCorpus',
    adapterConfig:
      'uri' in source
        ? { ...source, baseUri: pathToFileURL(`${repoRoot}/`).href }
        : source,
  })
  const refNames = await adapter.getRefNames()
  const perRef = await Promise.all(
    refNames.map(refName =>
      firstValueFrom(
        adapter
          .getFeatures({
            assemblyName: 'corpus',
            refName,
            start: 0,
            end: 2 ** 29,
          })
          .pipe(toArray()),
      ),
    ),
  )
  return { refNames, features: perRef.flat().map(f => f.toJSON()) }
}

const reads = new Map<
  string,
  Promise<{ refNames: string[]; features: Rec[] }>
>()

function featuresOf(name: string) {
  const source = corpus[name]!
  const read =
    reads.get(name) ??
    (typeof source === 'function'
      ? Promise.resolve({ refNames: [], features: source() })
      : readAdapter(source))
  reads.set(name, read)
  return read
}

function statedFields(features: Rec[]) {
  const counts: Record<string, number> = {}
  for (const f of features) {
    for (const [key, value] of Object.entries(f)) {
      if (!locusFields.has(key) && value !== undefined) {
        counts[key] = (counts[key] ?? 0) + 1
      }
    }
  }
  return counts
}

function summary({
  refNames,
  features,
}: Awaited<ReturnType<typeof featuresOf>>) {
  const extent: Record<string, [number, number]> = {}
  for (const { refName, start, end } of features) {
    const [lo, hi] = extent[`${refName}`] ?? [Infinity, -Infinity]
    extent[`${refName}`] = [
      Math.min(lo, Number(start)),
      Math.max(hi, Number(end)),
    ]
  }
  return {
    features: features.length,
    extent,
    fields: statedFields(features),
    refNamesWithoutFeatures: refNames.filter(r => !(r in extent)),
  }
}

function withoutIds(value: unknown): unknown {
  return Array.isArray(value)
    ? value.map(withoutIds)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .filter(([key]) => key !== 'uniqueId' && key !== 'parentId')
            .map(([key, v]) => [key, withoutIds(v)]),
        )
      : value
}

function canonical(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.entries(v).sort(([a], [b]) => a.localeCompare(b)),
        )
      : v,
  )
}

function unmatched(records: string[], against: string[]) {
  const counts = new Map<string, number>()
  for (const r of against) {
    counts.set(r, (counts.get(r) ?? 0) + 1)
  }
  return records.filter(r => {
    const n = counts.get(r) ?? 0
    counts.set(r, n - 1)
    return n <= 0
  })
}

test('every twin names corpus entries', () => {
  expect(
    twins.flatMap(t => t.members).filter(name => !(name in corpus)),
  ).toEqual([])
})

test.each(Object.keys(corpus))('%s', async name => {
  const read = await featuresOf(name)
  const { features } = read
  const ids = features.map(f => f.uniqueId)
  expect(features.length).toBeGreaterThan(0)
  expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([])
  expect(
    features
      .filter(f => !(Number(f.start) >= 0 && Number(f.end) >= Number(f.start)))
      .map(locus),
  ).toEqual([])
  expect([
    ...new Set(
      features.flatMap(f => Object.keys(f).filter(k => Number.isNaN(f[k]))),
    ),
  ]).toEqual([])
  expect(summary(read)).toMatchSnapshot()
})

test.each(twins.map(t => [t.members.join(' = '), t] as const))(
  '%s agree',
  async (_name, { members, except = {}, view = r => r }) => {
    const all = await Promise.all(
      members.map(async m => (await featuresOf(m)).features),
    )
    const stated = new Set(all.flatMap(f => Object.keys(statedFields(f))))
    expect(Object.keys(except).filter(k => !stated.has(k))).toEqual([])
    const compared = [...stated].filter(k => !(k in except))
    const [first = [], ...rest] = all.map(features =>
      view(
        features.map(f =>
          Object.fromEntries(
            ['refName', 'start', 'end', ...compared].map(k => [k, f[k]]),
          ),
        ),
      ).map(r => canonical(withoutIds(r))),
    )
    const disagreements = rest.map((other, i) => ({
      twin: members[i + 1],
      missing: unmatched(first, other),
      extra: unmatched(other, first),
    }))
    expect(disagreements).toEqual(
      disagreements.map(({ twin }) => ({ twin, missing: [], extra: [] })),
    )
  },
)
