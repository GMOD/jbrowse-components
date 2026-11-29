import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import { linearGenomeViewStateModelFactory } from '@jbrowse/plugin-linear-genome-view'

import configSchemaF from './configSchema.ts'
import stateModelFactory from './model.ts'

import type { HicDataResult } from '../RenderHicDataRPC/types.ts'
import type { LinearHicDisplayModel } from './model.ts'
import type { Region } from '@jbrowse/core/util'
import type { TestAdapterSpec } from '@jbrowse/display-test-utils'

// The shared display harness wired for the Hi-C display. HiC's whole fetch chain
// hangs off a one-shot `CoreGetInfo`, so its failure behavior is only reachable
// with a display that actually attaches — a bare `stateModel.create()` runs no
// `afterAttach` and reaches no containing view.
export function createTestEnvironment({
  adapter,
  assemblyRegions,
  displayConfig,
}: {
  adapter?: TestAdapterSpec
  assemblyRegions?: Region[]
  displayConfig?: Record<string, unknown>
} = {}) {
  return createDisplayTestEnvironment<LinearHicDisplayModel>({
    adapter,
    assemblyRegions,
    trackType: 'HicTrack',
    displayName: 'LinearHicDisplay',
    configSchema: () => configSchemaF(),
    stateModel: (_pm, schema) => stateModelFactory(schema),
    viewModel: linearGenomeViewStateModelFactory,
    assemblyEnd: 10_000_000,
    displayConfig,
  })
}

// A display stood up from data: `config` is the display's config as a user
// writes it and `region` is what the fetch of the displayed region answered.
export function createLoadedDisplay({
  config,
  region,
}: {
  config?: Record<string, unknown>
  region?: HicDataResult
} = {}) {
  const created = createTestEnvironment({
    displayConfig: config,
  }).createDisplay()
  if (region) {
    created.display.setRpcData(region)
  }
  return created
}
