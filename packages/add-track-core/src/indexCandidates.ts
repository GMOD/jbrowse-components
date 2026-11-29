import { fileNameOf, formats, matchFormat } from './formats.ts'

import type { AdapterSpec } from './formats.ts'

/**
 * Every conventional spelling of an index file, for the docs that describe this
 * behavior — the prose form of the list {@link indexCandidateNames} builds.
 */
export const indexSpellings = [
  {
    name: '`<file>.tbi`, `<file>.bai`, `<file>.crai`, `<file>.fai`',
    writtenBy: 'samtools, tabix',
  },
  {
    name: '`<file>.csi`',
    writtenBy: 'htslib, for a reference over 512 Mb and on request at any size',
  },
  {
    name: '`reads.bai` beside `reads.bam`',
    writtenBy: 'Picard, GATK',
  },
]

// Per-suffix because the alternatives are: a `.crai` has no CSI form, and
// stripping the extension off `calls.vcf.gz` would name `calls.vcf.tbi`, which
// nothing writes. A `.fai`/`.gzi` has neither and so is absent here.
const ALTERNATE_SPELLINGS: Record<
  string,
  { csi?: boolean; stripped?: boolean }
> = {
  '.bai': { csi: true, stripped: true },
  '.crai': { stripped: true },
  '.tbi': { csi: true },
}

/**
 * The names a sidecar with this suffix might be under beside `location`, best
 * guess first — the conventional one, then htslib's `.csi`, then the stripped
 * form Picard and GATK write.
 *
 * The guard on the stripped spelling is load-bearing: `replace` hands back the
 * subject unchanged when the pattern does not match, so a name carrying no
 * extension at all would offer the data file as its own index.
 */
export function sidecarCandidateNames(
  location: string,
  suffix: string,
): [string, ...string[]] {
  const { csi, stripped } = ALTERNATE_SPELLINGS[suffix] ?? {}
  const strippedName = location.replace(/\.[^./\\]+$/, suffix)
  return [
    `${location}${suffix}`,
    ...(csi ? [`${location}.csi`] : []),
    ...(stripped && strippedName !== location ? [strippedName] : []),
  ]
}

/**
 * The suffix of the sidecar an "index file" field fills for this format: the
 * nested index of BAM and the tabix formats, or the `fromIndex` sidecar of CRAM
 * and FASTA. Undefined for a format that takes no index.
 */
export function indexSuffixOf(spec: AdapterSpec | undefined) {
  return spec?.kind === 'indexed'
    ? spec.suffix
    : spec?.kind === 'sidecar'
      ? spec.sidecars.find(s => s.fromIndex)?.suffix
      : undefined
}

function sidecarSuffixesOf(spec: AdapterSpec | undefined) {
  return spec?.kind === 'indexed'
    ? [spec.suffix]
    : spec?.kind === 'sidecar'
      ? spec.sidecars.map(s => s.suffix)
      : []
}

// `.idx` indexes formats only a plugin reads, such as a graph's walks file
const indexFileSuffixes = [
  ...new Set([
    ...formats.flatMap(f => sidecarSuffixesOf(f.spec)),
    '.csi',
    '.idx',
  ]),
]

// a name the table matches is a data file whatever its suffix, so a `.vcf.idx`
// reaches its `unsupported` entry rather than pairing
function isIndexFile(name: string) {
  const lower = name.toLowerCase()
  return indexFileSuffixes.some(s => lower.endsWith(s)) && !matchFormat(name)
}

/**
 * The index filenames worth looking for beside `fileName`, best guess first,
 * from its format's entry in the table.
 *
 * One data file has several names its index might carry, and picking only the
 * first left everyone else with a missing-file error naming a path they never
 * wrote. Empty for a file type that carries no sibling index (BigWig, BigBed,
 * hic, a plain `.paf.gz`), which is how a caller knows not to go looking. A
 * bgzipped file the table does not list (a GWAS `.tsv.gz`, a format only a
 * plugin reads) is taken for tabix.
 */
