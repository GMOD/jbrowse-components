import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import {
  fileNameOf,
  indexTypeNamedBy,
  indexWriterOf,
  isGzipName,
  isIndexFileName,
  matchFormat,
  stemFor,
  tableAlsoReads,
  withoutGzipSuffix,
} from '@jbrowse/add-track-core'
import { refNameAliasAdapterType } from '@jbrowse/core/assemblyManager/expandAssemblyConfigShorthand'
import { isCsiLocation } from '@jbrowse/core/configuration'
import { loadErrorHint } from '@jbrowse/core/ui/loadErrorHint'
import { classifyFilename } from '@jbrowse/core/util/assemblyConfigUtils'
import { expandLooseSearchIndex } from '@jbrowse/core/util/expandLooseSearchIndex'
import { getFileName } from '@jbrowse/core/util/tracks'

import { sequenceAssembly } from '../../../../packages/launch-args/src/fileInput.ts'
import { isTabixLocation } from '../../../../plugins/gwas/src/GWASAddTrackComponent/ldAdapterConfig.ts'
import { detectFileType } from '../../../../plugins/spreadsheet-view/src/SpreadsheetView/ImportWizard.ts'
import { densityFormat } from '../../../jbrowse-cli/src/commands/make-density/density-generator.ts'
import { getOutputFilename } from '../../../jbrowse-cli/src/commands/make-pif/pif-generator.ts'

// ADR-077: every site outside @jbrowse/add-track-core that recognised a file
// by its name now asks the format table. Each predicate below is the old
// copy, as it stood before the convergence, beside the call that replaced it,
// run over every file name in the repo's test data, demo configs and website
// specs. A name they disagree on fails unless an `intended` class names it
// with its reason, and a class no name exercises fails as stale.

const repoRoot = path.resolve(__dirname, '../../../..')

function gitFiles(...patterns: string[]) {
  return execFileSync('git', ['ls-files', '--', ...patterns], {
    cwd: repoRoot,
    encoding: 'utf8',
  })
    .split('\n')
    .filter(Boolean)
}

function locationStrings(value: unknown): string[] {
  return typeof value === 'string'
    ? [value]
    : Array.isArray(value)
      ? value.flatMap(locationStrings)
      : typeof value === 'object' && value !== null
        ? Object.entries(value).flatMap(([key, v]) =>
            (key === 'uri' || key === 'localPath') && typeof v === 'string'
              ? [v]
              : typeof v === 'object'
                ? locationStrings(v)
                : [],
          )
        : []
}

const quotedName = /['"`]([^'"`\s$]+\.[A-Za-z][\w.]*(?:[?#][^'"`\s]*)?)['"`]/g

function specNames(file: string) {
  const text = fs.readFileSync(path.join(repoRoot, file), 'utf8')
  return file.endsWith('.json')
    ? locationStrings(JSON.parse(text))
    : [...text.matchAll(quotedName)].map(m => m[1]!)
}

// names that exercise each intended difference, where the corpus has none
const witnesses = [
  'calls.vcf.bgz',
  'peaks.bed.bgz',
  'sample.bedmethyl.gz',
  'sample.narrowPeak',
  'reads.sam.gz',
  'sv.bedpe.bgz',
  'aln.paf.bgz',
  'K562.star_fusion.tsv',
  'star-fusion/out.txt',
  'foo.star-fusion',
  'https://x.test/hg38_assembly_report.txt?download=1',
  'https://x.test/genes.ix?v=2',
  'https://x.test/genes.gz?v=2',
  'https://x.test/sample.bw?sig=1',
  'https://x.test/genes.gff3.gz?sig=1',
  'https://x.test/sv.bedpe?sig=1',
  'genome.fa.fai',
  'genome.fa.gz.gzi',
  'g.walks.gz.idx',
  'TABLE.LD.GZ',
  'hs1.sizes',
]

const corpus = [
  ...new Set([
    ...gitFiles('test_data', '**/test_data/**'),
    ...gitFiles('demos/**.json', 'website/scripts/specs/**').flatMap(specNames),
    ...witnesses,
  ]),
]

