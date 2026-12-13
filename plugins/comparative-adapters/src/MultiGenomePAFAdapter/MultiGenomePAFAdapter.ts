import { cachedSetup } from '@jbrowse/core/data_adapters/BaseAdapter'
import { updateStatus } from '@jbrowse/core/util'
import { openLocation } from '@jbrowse/core/util/io'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'

import { ComparativeAdapterBase } from '../ComparativeAdapterBase.ts'
import { loadPafRecords, parsePafBuffer } from '../PAFAdapter/util.ts'
import {
  indexMultiGenomeRecords,
  multiGenomeFeatures,
  multiGenomeHeader,
  multiGenomeRefNames,
} from '../multiGenomeIndex.ts'

import type { MultiGenomePAFAdapterConfig } from './configSchema.ts'
import type { Feature } from '@jbrowse/core/util'
import type { Region } from '@jbrowse/core/util/types'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

export default class MultiGenomePAFAdapter extends ComparativeAdapterBase<MultiGenomePAFAdapterConfig> {
  setup = cachedSetup({
    setup: (opts: ComparativeOptions) => this.setupPre(opts),
  })

  async setupPre(opts?: ComparativeOptions) {
    const records = await loadPafRecords({
      file: openLocation(this.getConf('pafLocation'), this.pluginManager),
      parse: parsePafBuffer,
      opts,
    })
    return updateStatus('Indexing alignments', opts?.statusCallback, () => ({
      records,
      multiGenome: indexMultiGenomeRecords(records),
    }))
  }

  async getHeader(opts?: ComparativeOptions) {
    const { records } = await this.setup(opts)
    return multiGenomeHeader(this.config, records)
  }

  async getRefNames(opts: ComparativeOptions = {}) {
    const { multiGenome } = await this.setup(opts)
    return multiGenomeRefNames(this.config, multiGenome, opts)
  }

  getFeatures(query: Region, opts: ComparativeOptions = {}) {
    return ObservableCreate<Feature>(async observer => {
      const { records, multiGenome } = await this.setup(opts)
      await multiGenomeFeatures({
        conf: this.config,
        records,
        multiGenome,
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
