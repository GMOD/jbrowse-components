import {
  adapterTypesToTrackTypeMap,
  formats,
  matchFormat,
} from '@jbrowse/add-track-core'
import PluginManager from '@jbrowse/core/PluginManager'
import {
  guessTrack,
  guessTrackType as cliGuessTrackType,
  makeLocationProtocol,
} from '@jbrowse/launch-args'

import corePlugins from './corePlugins.ts'

import type { AdapterSpec } from '@jbrowse/add-track-core'
import type { FileLocation } from '@jbrowse/core/util/types'

jest.mock('./makeWorkerInstance', () => () => {})

// One filename per format-table entry, so an entry added without a matching
// name here fails `every regex entry has a sample filename` below rather than
// going untested. The names are what a user actually types, not minimal regex
// witnesses -- `.bg.bgz` and `.fas` are here because each used to be supported
// on exactly one of the two sides.
const samples: Record<string, string[]> = {
  BamAdapter: ['volvox.bam'],
  CramAdapter: ['volvox.cram'],
  SamAdapter: ['volvox.sam', 'volvox.sam.gz'],
  Gff3TabixAdapter: ['volvox.gff3.gz', 'volvox.gff.bgz'],
  Gff3Adapter: ['volvox.gff3', 'volvox.gff'],
  GenbankAdapter: ['phiX174.gbk', 'NC_012920.1.gb', 'genomic.gbff.gz'],
  GtfTabixAdapter: ['volvox.gtf.gz', 'volvox.gtf.bgz'],
  GtfAdapter: ['volvox.gtf'],
  VcfTabixAdapter: ['volvox.vcf.gz', 'volvox.vcf.bgz'],
  VcfAdapter: ['volvox.vcf'],
  BcfAdapter: ['volvox.bcf'],
  PlinkLDTabixAdapter: [
    'volvox.ld.gz',
    'volvox.ld.bgz',
    'volvox.vcor.gz',
    'volvox.vcor.bgz',
  ],
  PlinkLDAdapter: ['volvox.ld', 'volvox.vcor'],
  BedpeAdapter: ['volvox.bedpe', 'volvox.bedpe.gz'],
  StarFusionAdapter: [
    'volvox.star-fusion.tsv',
    'sample.fusion_predictions.abridged.tsv',
    'volvox.starfusion.tsv.gz',
  ],
  BedTabixAdapter: [
    'volvox.bed.gz',
    'volvox.bed.bgz',
    'volvox.bedmethyl.gz',
    'volvox.narrowPeak.gz',
  ],
  BedGraphTabixAdapter: ['volvox.bedGraph.gz', 'volvox.bg.gz', 'volvox.bg.bgz'],
  BedGraphAdapter: ['volvox.bedGraph', 'volvox.bg'],
  PIFAdapter: ['volvox.pif.gz', 'volvox.pif.bgz'],
  BedAdapter: ['volvox.bed', 'volvox.narrowPeak', 'volvox.broadPeak'],
  BigBedAdapter: ['volvox.bb', 'volvox.bigbed'],
  BigWigAdapter: ['volvox.bw', 'volvox.bigwig'],
  GWASAdapter: ['volvox.txt.gz'],
  BgzipFastaAdapter: ['volvox.fa.gz', 'volvox.fasta.bgz', 'volvox.fas.gz'],
  IndexedFastaAdapter: ['volvox.fa', 'volvox.fasta', 'volvox.fas'],
  TwoBitAdapter: ['volvox.2bit'],
  ChromSizesAdapter: ['volvox.chrom.sizes'],
  NCListAdapter: ['trackData.json', 'trackData.jsonz'],
  SPARQLAdapter: ['sparql'],
  HicAdapter: ['volvox.hic'],
  PAFAdapter: ['volvox.paf', 'volvox.paf.gz'],
  MashMapAdapter: ['volvox.out', 'volvox.out.gz'],
  ChainAdapter: ['volvox.chain', 'volvox.chain.gz'],
  DeltaAdapter: ['volvox.delta', 'volvox.delta.gz'],
  MCScanSimpleAnchorsAdapter: [
    'volvox.anchors.simple',
    'volvox.anchors.simple.gz',
  ],
  MCScanAnchorsAdapter: ['volvox.anchors', 'volvox.anchors.gz'],
}

const base = 'https://example.com/data'
const mapLocation = makeLocationProtocol('uri')

function setup() {
  const pluginManager = new PluginManager(corePlugins.map(P => new P()))
  pluginManager.createPluggableElements()
  pluginManager.configure()
  return {
    pluginManager,
    guessAdapter: pluginManager.evaluateExtensionPoint(
      'Core-guessAdapterForLocation',
      () => undefined,
    ),
    guessTrackType: pluginManager.evaluateExtensionPoint(
      'Core-guessTrackTypeForLocation',
      () => undefined,
    ),
  }
}

function uri(s: string): FileLocation {
  return { uri: s, locationType: 'UriLocation' }
}

