// Blocks as plain objects, for tests that assert on a parse: what a reader
// hands the sink, reassembled through `MafFeatureSink`.
import { readMafBlocks } from '../BgzipMafAdapter/mafParsing.ts'
import { readTafBlock, readTafSlice } from '../BgzipTaffyAdapter/tafParsing.ts'
import { MafFeatureSink } from './mafFeatureSink.ts'
import { MafStanzaReader } from './mafStanzaReader.ts'

import type { AlignmentBlock } from '../BgzipTaffyAdapter/tafParsing.ts'
import type MafFeature from '../MafFeature.ts'
import type { AlignmentRecord, EmptyRecord } from '../types.ts'
import type { MafAdapterBase } from './MafAdapterBase.ts'
import type { SourceResolver } from './parseAssemblyName.ts'
import type { Region } from '@jbrowse/core/util'

export interface ParsedBlock {
  uniqueId: string
  refSrc: string
  refSampleId: string | undefined
  start: number
  end: number
  seq: string
  alignments: Record<string, AlignmentRecord>
  empties: Record<string, EmptyRecord>
}

export function readerOf(resolve: SourceResolver) {
  return new MafStanzaReader({ resolve, reportUnmatched: () => {} })
}

/** Collect what `read` emits, with each block's reference source token. */
export function collectBlocks(
  read: (sink: MafFeatureSink, keep: (refSrc: string) => boolean) => void,
): ParsedBlock[] {
  const refSrcs: string[] = []
  const features: MafFeature[] = []
  const sink = new MafFeatureSink('', f => {
    features.push(f)
  })
  read(sink, refSrc => {
    refSrcs.push(refSrc)
    return true
  })
  sink.finish()
  return features.map((f, i) => ({
    uniqueId: f.id(),
    refSrc: refSrcs[i]!,
    refSampleId: f.get('refSampleId') as string | undefined,
    start: f.get('start'),
    end: f.get('end'),
    seq: f.get('seq'),
    alignments: f.get('alignments'),
    empties: f.get('empties'),
  }))
}

/** The blocks of a bgzip MAF slice. */
export function mafBlocksOf(text: string, resolve: SourceResolver) {
  const reader = readerOf(resolve)
  return collectBlocks((sink, keep) => {
    readMafBlocks(text, offset => `${offset}`, reader, sink, keep)
  })
}

/** A finalized TAF block, or undefined where it has no rows or columns. */
export function tafBlockOf(block: AlignmentBlock, resolve: SourceResolver) {
  const reader = readerOf(resolve)
  return collectBlocks((sink, keep) => {
    const [reference] = block.rows
    if (reference && keep(reference.sequenceName)) {
      readTafBlock(block, reader, sink, 'block')
    }
  })[0]
}

/** The blocks of a decoded TAF slice, every one kept. */
export function tafSliceBlocksOf(
  bytes: Uint8Array,
  runLengthEncodeBases: boolean,
  resolve: SourceResolver,
) {
  const reader = readerOf(resolve)
  return collectBlocks((sink, keep) => {
    readTafSlice(
      {
        text: new TextDecoder().decode(bytes),
        blockIdAt: offset => `${offset}`,
      },
      runLengthEncodeBases,
      reader,
      sink,
      keep,
      () => false,
    )
  })
}

/**
 * The ids of the blocks `adapter.readBlocks` hands its sink, and what the read
 * rejected with. `abort` says when its signal aborts: `before` the read, or
 * `atUnzip`, as the slice's download phase closes — after the download's own
 * check, with only the unzip's await left before the synchronous parse.
 */
export async function readUnderAbort(
  adapter: MafAdapterBase,
  query: Region,
  abort?: 'before' | 'atUnzip',
) {
  const controller = new AbortController()
  if (abort === 'before') {
    controller.abort()
  }
  let downloading = false
  const ids: string[] = []
  const sink = new MafFeatureSink(query.refName, f => {
    ids.push(f.id())
  })
  const error = await adapter
    .readBlocks(query, sink, {
      signal: controller.signal,
      statusCallback: status => {
        if (status === 'Downloading alignments') {
          downloading = true
        } else if (downloading && abort === 'atUnzip') {
          controller.abort()
        }
      },
    })
    .then(
      () => undefined,
      (e: unknown) => e,
    )
  sink.finish()
  return { ids, error }
}
