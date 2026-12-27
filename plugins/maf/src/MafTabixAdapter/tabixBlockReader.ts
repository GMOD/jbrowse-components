import { revcom } from '@jbrowse/core/util'
import { DASH } from '@jbrowse/core/util/alignedBytes'

import {
  makeSourceResolver,
  matchSampleId,
  parseAssemblyAndRefName,
} from '../util/parseAssemblyName.ts'
import { otherStrandStart } from '../util/parseStrand.ts'
import { RecordSlots } from '../util/recordSlots.ts'

import type { MafBlockSink } from '../util/mafBlockSink.ts'
import type { ParsedAssemblyName } from '../util/parseAssemblyName.ts'
import type { RecordKey } from '../util/recordSlots.ts'

interface Token {
  /** undefined for a source the sample set leaves out */
  key: RecordKey | undefined
  srcRefName: string
  /**
   * how well the source names the reference, 0 for not at all; `read` gives 1
   * to a first entry that does not
   */
  refRank: number
}

const ZERO = 48
const PLUS = 43

// `parseInt(text.slice(from, to), 10)` without the slice where the field is a
// plain run of digits.
function parseDecimal(text: string, from: number, to: number) {
  const n = to - from
  if (n > 0 && n <= 15) {
    let value = 0
    for (let i = from; i < to; i++) {
      const d = text.charCodeAt(i) - ZERO
      if (d < 0 || d > 9) {
        return Number.parseInt(text.slice(from, to), 10)
      }
      value = value * 10 + d
    }
    return value
  }
  return Number.parseInt(text.slice(from, to), 10)
}

function isStrand(code: number) {
  return code === PLUS || code === DASH
}

/**
 * How surely `source` is a sequence of the genome `id`: 2 where `id` is the
 * genome it splits to, or a longer dotted name than the split can see. 1 where
 * `id` is only a prefix of that genome (`hg38` of `hg38#0`) and the sample set
 * leaves the source out, else 0: `Species1.2` is not `Species1`.
 */
function genomeRank(
  id: string | undefined,
  source: string,
  row: ParsedAssemblyName | undefined,
) {
  if (!id || !matchSampleId(source, new Set([id]))) {
    return 0
  }
  const { assemblyName } = row ?? parseAssemblyAndRefName(source)
  return id.length >= assemblyName.length ? 2 : row ? 0 : 1
}

/**
 * The MAF-tabix alignment column into a {@link MafBlockSink}, each sequence a
 * range of the column. An entry is `sample.chr:start:size:strand:srcSize:seq`,
 * every field inside the entry and the sequence non-empty, else it is
 * skipped; the sequence runs to the entry's end. The reference is the entry
 * naming `refSample` best, else the queried assembly, else the column's first
 * entry, read before the sample filter so a reference the filter drops still
 * positions the block and names no row.
 */
export class MafTabixBlockReader {
  private resolver
  private tokens = new Map<string, Token>()
  private lastName: string[] = []
  private lastToken: Token[] = []
  private rows = new RecordSlots()

  private from: number[] = []
  private to: number[] = []
  private srcRefName: string[] = []
  private srcStart: number[] = []
  private size: number[] = []
  private strand: number[] = []
  private srcSize: number[] = []

  private refSample: string | undefined
  private queryAssemblyName: string | undefined

  constructor(
    sampleIds: Set<string> | undefined,
    refSample: string | undefined,
    queryAssemblyName: string | undefined,
  ) {
    this.resolver = makeSourceResolver(sampleIds)
    this.refSample = refSample
    this.queryAssemblyName = queryAssemblyName
  }

  private token(name: string) {
    let token = this.tokens.get(name)
    if (token === undefined) {
      const parsed = this.resolver.resolve(name)
      const asRefSample = genomeRank(this.refSample, name, parsed)
      const asQueried = genomeRank(this.queryAssemblyName, name, parsed)
      token = {
        key: parsed?.assemblyName
          ? this.rows.key(parsed.assemblyName)
          : undefined,
        srcRefName: parsed?.refName ?? '',
        refRank: asRefSample ? asRefSample + 3 : asQueried && asQueried + 1,
      }
      this.tokens.set(name, token)
    }
    return token
  }

  // Blocks name their species in the same order, so the entry at the same
  // place as last block's usually has the same name, which a compare in place
  // confirms without a slice or a hash.
  private tokenAt(k: number, text: string, from: number, c0: number) {
    const last = this.lastName[k]
    if (
      last !== undefined &&
      last.length === c0 - from &&
      text.startsWith(last, from)
    ) {
      return this.lastToken[k]!
    }
    const name = text.slice(from, c0)
    const token = this.token(name)
    this.lastName[k] = name
    this.lastToken[k] = token
    return token
  }

