import type { ReducedModel } from './clusterModelTypes.ts'
import type { Region } from '@jbrowse/core/util'

/**
 * The genotype matrix's arguments over `regions`: the rows on screen and
 * the sites the display keeps.
 */
export function genotypeMatrixArgs(model: ReducedModel, regions: Region[]) {
  return {
    regions,
    sources: model.shownRows,
    siteFilter: model.siteFilter,
    filters: model.filters,
    adapterConfig: model.adapterConfig,
    rowsField: model.rowsField,
    samplePloidy: model.samplePloidy,
  }
}
