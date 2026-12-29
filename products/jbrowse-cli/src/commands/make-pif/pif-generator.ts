import { spawn } from 'node:child_process'
import { createReadStream, createWriteStream } from 'node:fs'
import path from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { StringDecoder } from 'node:string_decoder'
import { createGunzip } from 'node:zlib'

import { isGzipName, stemFor } from '@jbrowse/add-track-core'
import {
  coarsenCigar,
  csToCigar,
  flipCigar,
  flipCoarseCigar,
  pafIdentity,
  swapCoarseCigar,
  swapIndelCigar,
} from '@jbrowse/cigar-utils'

import {
  cLocaleEnv,
  describeExit,
  spawnTabSort,
  waitForProcessClose,
} from '../process-utils.ts'

import type { Writable } from 'node:stream'

// Default gap (bp) of the coarse tier's coarse CIGAR: how far a straight line
// across one of its runs may be from the alignment's real path. Indels longer
// than half of it keep their letter; shorter ones fold into the runs. 10kb
// matches the adapter's default coarseBpPerPxThreshold, so at the zoom where the
// tier is served the bound is ~1px and a folded indel was sub-pixel anyway.
export const DEFAULT_COARSE_GAP = 10_000

// What one pass over the PAF observed, for the caller's summary and warnings.
// `samples` collects the PanSN sample prefixes (`sample#…` → `sample`) seen: a
// non-empty set means the input is all-vs-all rather than pairwise, and the
// samples are the assembly names to suggest in the add-track command. `skipped`
// counts rows that were not valid PAF, which would otherwise leave an empty file
// and a success message, and `firstSkipped` is the first of them.
export interface PifStats {
  samples: Set<string>
  // Which pairs of DISTINCT samples the file actually states, order-independent.
  // An "all-vs-all" PAF often is not one — wfmash with a -p threshold drops
  // distant pairs, and a star-topology mapping states only the reference's
  // pairs — and the resulting track draws an empty synteny band for every pair
  // the aligner never emitted, which is indistinguishable from a locus with no
  // homology. Collected on the pass already being made so the command can say so
  // at the moment the file is built, which is the only moment anyone is looking.
  pairs: Set<string>
  rows: number
  // rows that carried an alignment string (cg or cs), which the header reports
  // so a reader knows whether a coarse row without a fold is a bounded single
  // run or an alignment nothing could fold
  cigarRows: number
  skipped: number
  firstSkipped?: string
  // block-length-weighted identity sums per (query, target) contig pair, which
  // the rows carry as `mi:f:` once the pass has seen every row of the pair
  identity: Map<string, Map<string, IdentitySum>>
}

interface IdentitySum {
  idSum: number
  weightSum: number
}

export function newPifStats(): PifStats {
  return {
    samples: new Set(),
    pairs: new Set(),
    rows: 0,
    cigarRows: 0,
    skipped: 0,
    identity: new Map(),
  }
}

// Generation 2 (2026-09) writes `pi:i:`, the input row's index, on every row.
// golden.test.ts pins the bytes one generation writes; ADR-235 states the bump
// rule.
export const PIF_FORMAT_VERSION = 2

/**
 * The one meta line a PIF carries, sorted first by the C-locale sort and kept
 * by tabix as a header. It states the format generation, the tiers
 * written, the coarse tier's accuracy bound (`--coarse`), and whether every
 * input row had a CIGAR — the facts a reader cannot recover from the rows. It
 * states no writer or CLI release, so a new release alone does not change a
 * PIF's bytes (ADR-235).
 */
export function pifHeader(coarseGap: number | undefined, stats: PifStats) {
  const cigars =
    stats.cigarRows === 0
      ? 'none'
      : stats.cigarRows === stats.rows
        ? 'all'
        : 'some'
  const tiers = coarseGap === undefined ? 'fine' : 'fine,coarse'
  const bound = coarseGap === undefined ? '' : `\tcoarse:i:${coarseGap}`
  return `#pif\tversion:i:${PIF_FORMAT_VERSION}\ttiers:Z:${tiers}${bound}\tcigars:Z:${cigars}\n`
}

function panSNSample(refName: string) {
  const i = refName.indexOf('#')
  return i === -1 ? undefined : refName.slice(0, i)
}

function addPanSNPair(stats: PifStats, c1: string, c2: string) {
  const a = panSNSample(c1)
  const b = panSNSample(c2)
  if (a !== undefined) {
    stats.samples.add(a)
  }
  if (b !== undefined) {
    stats.samples.add(b)
  }
  if (a !== undefined && b !== undefined && a !== b) {
    stats.pairs.add(a < b ? `${a}\u0000${b}` : `${b}\u0000${a}`)
  }
}

function tagValue(tags: string[], name: string) {
  return tags.find(tag => tag.startsWith(`${name}:`))?.slice(name.length + 3)
}

