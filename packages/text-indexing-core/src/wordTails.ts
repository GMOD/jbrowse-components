import fs from 'node:fs'
import path from 'node:path'

import { readLines } from './types/common.ts'

// A tail on more records than this is a naming convention rather than a name:
// `as1` ends 2,437 antisense gene symbols in RefSeq hg38, and indexing it would
// answer a search for `as1` with an arbitrary hundred of them. The search box
// lists 100 hits.
const MAX_TAIL_RECORDS = 100

const MIN_TAIL_START = 3

const boundary = /[^\p{L}\p{N}]+/gu
const startsWithName = new RegExp(
  [
    '^(?!\\p{N}+(?:[^\\p{L}\\p{N}]|$))',
    '[\\p{L}\\p{N}]',
    `{${MIN_TAIL_START},}`,
  ].join(''),
  'u',
)

/**
 * The rest of `word` from each punctuation mark on, where what follows the mark
 * reads as a name: `HLA-DRB1-AS1` gives `drb1-as1` and `as1`, and
 * `NM_000059.4` gives nothing, its pieces being too short or all digits. A
 * search matches a word by its prefix, so these are what let `drb1` find
 * `HLA-DRB1`.
 */
export function wordTails(word: string) {
  return [...word.matchAll(boundary)]
    .map(({ index, 0: mark }) => word.slice(index + mark.length).toLowerCase())
    .filter(tail => startsWithName.test(tail))
}

// Tails wait for the end in this many buckets, one of which is in memory at a
// time, and go to disk once a bucket holds SPILL_LENGTH characters
const BUCKETS = 256
const SPILL_LENGTH = 1 << 16

function bucketOf(tail: string) {
  let hash = 0
  for (let i = 0; i < tail.length; i++) {
    hash = (Math.imul(hash, 31) + tail.charCodeAt(i)) >>> 0
  }
  return hash % BUCKETS
}

class TailBucket {
  private pending = ''
  private spilled = false
  private file: string

  constructor(file: string) {
    this.file = file
  }

  async add(record: string, tail: string) {
    this.pending += `${record} ${tail}\n`
    if (this.pending.length > SPILL_LENGTH) {
      await fs.promises.appendFile(this.file, this.pending)
      this.pending = ''
      this.spilled = true
    }
  }

  private async *lines() {
    if (this.spilled) {
      yield* readLines({ file: this.file })
    }
    yield* this.pending.split('\n').filter(Boolean)
  }

  async *rareLines() {
    const rare = new Map<string, string[]>()
    const common = new Set<string>()
    for await (const line of this.lines()) {
      const tail = line.slice(line.indexOf(' ') + 1)
      if (!common.has(tail)) {
        const sharing = rare.get(tail) ?? []
        if (sharing.length < MAX_TAIL_RECORDS) {
          sharing.push(`${line}\n`)
          rare.set(tail, sharing)
        } else {
          rare.delete(tail)
          common.add(tail)
        }
      }
    }
    for (const sharing of rare.values()) {
      yield* sharing
    }
  }
}

/**
 * `lines` as given, followed by a line for each tail few enough records share.
 * A tail is only known to be rare once every record is read, and a VCF of six
 * million Sniffles IDs has twelve million tails, so those that wait past what
 * memory should hold go to files in `spillDir`.
 */
export async function* withWordTails(
  lines: AsyncIterable<string>,
  spillDir: string,
) {
  const buckets = Array.from(
    { length: BUCKETS },
    (_, i) => new TailBucket(path.join(spillDir, `tails-${i}`)),
  )
  for await (const line of lines) {
    yield line
    const [record, ...words] = line.trimEnd().split(' ')
    const own = new Set(words.map(word => word.toLowerCase()))
    for (const tail of new Set(words.flatMap(wordTails))) {
      if (record && !own.has(tail)) {
        await buckets[bucketOf(tail)]!.add(record, tail)
      }
    }
  }
  for (const bucket of buckets) {
    yield* bucket.rareLines()
  }
}
