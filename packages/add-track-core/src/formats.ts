import { adapterTypesToTrackTypeMap } from './trackTypes.generated.ts'

/**
 * A sidecar file sits next to the data file at `${location}${suffix}`, unless it
 * is the index and the caller was handed one explicitly (`fromIndex`).
 */
export interface Sidecar {
  field: string
  suffix: string
  fromIndex?: boolean
}

export type AdapterSpec =
  | { kind: 'single'; adapterType: string; locField: string }
  // wrapped-index adapters: the index nests under `index: { location,
  // indexType }` (BAM + all tabix). indexType flips to CSI for a `.csi`
  | {
      kind: 'indexed'
      adapterType: string
      locField: string
      suffix: string
      indexType: 'BAI' | 'TBI'
    }
  // flat-sidecar adapters: each sidecar is its own top-level location field
  // (CRAM crai, (bgzip-)fasta fai/gzi)
  | {
      kind: 'sidecar'
      adapterType: string
      locField: string
      sidecars: Sidecar[]
    }
  // like 'single', plus the two optional BED files the CLI's --bed1/--bed2 fill
  | { kind: 'anchors'; adapterType: string; locField: string }
  // an extension JBrowse recognizes and deliberately refuses
  | { kind: 'unsupported' }

export interface FormatEntry {
  /**
   * Matched against the bare filename. Every regex in a list must match, which
   * is how a format identified by more than its extension is spelled. Absent
   * means the format is reachable only by naming its adapter type, because its
   * extension is indistinguishable from another format's.
   */
  regex?: RegExp | RegExp[]
  spec: AdapterSpec
  /**
   * Track type for files matching this entry, where the adapter alone does not
   * decide it — a `.bedmethyl.gz` and a plain `.bed.gz` are both read by
   * `BedTabixAdapter` but drawn differently.
   */
  trackType?: string
  /**
   * The adapter that reads the whole file, for a browser-local pick with no
   * index chosen: a Blob or FileHandle has no folder to find `<file>.tbi` in.
   */
  unindexed?: { adapterType: string; locField: string }
  /**
   * The adapter that reads the same file as an assembly's sequence, for a
   * format that is a genome and a track at once: an assembly given a `.gbk`
   * `uri` reads it with this rather than the track's adapter.
   */
  sequence?: { adapterType: string; locField: string }
  /**
   * File names this entry's adapter is a valid reading of though the guess
   * hands them another entry, or no entry at all: the add-track form offers it
   * beside the guess, and nothing guesses it. A plugin outside the tree says the
   * same with `adapterMetadata.alsoReads`.
   */
  alsoReads?: RegExp
}

/** A GenBank flat file, which is a genome and a feature track at once */
export const genbankExtension = /\.(gb|gbk|gbff)(\.gz)?$/i

/**
 * Every file format the "Add track" flow knows, in first-match order.
 *
 * One table, two consumers: `@jbrowse/core`'s `Core-guessAdapterForLocation`
 * chain and `@jbrowse/cli`'s `add-track`. ADR-077.
 *
 * An entry here does not make a build able to open the format. Core guesses an
 * entry only when its adapter type is registered, so the plugin providing the
 * adapter is still what decides, and there is no second list to keep in step.
 *
 * Order matters only where two regexes can match the same name:
 * `.anchors.simple.gz` must precede `.anchors.gz`, and the tabix entries must
 * precede their plain counterparts.
 */
