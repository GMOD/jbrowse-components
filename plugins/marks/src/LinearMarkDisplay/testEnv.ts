import { getEnv } from '@jbrowse/core/util'
import { layerTables } from '@jbrowse/core/util/featureTransforms'
import { encodeFeatures } from '@jbrowse/core/util/markEncoding'
import { samplesTsvAdapterConfigSchemaFields } from '@jbrowse/core/util/samplesTsv'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import LinearGenomeViewPlugin, {
  linearGenomeViewStateModelFactory,
} from '@jbrowse/plugin-linear-genome-view'
import WigglePlugin from '@jbrowse/plugin-wiggle'

import { configSchemaFactory } from './configSchema.ts'
import { stateModelFactory } from './model.ts'

import type { LinearMarkDisplayModel } from './model.ts'
import type { FeatureTable } from '@jbrowse/core/util/featureTable'
import type { EncodedLayersResult } from '@jbrowse/core/util/markEncoding'
import type { Feature } from '@jbrowse/core/util/simpleFeature'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

export const REGION = {
  refName: 'ctgA',
  start: 0,
  end: 10_000,
  assemblyName: 'volvox',
}

export function createTestEnvironment(
  displayConfig?: Record<string, unknown>,
  regions = [REGION],
  assemblies: {
    extraAssemblyNames?: string[]
    assemblyAliases?: Record<string, string>
  } = {},
  adapterSlots: Record<string, unknown> = {},
) {
  return createDisplayTestEnvironment<LinearMarkDisplayModel>({
    plugins: [new LinearGenomeViewPlugin(), new WigglePlugin()],
    trackType: 'FeatureTrack',
    adapter: {
      name: 'BedAdapter',
      config: { type: 'BedAdapter', ...adapterSlots },
      slots: samplesTsvAdapterConfigSchemaFields,
    },
    displayName: 'LinearMarkDisplay',
    configSchema: () => configSchemaFactory(),
    stateModel: (pm, schema) => stateModelFactory(pm, schema),
    viewModel: linearGenomeViewStateModelFactory,
    displayConfig,
    regions,
    assemblyRegions: regions,
    ...assemblies,
    onViewReady: view => {
      view.showAllRegions()
    },
  })
}

export type TestRegion = typeof REGION & { features?: readonly Feature[] }

/**
 * A display over `regions`, each seeded with what its fetch answered when it
 * names `features`; a region without them stays unfetched.
 */
export function createLoadedDisplay({
  config,
  regions = [REGION],
  assemblies,
}: {
  config?: Record<string, unknown>
  regions?: TestRegion[]
  assemblies?: Parameters<typeof createTestEnvironment>[2]
} = {}) {
  const env = createTestEnvironment(
    config,
    regions.map(({ features: _fetched, ...region }) => region),
    assemblies,
  ).createDisplay()
  regions.forEach(({ features: fetched, ...region }, i) => {
    if (fetched) {
      env.display.setRpcData(i, workerResult(env.display, fetched), region)
    }
  })
  return env
}

export function features(
  records: ({ start: number; end: number } & Record<string, unknown>)[],
): Feature[] {
  return records.map(
    (data, i) =>
      new SimpleFeature({ uniqueId: `f${i}`, refName: 'ctgA', ...data }),
  )
}

/**
 * What the worker answers the display's own request with over `feats`: the
 * shared steps, the facet split and each layer's encode, as
 * `CoreGetEncodedLayers` runs them.
 */
export function workerResult(
  display: Pick<LinearMarkDisplayModel, 'plotRequest'> & IAnyStateTreeNode,
  feats: readonly Feature[] | FeatureTable,
): EncodedLayersResult {
  const { layers, transform, facet } = display.plotRequest()
  const { jexl } = getEnv(display).pluginManager
  const tables = layerTables(
    feats,
    {
      transform,
      facet,
      layers: layers.map(l => ({
        transform: l.transform,
        row: l.encoding.row,
      })),
    },
    jexl,
  )
  return {
    layers: layers.map((request, i) => {
      const { table, row } = tables.layers[i]!
      return encodeFeatures(
        table,
        { ...request.encoding, row },
        request.lanes,
        {
          jexl,
        },
      )
    }),
    facet: tables.sections,
  }
}
