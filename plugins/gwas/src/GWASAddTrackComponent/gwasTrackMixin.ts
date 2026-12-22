import { isUriLocation } from '@jbrowse/core/util/types'

import {
  DEFAULT_SCORE_COLUMN,
  DEFAULT_SCORE_TRANSFORM,
} from '../GWASAdapter/configSchema.ts'
import { LD_MARKS } from '../LinearManhattanDisplay/ldPlot.ts'
import {
  buildLdAdapterConfig,
  isTabixLocation,
  needsExplicitIndex,
} from './ldAdapterConfig.ts'

import type { FileLocation } from '@jbrowse/core/util/types'

/** The GWAS fields of the add-track form. */
export interface GwasForm {
  scoreColumn: string
  scoreTransform: string
  ldLocation?: FileLocation
  ldIndexLocation?: FileLocation
}

export const INITIAL_GWAS_FORM: GwasForm = {
  scoreColumn: DEFAULT_SCORE_COLUMN,
  scoreTransform: DEFAULT_SCORE_TRANSFORM,
}

/**
 * What picking an LD file changes: another file drops the index picked for the
 * last one, while the same URL read through another account keeps it.
 */
export function ldFilePick(
  ldLocation: FileLocation,
  last?: FileLocation,
): Partial<GwasForm> {
  return last &&
    isUriLocation(ldLocation) &&
    isUriLocation(last) &&
    ldLocation.uri === last.uri
    ? { ldLocation }
    : { ldLocation, ldIndexLocation: undefined }
}

/** A bgzipped LD file uploaded with no index beside it to find. */
export function ldIndexMissing({ ldLocation, ldIndexLocation }: GwasForm) {
  return (
    !!ldLocation &&
    !ldIndexLocation &&
    isTabixLocation(ldLocation) &&
    needsExplicitIndex(ldLocation)
  )
}

/**
 * What the GWAS fields add to the track config: the score fields away from
 * their defaults, and with an LD file, its sub-adapter and a plot colored by
 * r² to the index SNP. An LD file still missing its index adds neither.
 */
export function gwasTrackMixin(form: GwasForm) {
  const { scoreColumn, scoreTransform, ldLocation, ldIndexLocation } = form
  const ld = ldLocation && !ldIndexMissing(form) ? ldLocation : undefined
  return {
    adapter: {
      ...(scoreColumn === DEFAULT_SCORE_COLUMN ? {} : { scoreColumn }),
      ...(scoreTransform === DEFAULT_SCORE_TRANSFORM ? {} : { scoreTransform }),
      ...(ld ? { ldAdapter: buildLdAdapterConfig(ld, ldIndexLocation) } : {}),
    },
    ...(ld ? { displayDefaults: { marks: LD_MARKS } } : {}),
  }
}
