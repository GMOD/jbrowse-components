import { dosageMatrixOf } from './getGenotypeMatrix.ts'
import { phasedMatrixOf } from './getPhasedGenotypeMatrix.ts'
import { prepareMatrixWalk } from './matrixWalk.ts'

import type { MatrixWalk, MatrixWalkArgs } from './matrixWalk.ts'
import type { GetGenotypeMatrixArgs } from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'

// The one place that decides which matrix a rendering mode wants: one row per
// haplotype in phased mode, one row per sample otherwise.
export async function buildGenotypeMatrix({
  pluginManager,
  args,
}: {
  pluginManager: PluginManager
  args: MatrixWalkArgs
}) {
  return genotypeMatrixOf(
    await prepareMatrixWalk({ pluginManager, args }),
    args,
  )
}

/** {@link buildGenotypeMatrix} over the features `walk` already holds. */
export function genotypeMatrixOf(
  walk: MatrixWalk,
  {
    sources,
    rowsField,
    samplePloidy,
  }: Pick<GetGenotypeMatrixArgs, 'sources' | 'rowsField' | 'samplePloidy'>,
) {
  return rowsField === 'haplotype' && samplePloidy
    ? phasedMatrixOf(walk, sources, samplePloidy)
    : dosageMatrixOf(walk, sources)
}
