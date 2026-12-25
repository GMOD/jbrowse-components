// The three v5 ABI-removal tables, in `upgrading_v5.md` and
// `PLUGIN_ABI_STABILITY.md`, from the baselines that already record the answer:
//
//   names     abiPreviousRelease.json (the 4.3.0 tarball) minus reExports.generated.json
//   subpaths  that tarball's published `exports` map minus this repo's
//   breaks    publishedPluginBreaks.json, which abi-watch.yml refreshes weekly
//
// Both lists were hand-synced across the two pages and had drifted in five
// places, counts included — `BaseTooltip` listed as removed while the baseline
// serves it, `renderToStaticMarkup` (which breaks two published plugins)
// missing, `util/mst-reflection` listed as un-published after it was put back.
//
// Only membership is derived. What a reader writes instead of a name or a
// subpath is editorial and lives in the three tables below, checked against
// the diff both ways, so a row naming a name that is still served fails here
// rather than in a doc nobody re-derives.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { markdownTableLines } from './check-utils.ts'
import { rewriteMarkerBlock } from './markerDocs.ts'
import { repoRoot } from './paths.ts'

/** Removed names that share one answer to "what do I write now". */
interface NameGroup {
  /** Second column: what replaces the names, or `none` and why. */
  use: string
  /** Every removed name in the group. Each removed name belongs to one row. */
  names: string[]
}

/** Removed name -> the name that took over. Each is a row, listed first. */
const SURVIVORS: Record<string, string> = {
  createStopToken: 'new AbortController()',
  stopStopToken: 'controller.abort()',
  checkStopToken: 'checkAbortSignal(signal)',
  checkStopToken2: 'checkAbortSignal(signal)',
  createStopTokenChecker: 'createAbortBreakpoint(signal)',
  TrackConfigurationReference: 'ConfigurationReference',
  DisplayConfigurationReference: 'ConfigurationReference',
  assembleLocStringFast: 'assembleLocString',
  bpToPxMap: 'bpToPx',
  contrastingTextColor: 'makeContrasting',
  findLast: 'Array.prototype.findLast',
  findLastIndex: 'Array.prototype.findLastIndex',
}

const NAME_GROUPS: NameGroup[] = [
  {
    use: 'the default export of `@jbrowse/core/ui/PopoverPicker` for the popover, which takes a required `label` naming what the swatch colors beside `{ color, onChange }`. The default of `@jbrowse/core/ui/ColorPicker`, the popover in 4.3.0, is now the inline panel',
    names: ['PopoverPicker', 'ColorPicker'],
  },
  {
    use: 'the same name on `paletteColors`, as `paletteColors.set2`',
    names: [
      'dark2',
      'ggplot2Colors3',
      'ggplot2Colors4',
      'ggplot2Colors5',
      'ggplot2Colors6',
      'set2',
      'tableau10',
    ],
  },
  {
    use: 'an object literal: a block is an interface told apart by its `type`',
    names: [
      'BaseBlock',
      'ContentBlock',
      'ElidedBlock',
      'InterRegionPaddingBlock',
    ],
  },
  {
    use: '`Assembly` from `@jbrowse/core/assemblyManager`, a plain class. `default` was the model factory of `@jbrowse/core/assemblyManager/assembly`',
    names: ['default'],
  },
  {
    use: 'the same names in `@jbrowse/core/pluginDefinitions`',
    names: [
      'isESMPluginDefinition',
      'isUMDPluginDefinition',
      'pluginDescriptionString',
      'pluginUrl',
    ],
  },
  {
    use: '`@jbrowse/mobx-state-tree`: `getWrappedType` and `unwrapType` see through an optional, a refinement, a snapshotProcessor or a resolved late, `asArrayType` and `asMapType` reach a collection, and `getUnionSubtypes` reaches a union through any of those',
    names: [
      'getDefaultValue',
      'getPropertyType',
      'getSubType',
      'getUnionSubTypes',
      'resolveLateType',
    ],
  },
  {
    use: 'an `AbortSignal`, checked with `checkAbortSignal`',
    names: ['abortBreakPoint', 'observeAbortSignal', 'makeAbortableReaction'],
  },
  {
    use: 'a copy in your plugin; the helper rendered through react-dom',
    names: ['renderToStaticMarkup'],
  },
  {
    use: 'none: the renderer registry is gone, and a display draws its own data',
    names: [
      'RendererType',
      'FeatureRendererType',
      'BoxRendererType',
      'CircularChordRendererType',
      'ServerSideRendererType',
      'GlyphType',
      'getParentRenderProps',
    ],
  },
  {
    use: 'none: layout moved onto the GPU packing path',
    names: [
      'PileupLayout',
      'SceneGraph',
      'calculateLayoutBounds',
      'getLayoutId',
      'MultiLayout',
      'PrecomputedLayout',
    ],
  },
  {
    use: "none: the renderers' RPC retry and progress reporting",
    names: [
      'RetryError',
      'isRetryException',
      'updateStatus2',
      'getProgressDisplayStr',
      'getStatsId',
    ],
  },
  {
    use: 'none: config slots are no longer models of their own',
    names: ['isConfigurationSlotType'],
  },
  {
    use: 'none: JBrowse Desktop keeps its file handles itself',
    names: [
      'getFileHandleCache',
      'setFileHandleCache',
      'removeFileHandle',
      'cleanupStaleHandles',
      'getPendingFileHandleIds',
      'setPendingFileHandleIds',
      'clearPendingFileHandleIds',
      'restorePendingFileHandles',
    ],
  },
  {
    use: 'none: publish UMD or ESM, since no host loads a CJS bundle',
    names: ['isCJSPluginDefinition'],
  },
  {
    use: 'none: core has no caller left, so inline what you use',
    names: [
      'forEachWithStopTokenCheck',
      'TextSearchManager',
      'isContainedWithin',
      'iterMap',
      'when',
      'blobToDataURL',
      'cartesianToPolar',
      'degToRad',
      'getUriLink',
      'defaultStops',
      'useDebouncedCallback',
      'sampleFeaturesForInterval',
      'customAlphabet',
      'customRandom',
      'random',
      'urlAlphabet',
      'createCanvas',
      'createImageBitmap',
      'isImageBitmap',
      'collectTransferables',
      'isDetachedBuffer',
      'matchCSSObject',
    ],
  },
]

