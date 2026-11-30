import { resolveSubMenu } from '@jbrowse/core/ui/menuItems'
import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import { linearGenomeViewStateModelFactory } from '@jbrowse/plugin-linear-genome-view'

import { makeFeatureData } from '../RenderFeatureDataRPC/testUtils.ts'
import configSchemaFactory from './configSchema.ts'
import stateModelFactory from './model.ts'

import type {
  FeatureDataResult,
  FlatbushItem,
  SubfeatureInfo,
} from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { LinearBasicDisplayModel } from './model.ts'
import type { MenuItem } from '@jbrowse/core/ui'

function featureDisplayEnvironment({
  adapterFetchSizeLimit,
  extraAssemblyNames,
  displayConfig,
}: {
  adapterFetchSizeLimit?: number
  extraAssemblyNames?: string[]
  displayConfig?: Record<string, unknown>
} = {}) {
  const adapterConfig =
    adapterFetchSizeLimit === undefined
      ? undefined
      : { type: 'TestAdapter', fetchSizeLimit: adapterFetchSizeLimit }
  const env = createDisplayTestEnvironment<LinearBasicDisplayModel>({
    trackType: 'FeatureTrack',
    // The RPC is mocked, so the display only ever reads the adapter's config;
    // throwing on resolve says so.
    adapter: {
      name: 'TestAdapter',
      configOnly: true,
      slots: {
        fetchSizeLimit: { type: 'number', defaultValue: 5_000_000 },
      },
      config: adapterConfig,
    },
    displayName: 'LinearBasicDisplay',
    configSchema: pm => configSchemaFactory(pm),
    stateModel: (_pm, schema) => stateModelFactory(schema),
    viewModel: linearGenomeViewStateModelFactory,
    viewRegionEnd: 10_000,
    extraAssemblyNames,
    displayConfig,
  })

  return env
}

export function createTestEnvironment(
  options: Parameters<typeof featureDisplayEnvironment>[0] = {},
) {
  const env = featureDisplayEnvironment(options)
  return {
    ...env,
    createDisplay: (
      displaySnapshot?: Record<string, unknown>,
      // `unmeasuredView` leaves the view before `view.initialized`, where
      // every view-derived getter throws
      createOpts?: { unmeasuredView?: boolean },
    ) =>
      env.createDisplay({
        displaySnapshot,
        skipWidth: createOpts?.unmeasuredView,
      }),
  }
}

export function createLoadedDisplay({
  config,
  regions,
  view: viewPosition,
}: {
  config?: Record<string, unknown>
  regions?: TestRegion[]
  view?: { bpPerPx: number; offsetPx: number }
} = {}) {
  const { createDisplay } = featureDisplayEnvironment({
    displayConfig: config,
  })
  const created = createDisplay({
    displayedRegions: regions?.map(({ data: _data, ...region }) => ({
      assemblyName: 'volvox',
      refName: 'ctgA',
      start: 0,
      end: 10_000,
      ...region,
    })),
  })
  const { display, view } = created
  if (viewPosition) {
    view.setNewView(viewPosition.bpPerPx, viewPosition.offsetPx)
  }
  regions?.forEach(({ data }, i) => {
    if (data) {
      display.setRpcData(i, makeFeatureData(data), view.displayedRegions[i])
    }
  })
  return created
}

/**
 * A displayed region of the test assembly, ctgA:0-10,000 unless said, and what
 * its fetch answered, laid over an empty fetch. A region without `data` is
 * displayed but not fetched.
 */
export interface TestRegion {
  refName?: string
  start?: number
  end?: number
  data?: Partial<FeatureDataResult>
}

export type TestDisplay = ReturnType<
  ReturnType<typeof createTestEnvironment>['createDisplay']
>['display']

// Flattened so a test names the row it wants, and a row moving into or out of
// a submenu stays one test.
function flattenMenuItems(items: MenuItem[]): MenuItem[] {
  return items.flatMap(m =>
    'subMenu' in m ? flattenMenuItems(resolveSubMenu(m)) : [m],
  )
}

export function contextMenuLabels(display: TestDisplay) {
  return flattenMenuItems(display.contextMenuItems()).map(m =>
    'label' in m ? m.label : '',
  )
}

// Throws rather than answering undefined, so a renamed row fails where the
// test names it.
function contextMenuItem(display: TestDisplay, label: string) {
  const item = flattenMenuItems(display.contextMenuItems()).find(
    m => 'label' in m && m.label === label,
  )
  if (!item) {
    throw new Error(`no menu item labeled "${label}"`)
  }
  return item
}

export function clickContextMenuItem(display: TestDisplay, label: string) {
  const item = contextMenuItem(display, label)
  if (!('onClick' in item)) {
    throw new Error(`menu item "${label}" is not clickable`)
  }
  item.onClick()
}

export function rightClick(
  display: TestDisplay,
  item: FlatbushItem,
  subfeature?: SubfeatureInfo,
  resolved?: { hgvsLabel?: string; tooltipText?: string },
) {
  display.openContextMenu({
    item,
    subfeature,
    ...resolved,
    displayedRegionIndex: 0,
    clientX: 0,
    clientY: 0,
  })
}
