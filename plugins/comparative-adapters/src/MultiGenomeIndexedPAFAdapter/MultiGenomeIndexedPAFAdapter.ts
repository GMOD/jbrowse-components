import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { ComparativeAdapterBase } from '../ComparativeAdapterBase.ts'
import { PifFile } from '../PifFile.ts'
import {
  indexPifSeqids,
  pifMultiGenomeHeader,
  pifMultiGenomeRefNames,
  readPifMultiGenomeFeatures,
} from '../pifMultiGenome.ts'

import type { MultiGenomeIndexedPAFAdapterConfig } from './configSchema.ts'
import type { Feature } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

export default class MultiGenomeIndexedPAFAdapter extends ComparativeAdapterBase<MultiGenomeIndexedPAFAdapterConfig> {
  private pif = new PifFile(this.config, this.pluginManager)

  freeResources() {
    this.pif.clearChunkCache()
  }

  private seqIndex = cachedSetup({
    setup: async opts => indexPifSeqids(await this.pif.refSeqNames(opts)),
  })

  getHeader(opts?: ComparativeOptions) {
    return pifMultiGenomeHeader(this.config, this.pif, opts)
  }

  async getRefNames(opts: ComparativeOptions = {}) {
    return opts.assemblyName === undefined
      ? []
      : pifMultiGenomeRefNames(
          this.config,
          await this.seqIndex(opts),
          opts.assemblyName,
        )
  }

  getFeatures(query: Region, opts: ComparativeOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      await readPifMultiGenomeFeatures({
        conf: this.config,
        pif: this.pif,
        seqIndex: await this.seqIndex(opts),
        query,
        opts,
        emit: feature => {
          observer.next(feature)
        },
      })
      observer.complete()
    })
  }
}
