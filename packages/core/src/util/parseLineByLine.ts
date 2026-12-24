import { IntervalTree } from './IntervalTree.ts'
import { createProgressReporter } from './progress.ts'
import { shorten2 } from './stringUtils.ts'

import type { StatusCallback } from './progress.ts'

// Re-exported rather than redeclared: it was a structurally identical copy, so
// it type-checked against the real one right up until one of them changed.
export type { StatusCallback }
export type LineCallback = (
  line: string,
  lineIndex: number,
) => boolean | undefined

/** A record keyed by refName with no prototype, so a refName like `constructor` is just a key. */
export function refNameRecord<T>() {
  return Object.create(null) as Record<string, T>
}

// whole words, so a `track1` contig is data
const UCSC_DIRECTIVE_REGEXP = /^(?:browser|track)(?:\s|$)/

/** Whether a line is one of BED's `track` and `browser` lines. */
export function isUcscDirective(line: string) {
  return UCSC_DIRECTIVE_REGEXP.test(line)
}

/**
 * Whether a file's first data line is instead a row of column names with no
 * `#`: its start column holds no number, nor the `.` of an unplaced end.
 */
export function isBareHeader(line: string, startColumn: number) {
  const start = line.split('\t', startColumn + 1)[startColumn]
  return start !== undefined && start !== '.' && Number.isNaN(Number(start))
}

/**
 * Scan a tab-delimited genomic flat file (GFF3, GTF, BED, …), grouping
 * feature lines by reference name (the `refColumn`th tab-delimited column,
 * the first by default). Stops at an embedded FASTA section (`>`). The
 * header is the `#` lines ahead of the first feature line, as tabix reads it, so
 * a GFF3's `###` after every gene is not in it. `skipUcscDirectives` drops
 * BED's `track` and `browser` lines, which are neither header nor data. Given
 * a `startColumn`, a bare row of column names ahead of the data joins the
 * header, as `tabix -S 1` has it. Throws on data lines none of which has a tab.
 */
export function groupLinesByRef(
  buffer: Uint8Array,
  statusCallback?: StatusCallback,
  {
    refColumn = 0,
    skipUcscDirectives = false,
    startColumn,
  }: {
    refColumn?: number
    skipUcscDirectives?: boolean
    startColumn?: number
  } = {},
): { headerLines: string[]; linesByRef: Record<string, string[]> } {
  const headerLines: string[] = []
  const linesByRef = refNameRecord<string[]>()
  let inHeader = true
  const untabbedLines: string[] = []
  parseLineByLine(
    buffer,
    line => {
      if (line.startsWith('#')) {
        if (inHeader) {
          headerLines.push(line)
        }
      } else if (line.startsWith('>')) {
        return false
      } else if (!skipUcscDirectives || !isUcscDirective(line)) {
        // a line with no tab has no coordinate columns either, so it cannot be
        // a feature line; keying it by its own text would publish it through
        // getRefNames as a phantom refName
        const tab = line.indexOf('\t')
        if (tab === -1) {
          if (untabbedLines.length === 0) {
            untabbedLines.push(line)
          }
        } else {
          const refName =
            refColumn === 0
              ? line.slice(0, tab)
              : line.split('\t', refColumn + 1)[refColumn]
          if (refName !== undefined) {
            if (
              inHeader &&
              startColumn !== undefined &&
              isBareHeader(line, startColumn)
            ) {
              headerLines.push(line)
            } else {
              ;(linesByRef[refName] ??= []).push(line)
            }
            inHeader = false
          }
        }
      }
      return true
    },
    statusCallback,
  )
  const [untabbedLine] = untabbedLines
  if (untabbedLine !== undefined && Object.keys(linesByRef).length === 0) {
    throw new Error(
      `This file must be tab-separated, and no data line in it has a tab. The first reads "${shorten2(untabbedLine)}"`,
    )
  }
  return { headerLines, linesByRef }
}

/**
 * Build a `refName -> lazy IntervalTree` map from feature lines grouped by ref
 * (the output of {@link groupLinesByRef}). Each ref's lines are parsed and
 * indexed into an interval tree on first access, then the raw lines are
 * released. Shared scaffolding for the plain-text GFF3 and GTF adapters, which
 * differ only in how they parse a ref's lines into features.
 */
export function makeFeatureIntervalTreeMap<
  T extends { start: number; end: number },