function addIdentity(
  stats: PifStats,
  qname: string,
  tname: string,
  [numMatches, blockLen, ...tags]: string[],
) {
  let byTarget = stats.identity.get(qname)
  if (byTarget === undefined) {
    byTarget = new Map()
    stats.identity.set(qname, byTarget)
  }
  let sum = byTarget.get(tname)
  if (sum === undefined) {
    sum = { idSum: 0, weightSum: 0 }
    byTarget.set(tname, sum)
  }
  const len = Number(blockLen)
  const identity = pafIdentity({
    numMatches,
    blockLen,
    de: tagValue(tags, 'de'),
    id: tagValue(tags, 'id'),
  })
  sum.idSum += identity * len
  sum.weightSum += len
}

/**
 * The `mi:f:` tag a row gets: the mean identity of every alignment between its
 * query and target contigs, as the in-memory PAF adapter computes it, so a PIF
 * colors by mean identity the way the PAF it came from does.
 */
function meanIdentityTag(stats: PifStats, line: string) {
  const [indexed = '', , , , , mate = ''] = line.split('\t', 6)
  const own = indexed.slice(1)
  const targetFirst = indexed.startsWith('t') || indexed.startsWith('T')
  const sum = stats.identity
    .get(targetFirst ? mate : own)
    ?.get(targetFirst ? own : mate)
  const mean =
    sum !== undefined && sum.weightSum > 0 ? sum.idSum / sum.weightSum : 0
  return `mi:f:${+mean.toFixed(6)}`
}

/**
 * The sample pairs a complete all-vs-all would state but this file does not.
 * Empty for a pairwise PAF (no PanSN names) and for a genuinely complete file.
 */
export function missingPairs({ samples, pairs }: PifStats) {
  const sorted = [...samples].sort()
  const out: [string, string][] = []
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i]!
      const b = sorted[j]!
      if (!pairs.has(`${a}\u0000${b}`)) {
        out.push([a, b])
      }
    }
  }
  return out
}

// The coarse row's `cr:Z:` value, or nothing when the row has no CIGAR or the
// fold is a single run that closes on the coordinate columns, which then say it
// all. A fold of several runs with no kept indel is still written: a lopsided
// cluster of small indels bends the path by their sum. So is a fold whose walk
// misses the row's own far corner (clipping ops, a hand-made cg, a cs whose
// spans don't add up): the fine tier walks that CIGAR from the start corner
// without checking, and the coarse tier draws the same path only if it walks
// the same fold.
function coarseFold({
  cigar,
  coarseGap,
  ownLen,
  mateLen,
}: {
  cigar: string | undefined
  coarseGap: number
  ownLen: number
  mateLen: number
}) {
  if (cigar === undefined) {
    return undefined
  }
  const coarse = coarsenCigar(cigar, coarseGap)
  const closed = coarse.ownLen === ownLen && coarse.mateLen === mateLen
  return !closed || coarse.gapCount > 0 || coarse.opCount > 1
    ? coarse.ops
    : undefined
}

// A PIF row carries exactly ONE alignment string — `cg:Z:`, in the orientation
// of the perspective it is indexed under. A minimap2 `cs:Z:` is folded into that
// CIGAR and never emitted, for two reasons:
//
//  - `cs` has its own orientation, and reorienting it means reversing op order
//    AND reverse-complementing the spelled-out bases. Keeping an unflipped `cs`
//    beside a flipped `cg` is silently wrong rather than merely lossy:
//    `SyntenyFeature.forEachMismatch` prefers `cs`, so a row from
//    `minimap2 -c --cs` (which emits both tags) drew every indel with reversed
//    sense from the query perspective.
//  - `csToCigar` yields `=`/`X`, so folding a `cs` in is strictly MORE
//    informative than minimap2's own M-style `cg` — which is why `cs` wins when
//    a row carries both. The substituted base letters are the only thing lost;
//    mismatch positions survive as `X`.
//
// Returns the rewritten optional-tag list and where the surviving alignment
// string sits in it (-1 when the row carries none).
function foldCsIntoCg(tags: string[]) {
  const csIdx = tags.findIndex(f => f.startsWith('cs:Z'))
  if (csIdx === -1) {
    return { tags, cigarIdx: tags.findIndex(f => f.startsWith('cg:Z')) }
  }
  const folded = `cg:Z:${csToCigar(tags[csIdx]!.slice(5))}`
  const rewritten = tags.flatMap((f, i) =>
    i === csIdx ? [folded] : f.startsWith('cg:Z') ? [] : [f],
  )
  return { tags: rewritten, cigarIdx: rewritten.indexOf(folded) }
}

function pifRow(fields: (string | number | undefined)[]) {
  return `${fields.join('\t')}\n`
}