const uri = (name: string) => ({
  uri: name,
  locationType: 'UriLocation' as const,
})

function urlPath(location: string) {
  return /^[a-z][\w+.-]*:\/\//i.test(location)
    ? new URL(location).pathname
    : location
}

function densityKind(file: string) {
  try {
    return densityFormat(file)
  } catch (e) {
    return String(e).includes('alignment file') ? 'alignment' : 'unknown'
  }
}

const adapterOf = (name: string) => {
  const spec = matchFormat(fileNameOf(name))?.spec
  return spec && 'adapterType' in spec ? spec.adapterType : undefined
}

const bgz = /\.bgz$/i
const hasQuery = (name: string) => /^[a-z][\w+.-]*:\/\/[^?#]*[?#]/i.test(name)

interface Intended {
  reason: string
  when: (name: string, predicate: Predicate) => boolean
}

interface Predicate {
  old: (name: string) => unknown
  now: (name: string) => unknown
  intended?: Intended[]
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

const queryStripped: Intended = {
  reason:
    "the table matches a URL's basename, so a query string no longer hides the extension",
  when: (name, { old, now }) =>
    hasQuery(name) && same(now(name), old(name.split(/[?#]/, 1)[0]!)),
}

const predicates: Record<string, Predicate> = {
  'make-density parser': {
    old: file => {
      const hit = [
        { regex: /\.gff3?(\.b?gz)?$/i, format: 'gff3' },
        { regex: /\.gtf(\.b?gz)?$/i, format: 'gtf' },
        { regex: /\.vcf(\.b?gz)?$/i, format: 'vcf' },
        { regex: /\.bed(\.b?gz)?$/i, format: 'bed' },
      ].find(f => f.regex.test(file))
      return hit
        ? hit.format
        : /\.(bam|cram|sam)$/i.test(file)
          ? 'alignment'
          : 'unknown'
    },
    now: densityKind,
    intended: [
      {
        reason: 'a bedMethyl is the BED BedTabixAdapter reads it as',
        when: name => /\.bedmethyl\.b?gz$/i.test(name),
      },
      {
        reason: "a peak caller's file is the BED BedAdapter reads it as",
        when: name => /\.(narrow|broad)peak(\.b?gz)?$/i.test(name),
      },
      {
        reason: 'a gzipped SAM is an alignment file the table knows',
        when: name => /\.sam\.gz$/i.test(name),
      },
      queryStripped,
    ],
  },
  'make-density output name': {
    old: file => file.replace(/\.b?gz$/i, ''),
    now: withoutGzipSuffix,
  },
  'spreadsheet importer file type': {
    old: name => {
      const fileTypes = ['VCF', 'BED', 'BEDPE', 'STAR-Fusion']
      const p = name.split(/[?#]/)[0]!
      const match = new RegExp(
        String.raw`\.(${fileTypes.join('|')})(\.gz)?$`,
        'i',
      )
        .exec(p)?.[1]
        ?.toLowerCase()
      const byExtension = match
        ? fileTypes.find(t => t.toLowerCase() === match)
        : undefined
      return byExtension === undefined &&
        /star[-_]?fusion|fusion_predictions/i.test(p)
        ? 'STAR-Fusion'
        : byExtension
    },
    now: detectFileType,
    intended: [
      {
        reason: 'a `.bgz` is as gzipped as a `.gz`, which htslib names it',
        when: name => bgz.test(name),
      },
      {
        reason: 'a BCF opens as the VCF it holds',
        when: name => /\.bcf$/i.test(name),
      },
      {
        reason: "a peak caller's file is a BED with extra columns",
        when: name => /\.(narrow|broad)peak(\.b?gz)?$/i.test(name),
      },
      {
        reason:
          "STAR-Fusion writes a `.tsv`, and the tool's name above the file, or as a made-up extension, says nothing about it",
        when: name =>
          /star[-_]?fusion|fusion_predictions/i.test(name) &&
          !/(star[-_]?fusion|fusion_predictions)[^/]*\.tsv(\.gz)?$/i.test(name),
      },
    ],
  },
  'assembly form sidecar role': {
    old: name =>
      /\.fai$/i.test(name) ? 'fai' : /\.gzi$/i.test(name) ? 'gzi' : 'other',
    now: name => {
      const role = classifyFilename(name)
      return role === 'fai' || role === 'gzi' ? role : 'other'
    },
  },
  isCsiLocation: {
    old: name => /\.csi$/i.test(name.split(/[?#]/)[0]!),
    now: name => isCsiLocation(uri(name)),
  },
  'SplitVcfTabixAdapter index type': {
    old: name => {
      const bare = name.split(/[?#]/)[0]!
      return /\.csi$/i.test(bare)
        ? 'CSI'
        : /\.tbi$/i.test(bare)
          ? 'TBI'
          : 'fallback'
    },
    now: name => {
      const named = indexTypeNamedBy(fileNameOf(name))
      return named === 'TBI' || named === 'CSI' ? named : 'fallback'
    },
  },
  'refNameAliases adapter': {
    old: name =>
      /(sequence_report\.tsv|_assembly_report\.txt)(\.gz)?$/i.test(name)
        ? 'NcbiSequenceReportAliasAdapter'
        : 'RefNameAliasAdapter',
    now: refNameAliasAdapterType,
    intended: [queryStripped],
  },
  'search index shorthand': {
    old: name => /\.ix$/i.test(name.split(/[?#]/)[0]!),
    now: name => {
      const out = expandLooseSearchIndex(name)
      return (
        typeof out === 'object' &&
        out !== null &&
        'type' in out &&
        out.type === 'TrixTextSearchAdapter'
      )
    },
  },
  'load error hint names an index': {
    old: name => /\.(bai|csi|tbi|crai|fai|gzi)(?:[?#]|$)/i.test(name),
    now: name =>
      !!loadErrorHint(`HTTP 404 fetching ${name} bytes 0-65535`)?.startsWith(
        'The index',
      ),
  },
  'inflater prefetch': {
    old: name => /\.gz($|[?#])/.test(name),
    now: name => isGzipName(fileNameOf(name)),
    intended: [
      {
        reason: 'a `.bgz` is as gzipped as a `.gz`, which htslib names it',
        when: name => bgz.test(name),
      },
      {
        reason: 'an upper-case `.GZ` is gzipped too',
        when: name => name.endsWith('.GZ'),
      },
    ],
  },
  'tables cache counts an index': {
    old: name => /\.(bai|csi|crai|tbi)$/i.test(name.replace(/[?#].*$/, '')),
    now: name => isIndexFileName(fileNameOf(name)),
    intended: [
      {
        reason:
          'a `.fai` or `.gzi` read whole is an index, held at an index’s bytes, not a parsed file’s',
        when: name => /\.(fai|gzi)$/i.test(name),
      },
    ],
  },
  'launch-args tabix': {
    old: file => /\.b?gz$/i.test(file),
    now: file => isGzipName(fileNameOf(file)),
    intended: [queryStripped],
  },
  'launch-args assembly name': {
    old: file => fileNameOf(file).replace(/\.(chrom\.)?sizes$/i, ''),
    now: file => sequenceAssembly({ type: 'ChromSizesAdapter' }, file).name,
  },
  'text indexer gunzip': {
    old: location => /\.b?gz$/i.test(urlPath(location)),
    now: location => isGzipName(fileNameOf(urlPath(location))),
  },
  'GWAS LD form tabix': {
    old: name => /\.b?gz$/.test(getFileName(uri(name))),
    now: name => isTabixLocation(uri(name)),
    intended: [
      {
        reason: 'an upper-case `.GZ` is gzipped too',
        when: name => name.endsWith('.GZ'),
      },
    ],
  },
  'jbrowse-img batch BEDPE sites': {
    old: name => /\.bedpe(\.b?gz)?$/i.test(name),
    now: name => adapterOf(name) === 'BedpeAdapter',
    intended: [queryStripped],
  },
  'jb.addTrack bigWig stem': {
    old: location =>
      /^(.+)\.(bw|bigwig)$/i.exec(
        location.split(/[/\\]/).pop() ?? location,
      )?.[1],
    now: location => stemFor(fileNameOf(location), 'BigWigAdapter'),
    intended: [queryStripped],
  },
  'make-pif gunzip': {
    old: file => /\.b?gz$/i.test(file),
    now: isGzipName,
  },
  'make-pif output name': {
    old: file =>
      `${path.basename(file).replace(/\.paf(\.b?gz)?$/i, '')}.pif.gz`,
    now: file => getOutputFilename(file),
  },
  'add-track missing index writer': {
    old: file =>
      (
        [
          [/\.(bai|crai)$/i, 'samtools index'],
          [/\.(fai|gzi)$/i, 'samtools faidx'],
          [/\.(tbi|csi)$/i, 'tabix'],
        ] as const
      ).find(([re]) => re.test(file))?.[1],
    now: indexWriterOf,
    intended: [
      {
        reason: 'tabix cannot index a BCF, whose `.csi` bcftools writes',
        when: name => /\.bcf\.csi$/i.test(name),
      },
    ],
  },
  'selection pairs an index': {
    old: name => {
      const lower = name.toLowerCase()
      return (
        ['.bai', '.crai', '.tbi', '.fai', '.gzi', '.csi', '.idx'].some(s =>
          lower.endsWith(s),
        ) && !matchFormat(name)
      )
    },
    now: name => isIndexFileName(name, ['.idx']),
  },
  ...Object.fromEntries(
    Object.entries({
      MCScanBlocksAdapter: /\.blocks$/i,
      BlastTabularAdapter: /\.(tsv|tab|blast|out)(\.gz)?$/i,
      GWASAdapter: /\.(bed|tsv)\.b?gz$/i,
    }).map(([adapterType, regex]) => [
      `${adapterType} alsoReads`,
      {
        old: (name: string) => regex.test(fileNameOf(name)),
        now: (name: string) => tableAlsoReads(adapterType, fileNameOf(name)),
        intended: [],
      },
    ]),
  ),
  'BEDPE table entry': {
    old: name => /\.bedpe(\.gz)?$/i.test(fileNameOf(name)),
    now: name => adapterOf(name) === 'BedpeAdapter',
    intended: [
      {
        reason: 'BedpeAdapter reads a `.bgz` by its bytes as it does a `.gz`',
        when: name => bgz.test(name),
      },
    ],
  },
  'PAF table entry': {
    old: name => /\.paf(\.gz)?$/i.test(fileNameOf(name)),
    now: name => adapterOf(name) === 'PAFAdapter',
    intended: [
      {
        reason: 'PAFAdapter reads a `.bgz` by its bytes as it does a `.gz`',
        when: name => bgz.test(name),
      },
    ],
  },
  'STAR-Fusion table entry': {
    old: name =>
      /(star-?fusion|fusion_predictions)/i.test(fileNameOf(name)) &&
      /\.tsv(\.gz)?$/i.test(fileNameOf(name)),
    now: name => adapterOf(name) === 'StarFusionAdapter',
    intended: [
      {
        reason: 'STAR-Fusion output is spelt `star_fusion` too',
        when: name => /star_fusion/i.test(name),
      },
    ],
  },
}

test('the corpus holds the repo’s test data, demo and spec names', () => {
  expect(corpus.length).toBeGreaterThan(500)
  expect(corpus).toContain(
    'https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz',
  )
})

describe.each(Object.entries(predicates))('%s', (_, predicate) => {
  const differences = corpus.filter(
    name => !same(predicate.old(name), predicate.now(name)),
  )
  const intended = predicate.intended ?? []

  test('agrees with the old copy except where a difference is intended', () => {
    expect(
      differences
        .filter(name => !intended.some(i => i.when(name, predicate)))
        .map(name => ({
          name,
          old: predicate.old(name),
          now: predicate.now(name),
        })),
    ).toEqual([])
  })

  test('every intended difference is exercised', () => {
    expect(
      intended
        .filter(i => !differences.some(name => i.when(name, predicate)))
        .map(i => i.reason),
    ).toEqual([])
  })
})
