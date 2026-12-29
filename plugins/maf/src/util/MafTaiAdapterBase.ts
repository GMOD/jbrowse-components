import { updateStatus } from '@jbrowse/core/util'
import { checkAbortSignal } from '@jbrowse/core/util/aborting'
import { openLocation } from '@jbrowse/core/util/io'

import { MafAdapterBase } from './MafAdapterBase.ts'

import type { MafAdapterConfigModel } from './mafAdapterConfigSchemaFields.ts'
import type { MafBlockSink, OpenArgs, TaiFile } from '@gmod/taffy'
import type { BaseOptions } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { FileLocation, Region } from '@jbrowse/core/util'

/** A bgzip file with a taffy `.tai` index, which `configure` opens. */
export abstract class MafTaiAdapterBase<
  CONF extends MafAdapterConfigModel = MafAdapterConfigModel,
> extends MafAdapterBase<CONF> {
  protected abstract configure: (opts?: BaseOptions) => Promise<TaiFile>

  /** What `openMaf` and `openTaf` take. */
  protected openArgs(
    location: FileLocation,
    taiLocation: FileLocation,
    opts: BaseOptions,
  ): OpenArgs {
    return {
      filehandle: openLocation(location, this.pluginManager),
      taiFilehandle: openLocation(taiLocation, this.pluginManager),
      sampleIds: this.sampleIds(opts),
      signal: opts.signal,
    }
  }

  async getRefNames(opts?: BaseOptions) {
    return (await this.configure(opts)).getRefNames()
  }

  async getRegionByteSize(regions: Region[], opts?: BaseOptions) {
    return (await this.configure(opts)).estimatedBytes(regions)
  }

  override async readBlocks(
    query: Region,
    sink: MafBlockSink,
    opts?: BaseOptions,
  ) {
    const { statusCallback, signal } = opts ?? {}
    const file = await this.configure(opts)
    const slice = await updateStatus(
      'Downloading alignments',
      statusCallback,
      () => file.readSlice(query, { signal }),
      signal,
    )
    // The parse is synchronous, so this is the last point a cancel can be heard
    // (ADR-122).
    checkAbortSignal(signal)
    if (slice) {
      file.parseSlice(slice, query, sink)
    }
  }
}