/** Subpath (without the `@jbrowse/core` prefix) -> what to do instead. */
const SUBPATH_NOTES: Record<string, string> = {
  './util/stopToken':
    '`checkAbortSignal` and `createAbortBreakpoint` from `@jbrowse/core/util/aborting`. A caller holds an `AbortController` and passes its `signal`',
  './pluggableElementTypes/GlyphType': 'none: the displays draw their glyphs',
  './pluggableElementTypes/renderers/RendererType':
    'none: a display composes `RenderLifecycleMixin` and `DisplayChrome`',
  './pluggableElementTypes/renderers/FeatureRendererType':
    'none, as `RendererType`',
  './pluggableElementTypes/renderers/BoxRendererType':
    'none, as `RendererType`',
  './pluggableElementTypes/renderers/CircularChordRendererType':
    'none, as `RendererType`',
  './pluggableElementTypes/renderers/ServerSideRendererType':
    'none, as `RendererType`',
  './pluggableElementTypes/renderers/LayoutSession':
    "none: it was the box renderer's layout cache",
  './pluggableElementTypes/renderers/util':
    'none: helpers of the renderer classes',
  './data_adapters/BaseAdapter/BaseOptions':
    '`BaseOptions` from `@jbrowse/core/data_adapters/BaseAdapter`',
  './rpc/methods/util': 'none: helpers of `CoreRender`',
  './util/offscreenCanvasUtils':
    'none: helpers of `renderToAbstractCanvas`, which drew on the server',
  './util/compositeMap': 'none',
  './util/layouts/BaseLayout':
    'none: the interface behind `GranularRectLayout`, `MultiLayout` and `PrecomputedLayout`, with the types `SerializedLayout` and `RectTuple`',
  './rpc/coreRpcMethods': 'none: core registers these methods itself',
  './ui/ErrorMessage':
    '`ErrorMessage` from `@jbrowse/core/ui`, the same component as `ErrorBanner`',
  './util/QuickLRU': 'the npm package `quick-lru`, as your own dependency',
}

interface Previous {
  version: string
  subpaths: string[]
  modules: Record<string, string[]>
}

const read = (file: string) =>
  JSON.parse(readFileSync(join(repoRoot, file), 'utf8'))

