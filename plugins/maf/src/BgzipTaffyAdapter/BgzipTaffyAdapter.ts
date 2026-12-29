import { openTaf } from '@gmod/taffy'
import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'

import { MafTaiAdapterBase } from '../util/MafTaiAdapterBase.ts'

import type { BgzipTaffyAdapterConfig } from './configSchema.ts'

/**
 * A bgzip-compressed TAF (Taffy Alignment Format) with a `.tai` index.
 *
 * TAF Format: https://github.com/ComparativeGenomicsToolkit/taffy
 */
export default class BgzipTaffyAdapter extends MafTaiAdapterBase<BgzipTaffyAdapterConfig> {
  // Not private: tests read the index off it.
  configure = cachedSetup({
    label: 'Downloading index',
    setup: opts =>
      openTaf(
        this.openArgs(
          this.getConf('tafGzLocation'),
          this.getConf('taiLocation'),
          opts,
        ),
      ),
  })
}