export const formats: FormatEntry[] = [
  {
    regex: /\.bam$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'BamAdapter',
      locField: 'bamLocation',
      suffix: '.bai',
      indexType: 'BAI',
    },
  },
  {
    regex: /\.cram$/i,
    spec: {
      kind: 'sidecar',
      adapterType: 'CramAdapter',
      locField: 'cramLocation',
      sidecars: [{ field: 'craiLocation', suffix: '.crai', fromIndex: true }],
    },
  },
  {
    regex: /\.sam(\.gz)?$/i,
    spec: {
      kind: 'single',
      adapterType: 'SamAdapter',
      locField: 'samLocation',
    },
  },
  {
    regex: /\.gff3?\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'Gff3TabixAdapter',
      locField: 'gffGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    unindexed: { adapterType: 'Gff3Adapter', locField: 'gffLocation' },
  },
  {
    regex: /\.gff3?$/i,
    spec: {
      kind: 'single',
      adapterType: 'Gff3Adapter',
      locField: 'gffLocation',
    },
  },
  {
    regex: genbankExtension,
    spec: {
      kind: 'single',
      adapterType: 'GenbankAdapter',
      locField: 'genbankLocation',
    },
    sequence: {
      adapterType: 'GenbankSequenceAdapter',
      locField: 'genbankLocation',
    },
  },
  {
    regex: /\.gtf\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'GtfTabixAdapter',
      locField: 'gtfGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    unindexed: { adapterType: 'GtfAdapter', locField: 'gtfLocation' },
  },
  {
    regex: /\.gtf$/i,
    spec: {
      kind: 'single',
      adapterType: 'GtfAdapter',
      locField: 'gtfLocation',
    },
  },
  {
    regex: /\.vcf\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'VcfTabixAdapter',
      locField: 'vcfGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    unindexed: { adapterType: 'VcfAdapter', locField: 'vcfLocation' },
  },
  {
    regex: /\.bcf$/i,
    spec: {
      kind: 'sidecar',
      adapterType: 'BcfAdapter',
      locField: 'bcfLocation',
      sidecars: [{ field: 'csiLocation', suffix: '.csi', fromIndex: true }],
    },
    unindexed: { adapterType: 'VcfAdapter', locField: 'vcfLocation' },
  },
  { regex: /\.vcf\.idx$/i, spec: { kind: 'unsupported' } },
  {
    regex: /\.vcf$/i,
    spec: {
      kind: 'single',
      adapterType: 'VcfAdapter',
      locField: 'vcfLocation',
    },
  },
  {
    regex: /\.(ld|vcor)\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'PlinkLDTabixAdapter',
      locField: 'ldLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    unindexed: { adapterType: 'PlinkLDAdapter', locField: 'ldLocation' },
  },
  {
    regex: /\.(ld|vcor)$/i,
    spec: {
      kind: 'single',
      adapterType: 'PlinkLDAdapter',
      locField: 'ldLocation',
    },
  },
  {
    regex: /\.bedpe(\.b?gz)?$/i,
    spec: {
      kind: 'single',
      adapterType: 'BedpeAdapter',
      locField: 'bedpeLocation',
    },
  },
  {
    // STAR-Fusion writes a plain TSV, so the tool's name in the filename is the
    // only thing separating it from any other `.tsv`
    regex: [/(star[-_]?fusion|fusion_predictions)/i, /\.tsv(\.gz)?$/i],
    spec: {
      kind: 'single',
      adapterType: 'StarFusionAdapter',
      locField: 'starFusionLocation',
    },
  },
  {
    regex: /\.bedmethyl\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'BedTabixAdapter',
      locField: 'bedGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    trackType: 'MultiQuantitativeTrack',
  },
  {
    regex: /\.(bed|narrowpeak|broadpeak)\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'BedTabixAdapter',
      locField: 'bedGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    unindexed: { adapterType: 'BedAdapter', locField: 'bedLocation' },
  },
  {
    // `.bedGraph` is UCSC's own spelling and what bedGraphToBigWig is pointed
    // at, so it turns up far more often than the `.bg` short form below
    regex: /\.bedgraph\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'BedGraphTabixAdapter',
      locField: 'bedGraphGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    unindexed: { adapterType: 'BedGraphAdapter', locField: 'bedGraphLocation' },
  },
  {
    regex: /\.bedgraph$/i,
    spec: {
      kind: 'single',
      adapterType: 'BedGraphAdapter',
      locField: 'bedGraphLocation',
    },
  },
  {
    regex: /\.bg\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'BedGraphTabixAdapter',
      locField: 'bedGraphGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    unindexed: { adapterType: 'BedGraphAdapter', locField: 'bedGraphLocation' },
  },
  {
    regex: /\.bg$/i,
    spec: {
      kind: 'single',
      adapterType: 'BedGraphAdapter',
      locField: 'bedGraphLocation',
    },
  },
  {
    regex: /\.pif\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'PIFAdapter',
      locField: 'pifGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
  },
  {
    regex: /\.(bed|narrowpeak|broadpeak)$/i,
    spec: {
      kind: 'single',
      adapterType: 'BedAdapter',
      locField: 'bedLocation',
    },
  },
  {
    regex: /\.(bb|bigbed)$/i,
    spec: {
      kind: 'single',
      adapterType: 'BigBedAdapter',
      locField: 'bigBedLocation',
    },
  },
  {
    regex: /\.(bw|bigwig)$/i,
    spec: {
      kind: 'single',
      adapterType: 'BigWigAdapter',
      locField: 'bigWigLocation',
    },
  },
  {
    // GWAS summary statistics as a bgzipped text table. `.bed.gz` is
    // deliberately left to BedTabixAdapter — telling a GWAS BED from a generic
    // one needs column-level sniffing, not an extension
    regex: /\.txt\.b?gz$/i,
    spec: {
      kind: 'indexed',
      adapterType: 'GWASAdapter',
      locField: 'bedGzLocation',
      suffix: '.tbi',
      indexType: 'TBI',
    },
    alsoReads: /\.(bed|tsv)\.b?gz$/i,
  },
  {
    regex: /\.(fa|fasta|fas|fna|mfa)\.b?gz$/i,
    spec: {
      kind: 'sidecar',
      adapterType: 'BgzipFastaAdapter',
      locField: 'fastaLocation',
      sidecars: [
        { field: 'faiLocation', suffix: '.fai', fromIndex: true },
        { field: 'gziLocation', suffix: '.gzi' },
      ],
    },
    unindexed: {
      adapterType: 'UnindexedFastaAdapter',
      locField: 'fastaLocation',
    },
  },
  {
    regex: /\.(fa|fasta|fas|fna|mfa)$/i,
    spec: {
      kind: 'sidecar',
      adapterType: 'IndexedFastaAdapter',
      locField: 'fastaLocation',
      sidecars: [{ field: 'faiLocation', suffix: '.fai', fromIndex: true }],
    },
    unindexed: {
      adapterType: 'UnindexedFastaAdapter',
      locField: 'fastaLocation',
    },
  },
  {
    regex: /\.2bit$/i,
    spec: {
      kind: 'single',
      adapterType: 'TwoBitAdapter',
      locField: 'twoBitLocation',
    },
  },
  {
    // the pattern `jbrowse add-assembly` has always inferred `--type
    // chromSizes` from, so a file that names a genome on the command line names
    // one in a config. The bare `.sizes` below stays refused: it is nobody's
    // convention, and a genome with no sequence is too easy to reach by
    // accident, though `--chromSizes a.sizes` names one on purpose
    regex: /\.chrom\.sizes$/i,
    spec: {
      kind: 'single',
      adapterType: 'ChromSizesAdapter',
      locField: 'chromSizesLocation',
    },
    alsoReads: /\.sizes$/i,
  },
  { regex: /\.sizes$/i, spec: { kind: 'unsupported' } },
  {
    regex: /trackData\.jsonz?$/i,
    spec: {
      kind: 'single',
      adapterType: 'NCListAdapter',
      locField: 'rootUrlTemplate',
    },
  },
  {
    regex: /^sparql$/i,
    spec: {
      kind: 'single',
      adapterType: 'SPARQLAdapter',
      locField: 'endpoint',
    },
  },
  {
    regex: /\.hic$/i,
    spec: {
      kind: 'single',
      adapterType: 'HicAdapter',
      locField: 'hicLocation',
    },
  },
  {
    regex: /\.paf(\.b?gz)?$/i,
    spec: {
      kind: 'single',
      adapterType: 'PAFAdapter',
      locField: 'pafLocation',
    },
  },
  {
    regex: /\.out(\.gz)?$/i,
    spec: {
      kind: 'single',
      adapterType: 'MashMapAdapter',
      locField: 'outLocation',
    },
  },
  {
    regex: /\.chain(\.gz)?$/i,
    spec: {
      kind: 'single',
      adapterType: 'ChainAdapter',
      locField: 'chainLocation',
    },
  },
  {
    regex: /\.delta(\.gz)?$/i,
    spec: {
      kind: 'single',
      adapterType: 'DeltaAdapter',
      locField: 'deltaLocation',
    },
  },
  {
    regex: /\.anchors\.simple(\.gz)?$/i,
    spec: {
      kind: 'anchors',
      adapterType: 'MCScanSimpleAnchorsAdapter',
      locField: 'mcscanSimpleAnchorsLocation',
    },
  },
  {
    regex: /\.anchors(\.gz)?$/i,
    spec: {
      kind: 'anchors',
      adapterType: 'MCScanAnchorsAdapter',
      locField: 'mcscanAnchorsLocation',
    },
  },
  {
    spec: {
      kind: 'single',
      adapterType: 'MCScanBlocksAdapter',
      locField: 'mcscanBlocksLocation',
    },
    alsoReads: /\.blocks$/i,
  },
  // #region alsoReads
  {
    spec: {
      kind: 'single',
      adapterType: 'BlastTabularAdapter',
      locField: 'blastTableLocation',
    },
    // blast -outfmt 6 has no settled extension, and `.out` is MashMap's
    alsoReads: /\.(tsv|tab|blast|out)(\.gz)?$/i,
  },
  // #endregion
]