// undefined-valued keys are how the CLI spells "no --bed1 was passed"; the app
// has no such flag and omits them, and neither writes them to a config file
function dropUndefined(o: unknown) {
  return JSON.parse(JSON.stringify(o)) as unknown
}

const withRegex = formats.filter(f => f.regex)
const cases = Object.entries(samples).flatMap(([adapterType, names]) =>
  names.map(name => [name, adapterType] as const),
)

// The index the "index file" field of the add-track form would carry, for the
// formats that take one. Deliberately not the conventional sibling name: a
// builder that derives every sidecar from the data file instead of using what
// it was handed still produces a plausible config, so the explicit path has to
// be somewhere the derivation cannot reach. `.csi` where the format allows one,
// which is also what makes the indexType branch observable.
function explicitIndex(fileName: string) {
  const spec = matchFormat(fileName)?.spec
  if (spec?.kind === 'indexed') {
    return `${base}/indexes/${fileName}.csi`
  }
  const fromIndex =
    spec?.kind === 'sidecar' && spec.sidecars.find(s => s.fromIndex)
  return fromIndex
    ? `${base}/indexes/${fileName}${fromIndex.suffix}`
    : undefined
}

const indexCases = cases.filter(([name]) => explicitIndex(name))

// The table describes formats; whether a build can open one is decided by the
// adapter registry. An entry naming an adapter no plugin registers therefore
// guesses nothing, silently -- which is what `.h5` -> LdmatAdapter was.
test('every format table entry names a registered adapter', () => {
  const { pluginManager } = setup()
  const unowned = formats
    .flatMap(f => [
      'adapterType' in f.spec ? f.spec.adapterType : undefined,
      f.unindexed?.adapterType,
      f.sequence?.adapterType,
    ])
    .filter(t => t && !pluginManager.hasAdapterType(t))
  expect(unowned).toEqual([])
})

// Losing the tag has no symptom: `trackTypeForAdapter` returns undefined and
// the guessers fall back to FeatureTrack, which is a plausible answer for most
// of the table.
test('every format table entry carries a #trackType tag', () => {
  const untagged = formats
    .map(f => ('adapterType' in f.spec ? f.spec.adapterType : undefined))
    .filter(t => t && !adapterTypesToTrackTypeMap[t])
  expect(untagged).toEqual([])
})

test('every regex entry has a sample filename', () => {
  const covered = new Set(Object.keys(samples))
  const missing = withRegex
    .map(f => ('adapterType' in f.spec ? f.spec.adapterType : undefined))
    .filter(t => t && !covered.has(t))
  expect(missing).toEqual([])
})

test.each(cases)('%s guesses %s in the app', (name, adapterType) => {
  const { guessAdapter } = setup()
  expect(guessAdapter(uri(`${base}/${name}`), undefined, undefined)?.type).toBe(
    adapterType,
  )
})

// Two hand-written switches walk the same AdapterSpec union -- core's
// adapterConfigFromSpec and the CLI's buildFromSpec, which additionally probes
// for the sidecars it has to copy. Sharing the table does not make them agree,
// so compare what each writes.
test.each(cases)('%s gets the same config from the CLI', name => {
  const { guessAdapter, guessTrackType } = setup()
  const location = `${base}/${name}`
  const app = guessAdapter(uri(location), undefined, undefined)
  const cli = guessTrack({ location, mapLocation })
  expect(dropUndefined(cli.adapter)).toEqual(dropUndefined(app))
  expect(cliGuessTrackType(app!.type, location)).toBe(
    guessTrackType(app!.type, uri(location)) ?? 'FeatureTrack',
  )
})

function urisIn(value: unknown): string[] {
  return typeof value === 'object' && value !== null
    ? Object.entries(value).flatMap(([key, v]) =>
        key === 'uri' ? [String(v)] : urisIn(v),
      )
    : []
}

// A signed URL's slash is in its signature, which is not a folder
test.each(cases)(
  "%s behind a signed URL has its index's name before the query",
  (name, adapterType) => {
    const { pluginManager, guessAdapter } = setup()
    const location = `${base}/${name}?sv=2024&sig=a/b`
    const app = guessAdapter(uri(location), undefined, undefined)
    const cli = guessTrack({ location, mapLocation })
    const shorthand = pluginManager
      .getAdapterType(adapterType)
      .normalizeSnapshot?.({ type: adapterType, uri: location })
    expect(dropUndefined(app)).toEqual(dropUndefined(cli.adapter))
    for (const written of urisIn(app)) {
      expect(written).toMatch(/[^?]\?sv=2024&sig=a\/b$/)
    }
    if (shorthand) {
      expect(urisIn(shorthand).sort()).toEqual(urisIn(cli.adapter).sort())
    }
  },
)