export function indexCandidateNames(fileName: string): string[] {
  const name = fileNameOf(fileName)
  const format = matchFormat(name)
  const suffix = format
    ? indexSuffixOf(format.spec)
    : /\.b?gz$/i.test(name)
      ? '.tbi'
      : undefined
  return suffix ? sidecarCandidateNames(fileName, suffix) : []
}

// The names a selection may hold a data file's index under, best first, from
// the index suffixes its format takes. More lenient than the names worth
// probing for, since asking a selection costs nothing: the stripped spelling
// for every suffix, and for a file the table has no format for, any index
// suffix appended to its own name, which names it outright. The format's other
// sidecars (a `.fa.gz`'s `.gzi`), and a tabix index beside a bgzipped format
// that reads none (a `.bedpe.gz`'s `.tbi`), travel with it without being its
// index.
function selectionNames(dataName: string) {
  const spec = matchFormat(fileNameOf(dataName))?.spec
  const suffix = indexSuffixOf(spec)
  const suffixes = suffix
    ? [suffix, ...(ALTERNATE_SPELLINGS[suffix]?.csi ? ['.csi'] : [])]
    : []
  const stem = dataName.replace(/\.[^./\\]+$/, '')
  const companions = [
    ...sidecarSuffixesOf(spec).filter(s => s !== suffix),
    ...(spec && !suffix && /\.b?gz$/i.test(dataName) ? ['.tbi', '.csi'] : []),
  ].map(s => `${dataName}${s}`)
  return {
    index: [
      ...suffixes.map(s => `${dataName}${s}`),
      ...(stem === dataName ? [] : suffixes.map(s => `${stem}${s}`)),
      ...(spec ? [] : indexFileSuffixes.map(s => `${dataName}${s}`)),
    ],
    companions,
  }
}

/**
 * A selection of files split into its data files, each beside the index among
 * them that names it (`reads.bam` with `reads.bam.bai` or `reads.bai`,
 * `genome.fa` with `genome.fa.fai`), and the index files no data file there
 * could have taken. A second sidecar of a format that reads two (the `.gzi`
 * beside a `.fa.gz` and its `.fai`) is neither: its data file is present, and
 * every adapter needing it derives it from the data file's own location.
 *
 * `nameOf` is what pairs: a bare filename, or a path where same-named files in
 * different folders must stay apart. It is compared without regard to case.
 */
export function pairSelection<T>(
  files: readonly T[],
  nameOf: (file: T) => string,
) {
  const lower = (file: T) => nameOf(file).toLowerCase()
  const isIndex = (file: T) => isIndexFile(fileNameOf(nameOf(file)))
  const indexes = files.filter(isIndex)
  const taken = new Set<T>()
  const take = (names: string[]) => {
    const found = names
      .map(name => indexes.find(f => !taken.has(f) && lower(f) === name))
      .find(f => f !== undefined)
    if (found) {
      taken.add(found)
    }
    return found
  }
  const data = files.filter(f => !isIndex(f))
  const named = data.map(f => ({ data: f, names: selectionNames(lower(f)) }))
  const claimable = new Set(
    named.flatMap(({ names }) => [...names.index, ...names.companions]),
  )
  return {
    pairs: named.map(({ data, names }) => ({ data, index: take(names.index) })),
    orphanIndexes: indexes.filter(f => !claimable.has(lower(f))),
  }
}

/**
 * A file picker's selection as one entry per track: each data file beside its
 * index ({@link pairSelection}). An index no data file there could have taken
 * comes back as a data file of its own, so a caller guessing a track per entry
 * fails on it rather than dropping it unannounced.
 */
export function pairIndexFiles<T extends { name: string }>(
  files: readonly T[],
): { data: T; index?: T }[] {
  const { pairs, orphanIndexes } = pairSelection(files, f => f.name)
  return [...pairs, ...orphanIndexes.map(data => ({ data }))]
}

/**
 * The index spelling a location implies: htslib writes `.csi` in place of a
 * `.bai` or a `.tbi` for a reference over 512 Mb, and on request at any size.
 */
export function resolveIndexType(
  indexName: string | undefined,
  fallback: 'BAI' | 'TBI',
) {
  return indexName?.toUpperCase().endsWith('CSI') ? 'CSI' : fallback
}