/**
 * An assembly's `refNameAliases` file by the adapter reading it; any other name
 * is a plain alias table.
 */
const refNameAliasFormats = [
  {
    regex: /(sequence_report\.tsv|_assembly_report\.txt)(\.gz)?$/i,
    adapterType: 'NcbiSequenceReportAliasAdapter',
  },
]

/** A text search index by the adapter reading it, as `jbrowse text-index` writes it. */
const searchIndexFormats = [
  { regex: /\.ix$/i, adapterType: 'TrixTextSearchAdapter' },
]

const gzipSuffix = /\.b?gz$/i

const isLocalPath = (location: string) =>
  /^(?:~|\/(?!\/)|\.\.?[/\\]|[a-z]:[/\\])/i.test(location)

/**
 * `location` with a URL's query string and fragment dropped, slashes in a
 * presigned signature included; a path that is plainly local (`/` but not `//`,
 * `./`, `../`, `~` or a drive letter) keeps a `?` or `#`, which are legal in a
 * filename.
 */
export function pathOf(location: string) {
  return isLocalPath(location) ? location : (location.split(/[?#]/, 1)[0] ?? '')
}

/** The bare filename the format table matches against. */
export function fileNameOf(location: string) {
  return pathOf(location).replaceAll('\\', '/').split('/').at(-1) ?? ''
}

/**
 * `location` before and after the query of a URL whose path names a data file.
 * A path plainly on disk may hold a `?` or `#`, and in `get?file=x.bam` the
 * query is what names the file, so neither is split.
 */
export function splitQuery(location: string) {
  const onDisk = isLocalPath(location) || /^file:/i.test(location)
  const at = onDisk ? -1 : location.search(/[?#]/)
  const name = fileNameOf(location)
  return at !== -1 &&
    (matchFormat(name) || isGzipName(name) || searchIndexAdapterTypeOf(name))
    ? { base: location.slice(0, at), query: location.slice(at) }
    : { base: location, query: '' }
}

/**
 * The file beside `location` named by appending `suffix`. A URL's query
 * follows the new name as it does the file's: `x.bam?raw=1` has
 * `x.bam.bai?raw=1`.
 */
export function withSuffix(location: string, suffix: string) {
  const { base, query } = splitQuery(location)
  return `${base}${suffix}${query}`
}

/**
 * The flat sidecar `fileName` is of the table's formats (a `.fai`, a `.gzi`, a
 * `.crai`), if it is one.
 */
export function sidecarOf(fileName: string) {
  const lower = fileName.toLowerCase()
  return formats
    .flatMap(f => (f.spec.kind === 'sidecar' ? f.spec.sidecars : []))
    .find(s => lower.endsWith(s.suffix))
}

/** The alias adapter an assembly's `refNameAliases` file `fileName` is read with. */
export function refNameAliasAdapterTypeOf(fileName: string) {
  return (
    refNameAliasFormats.find(f => f.regex.test(fileName))?.adapterType ??
    'RefNameAliasAdapter'
  )
}

/** The search index adapter that reads `fileName`, if any. */
export function searchIndexAdapterTypeOf(fileName: string) {
  return searchIndexFormats.find(f => f.regex.test(fileName))?.adapterType
}

/**
 * The schema of a BED whose extension says what its columns are, by its name in
 * `@gmod/bed`. A broadPeak is a narrowPeak without the last column, the summit.
 */
export function bedSchemaOf(fileName: string) {
  return /\.(narrow|broad)peak(\.b?gz)?$/i.test(fileName)
    ? 'bigNarrowPeak'
    : undefined
}

/** Whether `fileName` says it is gzipped: `.gz`, or `.bgz` as htslib names it. */
export function isGzipName(fileName: string) {
  return gzipSuffix.test(fileName)
}

/** `fileName` with any gzip suffix taken off. */
export function withoutGzipSuffix(fileName: string) {
  return fileName.replace(gzipSuffix, '')
}

/**
 * Whether a file's first data line is instead a row of column names with no
 * `#`: its start column holds no number, nor the `.` of an unplaced end.
 */
export function isBareHeader(line: string, startColumn: number) {
  const start = line.split('\t', startColumn + 1)[startColumn]
  return start !== undefined && start !== '.' && Number.isNaN(Number(start))
}

function matchesRegex(fileName: string, regex: RegExp | RegExp[]) {
  return Array.isArray(regex)
    ? regex.every(r => r.test(fileName))
    : regex.test(fileName)
}

/**
 * The format `fileName` is, or — when `adapterHint` names an adapter type — that
 * adapter's format whatever the filename says. A hint always wins, which is what
 * lets the add-track form open a file the extension alone cannot identify.
 */
export function matchFormat(fileName: string, adapterHint?: string) {
  return adapterHint
    ? formats.find(
        f => 'adapterType' in f.spec && f.spec.adapterType === adapterHint,
      )
    : formats.find(f => f.regex && matchesRegex(fileName, f.regex))
}

function stemOf(entry: FormatEntry, fileName: string) {
  return [entry.regex ?? []].flat().reduce((s, r) => s.replace(r, ''), fileName)
}

/**
 * `fileName` without the extension an `adapterType` entry of the table reads
 * (`sample.bw` → `sample`), its `alsoReads` included (`a.sizes` → `a` for
 * `ChromSizesAdapter`), or undefined for a name no such entry reads.
 */
export function stemFor(fileName: string, adapterType: string) {
  const entries = formats.filter(
    f => 'adapterType' in f.spec && f.spec.adapterType === adapterType,
  )
  const byName = entries.find(f => f.regex && matchesRegex(fileName, f.regex))
  const alsoReads = entries.find(f => f.alsoReads?.test(fileName))?.alsoReads
  return byName
    ? stemOf(byName, fileName)
    : alsoReads
      ? fileName.replace(alsoReads, '')
      : undefined
}

/**
 * Whether the table offers `adapterType` as another reading of `fileName`
 * than its guess (`alsoReads`).
 */
export function tableAlsoReads(adapterType: string, fileName: string) {
  return formats.some(
    f =>
      'adapterType' in f.spec &&
      f.spec.adapterType === adapterType &&
      !!f.alsoReads?.test(fileName),
  )
}

/**
 * How the file `fileName` is read as an assembly's sequence, with the sidecars
 * that adapter reads and the assembly name the file gives (`hg38.fa.gz` →
 * `hg38`), or undefined for a file that carries no genome. GenBank, a track and
 * a genome at once, answers with its `sequence` adapter.
 */
export function sequenceFormatOf(fileName: string) {
  const entry = matchFormat(fileName)
  const reader =
    entry?.sequence ??
    (entry && entry.spec.kind !== 'unsupported' ? entry.spec : undefined)
  return entry?.regex &&
    reader &&
    adapterTypesToTrackTypeMap[reader.adapterType] === 'ReferenceSequenceTrack'
    ? {
        adapterType: reader.adapterType,
        locField: reader.locField,
        sidecars:
          !entry.sequence && entry.spec.kind === 'sidecar'
            ? entry.spec.sidecars
            : [],
        stem: stemOf(entry, fileName),
      }
    : undefined
}

/**
 * The track type to draw `adapterType` with, from its config schema's
 * `#trackType` tag. `fileName` is what distinguishes the formats that share an
 * adapter — a `.bedmethyl.gz` from a plain `.bed.gz` — so pass it when known.
 */
export function trackTypeForAdapter(adapterType: string, fileName?: string) {
  const entry = fileName ? matchFormat(fileName) : undefined
  return entry?.trackType &&
    'adapterType' in entry.spec &&
    entry.spec.adapterType === adapterType
    ? entry.trackType
    : adapterTypesToTrackTypeMap[adapterType]
}
