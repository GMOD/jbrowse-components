import { DASH, LOWER_BIT, SPACE } from '@jbrowse/core/util/alignedBytes'

import type { AlignmentRecord, MafRow } from '../types.ts'
import type { Feature, Region } from '@jbrowse/core/util'

/** One block's insertion as each sample aligns it, all of one width. */
type InsertionRows = string[]

const DOT = 46 // '.'.charCodeAt(0)

const decoder = new TextDecoder()

/**
 * Worker-side: convert MAF features into per-sample sequence rows aligned to
 * `regions[0]`. With `showAllLetters`, every base is written; without it,
 * matches collapse to `.` and only mismatches show. `includeInsertions` adds
 * the columns where the reference has a gap and one of `samples` has a base.
 *
 * Hot loop: char-codes + ASCII bit math (`code | 0x20` to compare in
 * lowercase) — same trick the renderers use. Per-row output is a Uint8Array
 * decoded once at the end rather than a string[] joined per cell.
 *
 * Also returns `colToGenomePos`: the authoritative display-column → genomic
 * position mapping (`-1` for inserted columns that have no reference base).
 * Rows are laid out in reference-coordinate space here, so this is derived
 * structurally — the consuming widget never has to guess which row is the
 * reference (it may not even be among `samples`).
 */
export interface FastaResult {
  rows: string[]
  colToGenomePos: number[]
}

export function processFeaturesToFasta({
  regions,
  showAllLetters,
  samples,
  features,
  includeInsertions,
}: {
  regions: Region[]
  samples: MafRow[]
  showAllLetters?: boolean
  includeInsertions?: boolean
  features: Iterable<Feature>
}): FastaResult {
  const region = regions[0]!
  const sampleToRowMap = new Map(samples.map((s, i) => [s.name, i]))
  const rlen = region.end - region.start

  // Byte-per-cell rows pre-filled with '-' (DASH). Compared to string[][],
  // writes are a single indexed store and the final decode is one call.
  const outputRowsBytes = samples.map(() => new Uint8Array(rlen).fill(DASH))

  // By reference position relative to the region. Two abutting blocks can both
  // insert at one position, so each holds a list.
  const insertions = new Map<number, InsertionRows[]>()

  for (const feature of features) {
    const leftCoord = feature.get('start')
    const vals = feature.get('alignments') as Record<string, AlignmentRecord>
    const seq = feature.get('seq') as string
    const seqLen = seq.length

    for (const sample in vals) {
      const row = sampleToRowMap.get(sample)
      if (row === undefined) {
        continue
      }
      const alignment = vals[sample]!.seq
      const alignLen = alignment.length
      const rowBytes = outputRowsBytes[row]!
      const len = Math.min(alignLen, seqLen)

      for (let i = 0, o = 0; i < len; i++) {
        const seqCode = seq.charCodeAt(i)
        if (seqCode !== DASH) {
          const alnCode = alignment.charCodeAt(i)
          const pos = leftCoord + o - region.start

          if (pos >= 0 && pos < rlen) {
            if (alnCode === DASH) {
              rowBytes[pos] = DASH
            } else if (alnCode !== SPACE) {
              const lowerAln = alnCode | LOWER_BIT
              rowBytes[pos] =
                !showAllLetters && (seqCode | LOWER_BIT) === lowerAln
                  ? DOT
                  : lowerAln
            }
          }
          o++
        }
      }
    }

    if (includeInsertions) {
      const seqs = samples.map(({ name }) => vals[name]?.seq ?? '')
      let gaps = 0
      for (const { index, 0: run } of seq.matchAll(/-+/g)) {
        const pos = leftCoord + index - gaps - region.start
        gaps += run.length
        if (pos >= 0 && pos <= rlen) {
          const rows = insertionRows(seqs, index, index + run.length)
          if (rows[0]) {
            const atPos = insertions.get(pos) ?? []
            atPos.push(rows)
            insertions.set(pos, atPos)
          }
        }
      }
    }
  }

  return spliceInsertions(
    outputRowsBytes.map(bytes => decoder.decode(bytes)),
    [...insertions].sort(([a], [b]) => a - b),
    region.start,
    rlen,
  )
}

function insertedBase(seq: string, col: number) {
  const code = col < seq.length ? seq.charCodeAt(col) : DASH
  return code === DASH || code === SPACE ? DASH : code | LOWER_BIT
}

/** Block columns `[from, to)` of each row, less those that are a gap in all. */
function insertionRows(seqs: string[], from: number, to: number) {
  const cols: number[] = []
  for (let col = from; col < to; col++) {
    if (seqs.some(seq => insertedBase(seq, col) !== DASH)) {
      cols.push(col)
    }
  }
  return seqs.map(seq =>
    decoder.decode(Uint8Array.from(cols, col => insertedBase(seq, col))),
  )
}

function spliceInsertions(
  referenceRows: string[],
  insertions: [pos: number, atPos: InsertionRows[]][],
  regionStart: number,
  rlen: number,
): FastaResult {
  const rows = referenceRows.map((row, i) => {
    let out = ''
    let last = 0
    for (const [pos, atPos] of insertions) {
      out += row.slice(last, pos)
      for (const inserted of atPos) {
        out += inserted[i]!
      }
      last = pos
    }
    return out + row.slice(last)
  })

  const colToGenomePos: number[] = []
  let last = 0
  const pushReferenceTo = (pos: number) => {
    for (; last < pos; last++) {
      colToGenomePos.push(regionStart + last)
    }
  }
  for (const [pos, atPos] of insertions) {
    pushReferenceTo(pos)
    for (const inserted of atPos) {
      for (let k = 0; k < inserted[0]!.length; k++) {
        colToGenomePos.push(-1)
      }
    }
  }
  pushReferenceTo(rlen)
  return { rows, colToGenomePos }
}
