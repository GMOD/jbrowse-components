import { openMaf } from '@gmod/taffy'
import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'

import { MafTaiAdapterBase } from '../util/MafTaiAdapterBase.ts'

import type { BgzipMafAdapterConfig } from './configSchema.ts'

/**
 * A bgzip-compressed MAF with a Taffy `.tai` index.
 *
 * This is the shape whole-genome multiple alignments are actually published in:
 * HPRC release 2 ships `hprc-v2.1-mc-grch38.full.maf.gz` (53 GB, 464
 * haplotypes) with a sibling `.tai`, and Cactus/taffy write the pair for any
 * HAL export. Nothing else here reads it — `BgzipTaffyAdapter` wants TAF,
 * `MafTabixAdapter` a maf2bed BED, `BigMafAdapter` a bigMaf — so a published
 * alignment had to be converted before it could be looked at.
 *
 * Measured against HPRC's own index, a 10 kb locus resolves to a ~924 KB read
 * out of the 53 GB file.
 */
export default class BgzipMafAdapter extends MafTaiAdapterBase<BgzipMafAdapterConfig> {
  protected configure = cachedSetup({
    label: 'Downloading index',
    setup: opts =>
      openMaf(
        this.openArgs(
          this.getConf('mafGzLocation'),
          this.getConf('taiLocation'),
          opts,
        ),
      ),
  })
}
