import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import LinearGenomeViewPlugin, {
  linearGenomeViewStateModelFactory,
} from '@jbrowse/plugin-linear-genome-view'

import { configSchemaFactory } from './configSchemaFactory.ts'
import { stateModelFactory } from './stateModelFactory.ts'

import type { LinearManhattanDisplayModel } from './stateModelFactory.ts'

// Two displayed regions, because the behaviours worth testing here are about
// what happens across a multi-region load — the LD auto-index has to survive a
// partially-arrived batch.
const REGIONS = ['ctgA', 'ctgB'].map(refName => ({
  refName,
  start: 0,
  end: 10_000,
  assemblyName: 'volvox',
}))

const LD_ADAPTER = {
  ldAdapter: { type: 'PlinkLDAdapter', uri: 'https://example.com/x.ld' },
}

/**
 * The shared display harness wired for the Manhattan display.
 *
 * `marks` is an environment option rather than a `createDisplay` one because
 * it is config, and the fetch autorun runs on the leading edge: config written
 * after the display attaches is a *user changing the plot*, which
 * legitimately costs a refetch. A session restoring an LD-colored track has
 * its marks before `afterAttach`, so the harness must too, or every LD test
 * measures one round trip that production never makes.
 */
export function createTestEnvironment({
  marks,
  rows,
  ldAdapter = true,
  stack,
  otherTracks,
  regions = REGIONS,
}: {
  marks?: Record<string, unknown>[]
  rows?: string
  ldAdapter?: boolean
  // a `MultiWiggleAdapter` in the adapter's place, a study per entry, each
  // with an LD file or not
  stack?: boolean[]
  // tracks beside `test_track` with a default plot, each with an LD file or not
  otherTracks?: Record<string, boolean>
  // what the view displays, for a test whose data must be on screen
  regions?: typeof REGIONS
} = {}) {
  const env = createDisplayTestEnvironment<LinearManhattanDisplayModel>({
    plugins: [new LinearGenomeViewPlugin()],
    trackType: 'GWASTrack',
    adapter: stack
      ? {
          name: 'MultiWiggleAdapter',
          slots: { subadapters: { type: 'frozen', defaultValue: [] } },
          config: {
            type: 'MultiWiggleAdapter',
            subadapters: stack.map(withLd => ({
              type: 'GWASAdapter',
              ...(withLd ? LD_ADAPTER : {}),
            })),
          },
        }
      : {
          name: 'GWASAdapter',
          slots: { ldAdapter: { type: 'maybeFrozen' } },
          config: { type: 'GWASAdapter', ...(ldAdapter ? LD_ADAPTER : {}) },
        },
    otherTracks: Object.entries(otherTracks ?? {}).map(([trackId, withLd]) => ({
      trackId,
      adapter: { type: 'GWASAdapter', ...(withLd ? LD_ADAPTER : {}) },
    })),
    displayName: 'LinearManhattanDisplay',
    configSchema: () => configSchemaFactory(),
    stateModel: (pm, schema) => stateModelFactory(pm, schema),
    viewModel: linearGenomeViewStateModelFactory,
    displayConfig: {
      ...(marks === undefined ? {} : { marks }),
      ...(rows === undefined ? {} : { rows }),
    },
    regions,
    onViewReady: view => {
      view.showAllRegions()
    },
  })

  return { createDisplay: env.createDisplay, mockRpcCall: env.mockRpcCall }
}