const PAF_NO_HIT_TARGET = '*'

const isEmptyTag = (tag: string) => /^[^:]*:[^:]*:$/.test(tag)

const isWholeNumber = (s: string | undefined) =>
  s !== undefined && /^\d+$/.test(s)

function skipLine(stats: PifStats, line: string) {
  stats.skipped++
  stats.firstSkipped ??= line
  return ''
}

function processLine(
  rawLine: string,
  coarseGap: number | undefined,
  stats: PifStats,
): string {
  const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine
  if (line === '' || line.startsWith('#')) {
    return ''
  }
  const parts = line.split('\t')
  // A valid PAF row has 12 mandatory columns; anything shorter (blank, or
  // truncated) would produce NaN coords, so skip it rather than emit garbage.
  if (parts.length < 12) {
    return skipLine(stats, line)
  }
  if (parts[5] === PAF_NO_HIT_TARGET) {
    return ''
  }
  // rest[0]=num_matches, rest[1]=block_len, rest[2]=mapq, rest[3+]=optional tags
  const [c1, l1, s1, e1, strand, c2, l2, s2, e2, ...columns] = parts
  // tabix reads 2e+06 as 2, and a BLAST table also has 12 columns
  if (
    (strand !== '+' && strand !== '-') ||
    ![s1, e1, s2, e2].every(isWholeNumber)
  ) {
    return skipLine(stats, line)
  }
  stats.rows++
  const rest = columns.filter(f => !isEmptyTag(f))
  addPanSNPair(stats, c1!, c2!)

  addIdentity(stats, c1!, c2!, rest)

  // an incoming cr:Z:, pi:i: or mi:f: (a PIF turned back into PAF, or a tool
  // that adopted the tags) is dropped: the coarse tier writes its own fold
  // below, every row of this alignment gets this pass's row index as `pi`, the
  // one id its four rows share across perspectives and tiers, and the sorted
  // rows get this pass's mean identity
  const { tags, cigarIdx } = foldCsIntoCg([
    ...rest.filter(
      f => !f.startsWith('cr:') && !f.startsWith('pi:') && !f.startsWith('mi:'),
    ),
    `pi:i:${stats.rows - 1}`,
  ])
  const cigar = cigarIdx === -1 ? undefined : tags[cigarIdx]!.slice(5)
  if (cigar !== undefined) {
    stats.cigarRows++
  }

  // the t-row keeps the CIGAR as PAF spelled it (target perspective); the q-row
  // re-orients it for the query perspective it is indexed under
  const queryTags =
    cigar === undefined
      ? tags
      : tags.map((f, i) =>
          i === cigarIdx
            ? `cg:Z:${strand === '-' ? flipCigar(cigar) : swapIndelCigar(cigar)}`
            : f,
        )

  const fineRows =
    pifRow([`t${c2}`, l2, s2, e2, strand, c1, l1, s1, e1, ...tags]) +
    pifRow([`q${c1}`, l1, s1, e1, strand, c2, l2, s2, e2, ...queryTags])

  if (coarseGap === undefined) {
    return fineRows
  }

  // the coarse row is the fine row with its CIGAR replaced by the fold and
  // every other column and tag verbatim, so a click and the identity coloring
  // read the same on both tiers
  const coarse = cigarIdx === -1 ? tags : tags.filter((_, i) => i !== cigarIdx)
  // the T row's own axis is the target, as the PAF CIGAR is written; the Q row
  // re-orients it for the query, the way the fine tier's cg is
  const cr = coarseFold({
    cigar,
    coarseGap,
    ownLen: +e2! - +s2!,
    mateLen: +e1! - +s1!,
  })
  const tCr = cr === undefined ? [] : [`cr:Z:${cr}`]
  const qCr =
    cr === undefined
      ? []
      : [`cr:Z:${strand === '-' ? flipCoarseCigar(cr) : swapCoarseCigar(cr)}`]

  return (
    fineRows +
    pifRow([`T${c2}`, l2, s2, e2, strand, c1, l1, s1, e1, ...coarse, ...tCr]) +
    pifRow([`Q${c1}`, l1, s1, e1, strand, c2, l2, s2, e2, ...coarse, ...qCr])
  )
}

function lineTransform(mapLine: (line: string) => string, last = () => '') {
  const decoder = new StringDecoder('utf8')
  let tail = ''
  return new Transform({
    transform(chunk: Buffer, _enc, callback) {
      // only the new text is searched: a CIGAR of tens of MB spans hundreds of
      // chunks, and searching the tail again on each is quadratic
      const text = decoder.write(chunk)
      const lastNl = text.lastIndexOf('\n')
      if (lastNl === -1) {
        tail += text
        callback()
        return
      }
      const lines = tail + text.slice(0, lastNl)
      tail = text.slice(lastNl + 1)
      callback(null, lines.split('\n').filter(Boolean).map(mapLine).join(''))
    },
    flush(callback) {
      const rest = tail + decoder.end()
      callback(null, (rest ? mapLine(rest) : '') + last())
    },
  })
}