/**
 * Removed name -> the modules 4.3.0 served it from. A module this build does
 * not publish at all is the subpath table's row, not a name per export.
 */
function removedNames() {
  const previous = read(
    'packages/core/src/ReExports/abiPreviousRelease.json',
  ) as Previous
  const current = read(
    'packages/core/src/ReExports/reExports.generated.json',
  ) as { modules: Record<string, { names: string[] }> }
  const out = new Map<string, string[]>()
  for (const [mod, names] of Object.entries(previous.modules)) {
    const entry = current.modules[mod]
    if (!entry) {
      continue
    }
    const served = new Set(entry.names)
    for (const name of names.filter(n => !served.has(n))) {
      out.set(name, [...(out.get(name) ?? []), mod])
    }
  }
  return out
}

/** Subpaths 4.3.0's published `exports` map served and this build's does not. */
function removedSubpaths() {
  const previous = read(
    'packages/core/src/ReExports/abiPreviousRelease.json',
  ) as Previous
  const pkg = read('packages/core/package.json') as {
    publishConfig: { exports: Record<string, unknown> }
  }
  const served = new Set(Object.keys(pkg.publishConfig.exports))
  return previous.subpaths.filter(s => !served.has(s))
}

// Both directions, because both are silent. A group naming a name the host
// still serves is the `BaseTooltip` entry that sat here for weeks; a removed
// name in no group is `renderToStaticMarkup`, which breaks two published
// plugins and was in neither page.
function assertCovers(kind: string, removed: string[], described: string[]) {
  const missing = removed.filter(n => !described.includes(n))
  const extra = described.filter(n => !removed.includes(n))
  const duplicated = described.filter((n, i) => described.indexOf(n) !== i)
  if (missing.length + extra.length + duplicated.length > 0) {
    throw new Error(
      `abi removals: the ${kind} table disagrees with the baselines it is derived from.\n${[
        missing.length > 0 &&
          `  removed but described nowhere: ${missing.join(', ')}`,
        extra.length > 0 && `  described but still served: ${extra.join(', ')}`,
        duplicated.length > 0 && `  described twice: ${duplicated.join(', ')}`,
      ]
        .filter(Boolean)
        .join('\n')}`,
    )
  }
}

function namesBody() {
  const removed = removedNames()
  assertCovers(
    'removed-name',
    [...removed.keys()],
    [...Object.keys(SURVIVORS), ...NAME_GROUPS.flatMap(g => g.names)],
  )
  const rows = [
    ...Object.entries(SURVIVORS).map(([name, survivor]) => [
      `\`${name}\``,
      `\`${survivor}\``,
    ]),
    ...NAME_GROUPS.map(({ names, use }) => [
      names.map(n => `\`${n}\``).join(', '),
      use,
    ]),
  ]
  return [
    '<!-- prettier-ignore -->',
    ...markdownTableLines(['Removed', 'Use instead'], rows),
  ]
}

function subpathsBody() {
  const removed = removedSubpaths()
  assertCovers('removed-subpath', removed, Object.keys(SUBPATH_NOTES))
  const rows = removed.map(s => [
    `\`@jbrowse/core${s.slice(1)}\``,
    SUBPATH_NOTES[s]!,
  ])
  return [
    '<!-- prettier-ignore -->',
    ...markdownTableLines(['Removed', 'Use instead'], rows),
  ]
}

function breaksBody() {
  const plugins = read(
    'packages/core/src/ReExports/publishedPluginBreaks.json',
  ) as { plugin: string; breaks: string[] }[]
  const broken = plugins.filter(p => p.breaks.length > 0)
  const rows = broken.map(p => [
    p.plugin,
    p.breaks.map(b => `\`${b}\``).join('<br />'),
  ])
  return [
    `${broken.length} of the ${plugins.length} plugins in the store break against this build.`,
    '',
    '<!-- prettier-ignore -->',
    ...markdownTableLines(['Plugin', 'What breaks'], rows),
  ]
}

export function writeAbiRemovals() {
  return [
    ...rewriteMarkerBlock('ABI_REMOVED_NAMES', namesBody().join('\n')),
    ...rewriteMarkerBlock('ABI_PLUGIN_BREAKS', breaksBody().join('\n')),
    ...rewriteMarkerBlock('ABI_REMOVED_SUBPATHS', subpathsBody().join('\n')),
  ]
}
