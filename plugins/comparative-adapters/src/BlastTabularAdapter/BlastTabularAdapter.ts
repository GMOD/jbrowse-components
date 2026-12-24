import { openLocation } from '@jbrowse/core/util/io'

import { PafRecordsAdapter } from '../PAFAdapter/PAFAdapter.ts'
import { loadPafRecords } from '../PAFAdapter/util.ts'
import { collectLines } from '../util.ts'

import type { PAFRecord } from '../PAFAdapter/util.ts'
import type { BlastTabularAdapterConfig } from './configSchema.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'

// BLAST's column names are listed at
// https://www.ncbi.nlm.nih.gov/books/NBK279684/#_appendices_Options_for_the_commandline_a_
const REQUIRED_COLUMNS = new Set([
  'qseqid',
  'sseqid',
  'qstart',
  'qend',
  'sstart',
  'send',
])

// BLAST writes 1-based inclusive coordinates and encodes orientation by
// writing start > end, so each side is normalized to a forward half-open
// interval carrying its own strand, and the record's strand is the product:
// -1 when the two sides disagree, as a PAF states it.
function orientBlastSide(startCol: string, endCol: string) {
  const startPos = Number.parseInt(startCol)
  const endPos = Number.parseInt(endCol)
  const flipped = startPos > endPos
  return {
    start: (flipped ? endPos : startPos) - 1,
    end: flipped ? startPos : endPos,
    strand: flipped ? -1 : 1,
  }
}

const STD_COLUMNS =
  'qaccver saccver pident length mismatch gapopen qstart qend sstart send evalue bitscore'

const COLUMN_ALIASES: Record<string, string> = {
  qaccver: 'qseqid',
  saccver: 'sseqid',
}

function columnNames(columns: string) {
  const names = columns
    .trim()
    .split(/\s+/)
    .flatMap(name => (name === 'std' ? STD_COLUMNS.split(' ') : [name]))
  return [...new Set(names)].map(name => {
    const alias = COLUMN_ALIASES[name]
    return alias && !names.includes(alias) ? alias : name
  })
}

function optionalNumber(value: string | undefined) {
  return value === undefined ? undefined : Number(value)
}

/**
 * A BLAST row as a PAF record. `pident` is carried as `de`, as MashMap's
 * identity column is, `length` as the block length that weighs the mean
 * identity, and `nident` as the matches; `qlen` and `slen`, when the run asked
 * for them, are the contig lengths. Every other column rides along as a tag.
 */
function createBlastLineParser(columns: string) {
  const names = columnNames(columns)
  const column = (name: string) => {
    const index = names.indexOf(name)
    if (index === -1) {
      throw new Error(`Missing required column "${name}"`)
    }
    return index
  }
  const qseqidIndex = column('qseqid')
  const sseqidIndex = column('sseqid')
  const qstartIndex = column('qstart')
  const qendIndex = column('qend')
  const sstartIndex = column('sstart')
  const sendIndex = column('send')
  const tagColumns = names.flatMap((name, index): [string, number][] =>
    REQUIRED_COLUMNS.has(name) ? [] : [[name, index]],
  )
  let warned = false
  return (line: string): PAFRecord | undefined => {
    const comment = line.startsWith('#')
    const row = comment ? [] : line.split('\t')
    const qseqid = row[qseqidIndex]
    const sseqid = row[sseqidIndex]
    const qstart = row[qstartIndex]
    const qend = row[qendIndex]
    const sstart = row[sstartIndex]
    const send = row[sendIndex]
    if (qseqid && sseqid && qstart && qend && sstart && send) {
      const tags: Record<string, string> = {}
      for (const [name, index] of tagColumns) {
        const value = row[index]
        if (value) {
          tags[name] = value
        }
      }
      const query = orientBlastSide(qstart, qend)
      const subject = orientBlastSide(sstart, send)
      const { pident, length, nident, qlen, slen } = tags
      return {
        qname: qseqid,
        qlen: optionalNumber(qlen),
        qstart: query.start,
        qend: query.end,
        tname: sseqid,
        tlen: optionalNumber(slen),
        tstart: subject.start,
        tend: subject.end,
        strand: query.strand * subject.strand,
        extra: {
          ...tags,
          de: pident === undefined ? undefined : 1 - Number(pident) / 100,
          blockLen: optionalNumber(length),
          numMatches: optionalNumber(nident),
        },
      }
    } else {
      if (!comment && !warned) {
        warned = true
        console.warn(
          `Skipping BLAST lines missing a required column, the first: ${line}`,
        )
      }
      return undefined
    }
  }
}

export default class BlastTabularAdapter extends PafRecordsAdapter<BlastTabularAdapterConfig> {
  // tblastx reports a region's forward and reverse frames as separate hits over
  // one interval pair, at different identities, and both belong on screen
  protected override readonly identitySeparatesRecords = true

  async setupPre(opts?: BaseOptions) {
    const parseLine = createBlastLineParser(this.getConf('columns'))
    return loadPafRecords({
      file: openLocation(
        this.getConf('blastTableLocation'),
        this.pluginManager,
      ),
      parse: (buffer, parseOpts) =>
        collectLines({
          buffer,
          label: 'Processing alignments',
          parseLine,
          opts: parseOpts,
        }),
      opts,
    })
  }
}
