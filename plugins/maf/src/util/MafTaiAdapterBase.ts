import { checkAbortSignal } from '@jbrowse/core/util/aborting'

import { MafAdapterBase } from './MafAdapterBase.ts'
import { makeRefNameFilter } from './taiIndex.ts'
import { readTaiSlice, taiRegionByteSize } from './taiSlice.ts'

import type { MafAdapterConfigModel } from './mafAdapterConfigSchemaFields.ts'
import type { MafBlockSink } from './mafBlockSink.ts'
import type {
  KeepBlock,
  MafStanzaReader,
  PastQuery,
} from './mafStanzaReader.ts'
import type { TaiIndex, TaiSlice } from './taiSlice.ts'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { FileLocation, Region } from '@jbrowse/core/util'

/** The blocks a read of a slice wants, and where it may stop. */
export interface SliceRead {
  keep: KeepBlock
  pastQuery: PastQuery
}

/**
 * A bgzip file with a taffy `.tai` index. The index describes bgzf virtual
 * offsets against reference coordinates and does not care which text format
 * sits inside, so the parse is all that differs between `BgzipMafAdapter` and
 * `BgzipTaffyAdapter`.
 */
export abstract class MafTaiAdapterBase<
  CONF extends MafAdapterConfigModel = MafAdapterConfigModel,
  SETUP extends TaiIndex = TaiIndex,
> extends MafAdapterBase<CONF> {
  protected abstract configure: (opts?: BaseOptions) => Promise<SETUP>

  /** The bgzip file the `.tai` indexes. */
  protected abstract dataLocation(): FileLocation

  /** The slice's blocks through `reader` into `sink`, those `keep` wants. */
  protected abstract readSlice(
    slice: TaiSlice,
    setup: SETUP,
    reader: MafStanzaReader,
    sink: MafBlockSink,
    read: SliceRead,
  ): void

  async getRefNames(opts?: BaseOptions) {
    const { index } = await this.configure(opts)
    return [...index.keys()]
  }

  async getRegionByteSize(regions: Region[], opts?: BaseOptions) {
    return taiRegionByteSize(await this.configure(opts), regions)
  }

  /**
   * Overlapping the query span is not enough to keep a block: the read runs
   * past the chromosome's end by design, and a block of the next chromosome can
   * overlap numerically.
   */
  override async readBlocks(
    query: Region,
    sink: MafBlockSink,
    opts?: BaseOptions,
  ) {
    const { statusCallback, signal } = opts ?? {}
    const setup = await this.configure(opts)
    const reader = await this.stanzaReader(opts)
    const onQueriedRefName = makeRefNameFilter(
      query.refName,
      await this.sampleIds(opts),
    )
    const slice = await readTaiSlice({
      index: setup.index,
      refName: query.refName,
      start: query.start,
      end: query.end,
      location: this.dataLocation(),
      pluginManager: this.pluginManager,
      statusCallback,
      signal,
    })
    // The unzip is the slice's last await, and the parse below is synchronous:
    // this is the last point a cancel can be heard (ADR-122).
    checkAbortSignal(signal)
    if (!slice) {
      return
    }
    this.readSlice(slice, setup, reader, sink, {
      keep: (refSrc, start, end) =>
        blockOverlaps(start, end, query) && onQueriedRefName(refSrc),
      pastQuery: (refSrc, start) =>
        start >= query.end && onQueriedRefName(refSrc),
    })
    reader.reportUnmatched(sink)
  }
}

/**
 * A block overlaps the query. A block spanning no reference base, a TAF run of
 * insertion columns, sits at one interbase position; the region starting there
 * keeps it, so a seam between two regions hands it to exactly one.
 */
export function blockOverlaps(
  start: number,
  end: number,
  query: { start: number; end: number },
) {
  return (
    (start === end ? start >= query.start : end > query.start) &&
    start < query.end
  )
}