>(
  linesByRef: Record<string, string[]>,
  parse: (lines: string[], refName: string) => T[],
  parsingStatusMessage: string,
) {
  const cache = new Map<string, IntervalTree<T>>()
  const factories =
    refNameRecord<(statusCallback?: StatusCallback) => IntervalTree<T>>()
  for (const [refName, refLines] of Object.entries(linesByRef)) {
    let lines: string[] | null = refLines
    factories[refName] = (statusCallback?: StatusCallback) => {
      const cached = cache.get(refName)
      if (cached) {
        return cached
      } else {
        statusCallback?.(parsingStatusMessage)
        const intervalTree = new IntervalTree<T>()
        try {
          for (const feature of parse(lines!, refName)) {
            intervalTree.insert([feature.start, feature.end], feature)
          }
        } finally {
          // a status fan-out keeps a slot's last word, which would leave
          // the region reading as still parsing
          statusCallback?.('')
        }
        lines = null
        cache.set(refName, intervalTree)
        return intervalTree
      }
    }
  }
  return factories
}

// Decode window. Deliberately small: the win over per-line decoding is in
// amortizing the per-call cost, which is already gone by a few KB, and a small
// window keeps the decoded string in cache and the extra memory bounded. A
// whole-buffer decode measured no faster and has two failure modes this avoids
// — it doubles peak memory, and V8 caps a string at ~512MB, which a large
// uncompressed GFF3 can exceed.
const DECODE_CHUNK_SIZE = 64 * 1024

const NEWLINE = 10

/**
 * End of the decode chunk starting at `start`: the nominal window extended
 * *forward* to just past the next newline, so a chunk never ends mid-line and
 * therefore never ends mid-character either (a newline byte cannot occur inside
 * a UTF-8 multi-byte sequence, whose continuation bytes are all >= 0x80). That
 * is what lets each chunk be decoded independently, without `{stream: true}`.
 *
 * Extending forward rather than trimming back to the previous newline matters
 * for a line longer than the window: trimming back has no newline to find and
 * would either split the line or stall, while extending simply makes one
 * oversized chunk and moves on.
 */
function chunkBoundary(buffer: Uint8Array, start: number) {
  const nominal = start + DECODE_CHUNK_SIZE
  if (nominal >= buffer.length) {
    return buffer.length
  }
  const nl = buffer.indexOf(NEWLINE, nominal)
  return nl === -1 ? buffer.length : nl + 1
}

/**
 * Parse buffer line by line, calling a callback for each line
 * @param buffer - The buffer to parse
 * @param lineCallback - Callback function called for each line. Return false to stop parsing.
 * @param statusCallback - Progress channel, or `undefined` for none. A required
 *   parameter with a nullable value rather than an optional one, so a caller
 *   states which it means; `undefined` is the value the rest of this module's
 *   contract is built on ("no channel, skip the bookkeeping"), and it used to
 *   default to `() => {}`, which says the opposite.
 * @param opts - `label` names the phase on the progress bar (a multi-phase
 *   adapter wants "Processing alignments", not another "Loading" indistinguishable from
 *   the download that preceded it); `signal` is read on every line, but the
 *   parse never yields, so it sees only an abort that landed before it began.
 */
export function parseLineByLine(
  buffer: Uint8Array,
  lineCallback: LineCallback,
  statusCallback: StatusCallback | undefined,
  opts: { label?: string; signal?: AbortSignal } = {},
) {
  const { label = 'Loading', signal } = opts
  const decoder = new TextDecoder('utf8')
  const report = createProgressReporter({
    label,
    total: buffer.length,
    statusCallback,
    signal,
  })
  let chunkStart = 0
  let i = 0
  let stopped = false

  try {
    while (chunkStart < buffer.length) {
      const chunkEnd = chunkBoundary(buffer, chunkStart)
      // One decode per chunk rather than one per line. TextDecoder.decode costs
      // roughly a microsecond per call regardless of length, which a per-line
      // decode pays once per line: ~100ms of a 12MB/157k-line GFF3 was this
      // call alone, and the cost scales with line *count*, so the files that
      // suffer most are the dense ones. Slicing the decoded chunk instead is
      // ~4x faster over the same bytes.
      const text = decoder.decode(buffer.subarray(chunkStart, chunkEnd))

      let p = 0
      while (p < text.length) {
        const n = text.indexOf('\n', p)
        // the final chunk of a file with no trailing newline ends without one
        const lineEnd = n === -1 ? text.length : n
        const line = text.slice(p, lineEnd).trim()

        if (line) {
          const shouldContinue = lineCallback(line, i)
          if (shouldContinue === false) {
            stopped = true
            break
          }
        }

        i++
        // Chunk-granular position: interpolating within the chunk would mean
        // converting a UTF-16 offset back to a byte offset, and at 64KB the bar
        // already moves in sub-percent steps.
        report(chunkStart)

        p = lineEnd + 1
      }
      if (stopped) {
        break
      }
      chunkStart = chunkEnd
    }
  } finally {
    // Cleared in a finally: on the happy path so the finished parse's last
    // percentage doesn't sit on screen through whatever unlabelled phase runs
    // next, and on a throw (or a cancel) so it doesn't sit under the error.
    statusCallback?.('')
  }
}