// the header goes out last and sorts first: the counts it states are only
// known once every row has been seen, and `#` precedes every tier letter in
// the C locale
function makePifTransform(coarseGap: number | undefined, stats: PifStats) {
  return lineTransform(
    line => processLine(line, coarseGap, stats),
    () => pifHeader(coarseGap, stats),
  )
}

// Between sort and bgzip, since sort emits nothing until it has read the whole
// pass, by which time every pair's identity sum is complete
export function appendMeanIdentity(stats: PifStats) {
  return lineTransform(line =>
    line.startsWith('#')
      ? `${line}\n`
      : `${line}\t${meanIdentityTag(stats, line)}\n`,
  )
}

// resolves to what the pass observed: the PanSN samples (empty for a pairwise
// PAF), so the caller can suggest the right adapter and assembly names, and the
// row/skip counts so it can warn on a file that was not PAF at all
export async function createPIF(
  filename: string | undefined,
  stream: Writable,
  coarseGap?: number,
  stats = newPifStats(),
): Promise<PifStats> {
  const transform = makePifTransform(coarseGap, stats)
  if (filename) {
    const source = createReadStream(filename)
    await (isGzipName(filename)
      ? pipeline(source, createGunzip(), transform, stream)
      : pipeline(source, transform, stream))
  } else {
    await pipeline(process.stdin, transform, stream)
  }
  return stats
}

async function indexWithTabix(outputFile: string, useCsi: boolean) {
  const tabixExit = await waitForProcessClose(
    spawn(
      'tabix',
      [...(useCsi ? ['-C'] : []), '-s1', '-b3', '-e4', '-0', outputFile],
      {
        env: cLocaleEnv(),
        stdio: ['ignore', process.stdout, process.stderr],
      },
    ),
  )
  return tabixExit.code === 0
    ? undefined
    : `tabix exited with ${describeExit(tabixExit)}`
}

// bgzip is the only stage of this pipeline that cannot use more than one core on
// its own: sort parallelizes itself and tabix is I/O bound. 4 is enough to take
// compression off the critical path on the files this command is pointed at
// without claiming a whole machine.
export const DEFAULT_BGZIP_THREADS = 4

// The stages are separate children, not one `sort | bgzip && tabix` shell
// pipeline, because a shell reports only the last stage of a pipeline: a sort
// that died (ENOSPC in TMPDIR) left bgzip a short input and a clean exit, and
// the truncated PIF was renamed into place. Each exit is checked here, and
// tabix runs only once sort and bgzip have both succeeded. `done` resolves to
// what went wrong, or nothing.
export function spawnPifIndexer(
  outputFile: string,
  useCsi: boolean,
  stats: PifStats,
  threads = DEFAULT_BGZIP_THREADS,
) {
  // -s: tabix wants the rows ordered by (refName, start) and by nothing else,
  // so the whole-line comparison a non-stable sort falls back to on a tie is
  // comparing multi-kb CIGARs to pick an order no reader can observe
  const sort = spawnTabSort(3, { stable: true })
  const bgzip = spawn('bgzip', ['-@', `${threads}`], {
    env: cLocaleEnv(),
    stdio: ['pipe', 'pipe', 'inherit'],
  })
  const relay = Promise.all([
    pipeline(sort.stdout, appendMeanIdentity(stats), bgzip.stdin),
    pipeline(bgzip.stdout, createWriteStream(outputFile)),
  ]).then(
    () => undefined,
    (error: unknown) => `the relay through bgzip failed: ${String(error)}`,
  )

  const done = async () => {
    const [sortExit, bgzipExit, relayFailure] = await Promise.all([
      waitForProcessClose(sort),
      waitForProcessClose(bgzip),
      relay,
    ])
    const failedStage = [
      { name: 'sort', exit: sortExit },
      { name: 'bgzip', exit: bgzipExit },
    ].find(({ exit }) => exit.code !== 0)
    const failure = failedStage
      ? `${failedStage.name} exited with ${describeExit(failedStage.exit)}`
      : relayFailure
    return failure ?? indexWithTabix(outputFile, useCsi)
  }
  return { stdin: sort.stdin, done: done() }
}

export function getOutputFilename(
  file: string | undefined,
  out?: string,
): string {
  // strip .paf, .paf.gz or .paf.bgz so a gzipped input doesn't yield input.paf.gz.pif.gz
  const name = path.basename(file || 'output')
  const base = stemFor(name, 'PAFAdapter') ?? name
  return out || `${base}.pif.gz`
}
