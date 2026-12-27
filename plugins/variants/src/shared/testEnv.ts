import { createDisplayTestEnvironment as createSharedEnvironment } from '@jbrowse/display-test-utils'
import { linearGenomeViewStateModelFactory } from '@jbrowse/plugin-linear-genome-view'

import type { AnyConfigurationSchemaType } from '@jbrowse/core/configuration'
import type { IAnyModelType } from '@jbrowse/mobx-state-tree'

// The shared display harness wired for the variant display family. Each display
// wraps this with its own factories and instance type (LDDisplay/testEnv.ts,
// LinearVariantDisplay/testEnv.ts) — the geometry getters they
// test (viewTransform, connectorLineCoords, columnGeometry) all read the
// containing view, so a bare `stateModel.create()` can't reach them.
//
// Takes a built `configSchema` and `stateModel` rather than the factories,
// because each caller builds its own pair before handing them over.
export function createDisplayTestEnvironment<T>({
  displayName,
  configSchema,
  stateModel,
  extraDisplays = [],
  trackType = 'VariantTrack',
  displayConfig,
  extraAssemblyNames,
}: {
  displayName: string
  configSchema: AnyConfigurationSchemaType
  stateModel: IAnyModelType
  /** Further display types on the track, for a display-type-switch test. */
  extraDisplays?: {
    displayName: string
    configSchema: AnyConfigurationSchemaType
    stateModel: IAnyModelType
  }[]
  // The track the display hangs off. Defaults to the family's own; the LD
  // display reads a pre-computed file and so sits on `LDTrack`.
  trackType?: string
  // Display config slots, for the ones with no setter (`domain`).
  displayConfig?: Record<string, unknown>
  // Genomes a view can show beside the track's `volvox`.
  extraAssemblyNames?: string[]
}) {
  return createSharedEnvironment<T>({
    trackType,
    displayName,
    configSchema: () => configSchema,
    stateModel: () => stateModel,
    extraDisplays: extraDisplays.map(d => ({
      displayName: d.displayName,
      configSchema: () => d.configSchema,
      stateModel: () => d.stateModel,
    })),
    viewModel: linearGenomeViewStateModelFactory,
    assemblyEnd: 10_000_000,
    displayConfig,
    extraAssemblyNames,
  })
}