  read(
    sink: MafBlockSink,
    id: string,
    start: number,
    end: number,
    text: string,
  ) {
    const rows = this.rows
    rows.startBlock()
    let refRank = 0
    let refFrom = 0
    let refTo = 0
    let refStrand = 1
    let refSlot = -1
    for (let from = 0, k = 0, l = text.length; from < l; k++) {
      let to = text.indexOf(',', from)
      if (to === -1) {
        to = l
      }
      let c0 = text.indexOf(':', from)
      let c1 = c0 === -1 ? -1 : text.indexOf(':', c0 + 1)
      let c2 = c1 === -1 ? -1 : text.indexOf(':', c1 + 1)
      let c3 = c2 === -1 ? -1 : text.indexOf(':', c2 + 1)
      let c4 = c3 === -1 ? -1 : text.indexOf(':', c3 + 1)
      if (
        c4 !== -1 &&
        c4 < to &&
        (c3 !== c2 + 2 || !isStrand(text.charCodeAt(c2 + 1)))
      ) {
        c4 = text.lastIndexOf(':', to - 1)
        c3 = text.lastIndexOf(':', c4 - 1)
        c2 = text.lastIndexOf(':', c3 - 1)
        c1 = text.lastIndexOf(':', c2 - 1)
        c0 = text.lastIndexOf(':', c1 - 1)
      }
      if (
        c0 !== -1 &&
        c0 < to &&
        c0 !== from &&
        c4 !== -1 &&
        c4 < to &&
        c4 + 1 !== to
      ) {
        const token = this.tokenAt(k, text, from, c0)
        const strand = text.charCodeAt(c2 + 1) === DASH ? -1 : 1
        let slot = -1
        if (token.key) {
          slot = rows.slot(rows.freeKey(token.key))
          this.from[slot] = c4 + 1
          this.to[slot] = to
          this.srcRefName[slot] = token.srcRefName
          this.srcStart[slot] = parseDecimal(text, c0 + 1, c1)
          this.size[slot] = parseDecimal(text, c1 + 1, c2)
          this.strand[slot] = strand
          this.srcSize[slot] = parseDecimal(text, c3 + 1, c4)
        }
        const rank = token.refRank || (from === 0 ? 1 : 0)
        if (rank > refRank) {
          refRank = rank
          refFrom = c4 + 1
          refTo = to
          refStrand = strand
          refSlot = slot
        }
      }
      from = to + 1
    }

    const refSampleId = refSlot === -1 ? undefined : rows.nameAt(refSlot)
    // maf2bed places the block at the reference row's forward coordinates
    // and keeps its text as written, so a `-` reference turns the whole block
    // over here.
    if (refStrand === -1) {
      this.emitFlipped(sink, id, start, end, text, refFrom, refTo, refSampleId)
      return
    }
    sink.startBlock(id, start, end, text, refFrom, refTo, refSampleId)
    const order = rows.order()
    for (let j = 0; j < rows.count; j++) {
      const slot = order[j]!
      sink.addRow(
        rows.nameAt(slot),
        text,
        this.from[slot]!,
        this.to[slot]!,
        this.srcRefName[slot]!,
        this.srcStart[slot]!,
        this.strand[slot]!,
        this.srcSize[slot]!,
        undefined,
      )
    }
  }

  private emitFlipped(
    sink: MafBlockSink,
    id: string,
    start: number,
    end: number,
    text: string,
    refFrom: number,
    refTo: number,
    refSampleId: string | undefined,
  ) {
    const { rows } = this
    const ref = revcom(text.slice(refFrom, refTo))
    sink.startBlock(id, start, end, ref, 0, ref.length, refSampleId)
    const order = rows.order()
    for (let j = 0; j < rows.count; j++) {
      const slot = order[j]!
      const from = this.from[slot]!
      const to = this.to[slot]!
      const seq = revcom(text.slice(from, to))
      const srcSize = this.srcSize[slot]!
      sink.addRow(
        rows.nameAt(slot),
        seq,
        0,
        seq.length,
        this.srcRefName[slot]!,
        otherStrandStart(srcSize, this.srcStart[slot]!, this.size[slot]!),
        -this.strand[slot]!,
        srcSize,
        undefined,
      )
    }
  }

  reportUnmatched(sink: MafBlockSink) {
    this.resolver.reportUnmatched(sink)
  }
}