test.each(indexCases)('%s uses the index it was handed', name => {
  const { guessAdapter } = setup()
  const location = `${base}/${name}`
  const index = explicitIndex(name)!
  const app = guessAdapter(uri(location), uri(index), undefined)
  const cli = guessTrack({ location, index, mapLocation })
  expect(JSON.stringify(app)).toContain(index)
  expect(dropUndefined(cli.adapter)).toEqual(dropUndefined(app))
})

test.each(cases)('%s copies the file it points at', (name, adapterType) => {
  const location = `${base}/${name}`
  const { adapter, files } = guessTrack({ location, mapLocation })
  const locations = Object.values(adapter).flatMap(v =>
    typeof v === 'object' && v && 'uri' in v
      ? [(v as { uri: string }).uri]
      : [],
  )
  expect(adapter.type).toBe(adapterType)
  expect(files.filter(Boolean)).toEqual(expect.arrayContaining(locations))
})

// A format whose extension another format already owns is reachable only by
// name; the add-track form's adapter picker is what passes one.
test.each(
  formats
    .filter(f => !f.regex && 'adapterType' in f.spec)
    .map(f => [(f.spec as { adapterType: string }).adapterType] as const),
)('%s is reachable by an explicit hint', adapterType => {
  const { guessAdapter } = setup()
  expect(
    guessAdapter(uri(`${base}/whatever.dat`), undefined, adapterType)?.type,
  ).toBe(adapterType)
})

// `formats.ts` states each adapter's file layout — which slot the data file goes
// in, and where its index or sidecars sit — and every adapter's `uri` shorthand
// knows the same thing. Two statements of one fact, so derive one from the other
// and compare: run the shorthand on a probe name and read the layout back out of
// what it expanded to.
//
// The table stays the source of truth. What it holds that no normalizer knows is
// the part worth reading as a table: the extension regexes and their order, the
// track-type overrides, the formats JBrowse deliberately refuses, and `fromIndex`
// — which sidecar receives a file the user typed into the "index file" field.
const PROBE = 'probe.dat'

interface Layout {
  locField: string
  index?: { suffix: string; indexType: string }
  sidecars: { field: string; suffix: string }[]
}

function declaredLayout(spec: AdapterSpec): Layout | undefined {
  switch (spec.kind) {
    case 'single':
    case 'anchors':
      return { locField: spec.locField, sidecars: [] }
    case 'indexed':
      return {
        locField: spec.locField,
        index: { suffix: spec.suffix, indexType: spec.indexType },
        sidecars: [],
      }
    case 'sidecar':
      return {
        locField: spec.locField,
        sidecars: spec.sidecars.map(s => ({
          field: s.field,
          suffix: s.suffix,
        })),
      }
    case 'unsupported':
      return undefined
  }
}

// the suffix a location carries over the probe name, or undefined where it is not
// the probe's sibling at all
function suffixOf(location: unknown) {
  const uri =
    typeof location === 'object' && location && 'uri' in location
      ? String(location.uri)
      : undefined
  return uri?.startsWith(PROBE) ? uri.slice(PROBE.length) : undefined
}

function derivedLayout(
  normalize: (snap: Record<string, unknown>) => Record<string, unknown>,
): Layout | undefined {
  const out = normalize({ type: 'probe', uri: PROBE })
  let locField: string | undefined
  let index: Layout['index']
  const sidecars: Layout['sidecars'] = []
  for (const [key, value] of Object.entries(out)) {
    if (key === 'index') {
      const inner = value as { location?: unknown; indexType?: unknown }
      const suffix = suffixOf(inner.location)
      index = suffix
        ? { suffix, indexType: String(inner.indexType) }
        : undefined
      continue
    }
    const suffix = suffixOf(value)
    if (suffix === '') {
      locField = key
    } else if (suffix !== undefined) {
      sidecars.push({ field: key, suffix })
    }
  }
  return locField ? { locField, index, sidecars } : undefined
}

// `rootUrlTemplate` and `endpoint` are a URL rather than a file location, and
// neither adapter lifts a `uri` into one
const NO_SHORTHAND = new Set(['NCListAdapter', 'SPARQLAdapter'])

const tableAdapters = [
  ...new Set(
    formats
      .map(f => ('adapterType' in f.spec ? f.spec.adapterType : undefined))
      .filter((t): t is string => Boolean(t)),
  ),
]

test('the table names exactly the adapters with no uri shorthand', () => {
  const { pluginManager } = setup()
  expect(
    tableAdapters
      .filter(t => !pluginManager.getAdapterType(t).normalizeSnapshot)
      .sort(),
  ).toEqual([...NO_SHORTHAND].sort())
})

test.each(
  tableAdapters.filter(t => !NO_SHORTHAND.has(t)).map(t => [t] as const),
)("%s's table layout is the one its shorthand derives", adapterType => {
  const { pluginManager } = setup()
  const normalize = pluginManager.getAdapterType(adapterType).normalizeSnapshot!
  const spec = formats.find(
    f => 'adapterType' in f.spec && f.spec.adapterType === adapterType,
  )!.spec
  expect(derivedLayout(normalize)).toEqual(declaredLayout(spec))
})
