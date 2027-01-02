import { isModelType, isType, types } from '@jbrowse/mobx-state-tree'

import CorePlugin from './CorePlugin.ts'
import PhasedScheduler from './PhasedScheduler.ts'
import { getReExportRegistry } from './ReExports/registry.ts'
import {
  ConfigurationSchema,
  isBareConfigurationSchemaType,
} from './configuration/index.ts'
import { getConfigurationSchemaMetadata } from './configuration/schemaRegistry.ts'
import { refuseElseWarnOnce } from './configuration/snapshotPreprocess.ts'
import LazyStateModelElement from './pluggableElementTypes/LazyStateModelElement.ts'
import {
  pluginDefinitionMetadata,
  pluginLabel,
  pluginName,
  samePlugin,
} from './pluginDefinitions.ts'
import { pluginLoadError } from './pluginLoadError.ts'
import createJexlInstance from './util/jexl.ts'
import { isPlainObject } from './util/objectUtils.ts'
import { expandLooseTrackConfig } from './util/tracks.ts'

import type Plugin from './Plugin.ts'
import type { PluginConstructor } from './Plugin.ts'
import type { PluginRecord } from './PluginLoader.ts'
import type { PluggableConfigNode } from './configuration/index.ts'
import type AdapterType from './pluggableElementTypes/AdapterType.ts'
import type AddTrackWorkflowType from './pluggableElementTypes/AddTrackWorkflowType.ts'
import type ConnectionType from './pluggableElementTypes/ConnectionType.ts'
import type DisplayType from './pluggableElementTypes/DisplayType.ts'
import type InternetAccountType from './pluggableElementTypes/InternetAccountType.ts'
import type PluggableElementBase from './pluggableElementTypes/PluggableElementBase.ts'
import type RpcMethodType from './pluggableElementTypes/RpcMethodType.ts'
import type TextSearchAdapterType from './pluggableElementTypes/TextSearchAdapterType.ts'
import type TrackType from './pluggableElementTypes/TrackType.ts'
import type ViewType from './pluggableElementTypes/ViewType.ts'
import type WidgetType from './pluggableElementTypes/WidgetType.ts'
import type { PluggableElementType } from './pluggableElementTypes/index.ts'
import type { BaseConnectionModel } from './pluggableElementTypes/models/BaseConnectionModelFactory.ts'
import type { DisplayModel } from './pluggableElementTypes/models/BaseDisplayModel.tsx'
import type { TrackModelOf } from './pluggableElementTypes/models/BaseTrackModel.ts'
import type { IBaseViewModel } from './pluggableElementTypes/models/BaseViewModel.ts'
import type { BaseInternetAccountModel } from './pluggableElementTypes/models/InternetAccountModel.ts'
import type { BaseConnectionConfigNode } from './pluggableElementTypes/models/baseConnectionConfig.ts'
import type { BaseInternetAccountConfigNode } from './pluggableElementTypes/models/baseInternetAccountConfig.ts'
import type {
  DisplayConfigNode,
  TrackConfigNode,
} from './pluggableElementTypes/models/baseTrackConfig.ts'
// Side-effect type imports, for the augmentations rather than for a name. Every
// plugin's `install`/`configure` takes a PluginManager, so a declaration this
// module pulls in is one every plugin's program contains — and a registry
// declaration only constrains a caller whose program already contains the module
// it lives in. Without these, `addToExtensionPoint` falls to its untyped
// overload for a point declared elsewhere in core and infers the parameter from
// whatever the callback claims, which is how jbrowse-plugin-apollo kept a
// `Core-extendWorker` callback typed against a handle shape that had not existed
// for months. Reachability was tracking which modules a plugin happened to
// import for other reasons, not which points are plugin-facing.
//
// `unicorn/require-module-specifiers` reads a bare `{}` as a specifier list
// someone forgot to fill in. Here the empty list IS the statement: naming
// anything would be a name this module does not use, and dropping the import
// takes the augmentation with it. Disabled over the block rather than per line,
// and re-enabled after it, so the rule still covers the rest of the file.
/* eslint-disable unicorn/require-module-specifiers */
import type {} from './pluggableElementTypes/models/migrateTrackConfig.ts'
import type {
  PluginDefinition,
  PluginHome,
  PluginLoadFailure,
} from './pluginDefinitions.ts'
import type {} from './rpc/WebWorkerRpcDriver.ts'
import type {} from './ui/aboutPanels.ts'
import type {} from './ui/buildExtraTrackMenuItems.ts'
import type {} from './ui/multiTrackMenuItems.ts'
import type {} from './ui/preferencesPanels.ts'
import type {} from './ui/startScreenPanels.ts'
import type {} from './util/addTrackComponent.ts'
import type {
  AbstractRootModel,
  AbstractSessionModel,
  SimpleFeatureSerialized,
  Widget,
} from './util/index.ts'
import type { DisplaySnapshot, TrackSnapshot } from './util/tracks.ts'
/* eslint-enable unicorn/require-module-specifiers */
import type {
  IAnyModelType,
  IAnyType,
  IStateTreeNode,
  IType,
  Instance,
  SnapshotIn,
} from '@jbrowse/mobx-state-tree'
import type { ComponentType, ReactNode } from 'react'

/**
 * What `pluggableConfigSchemaType` builds: a union whose members are checked
 * at runtime, read as a config node carrying the `type` every member names
 * itself by; a member's other slots read through `getConf`.
 */
export type PluggableConfigSchemaType = IType<any, any, PluggableConfigNode>

/**
 * A typed `pluggableMstType(group, 'stateModel')` union, whose member reads as
 * the base model every registered member composes. What it creates from stays
 * `unknown`: which members a union holds is only known at runtime, and
 * `replaceDisplay` writes a partial snapshot.
 */
export type PluggableStateModelUnion<NODE, SNAPSHOT> = IType<
  unknown,
  SNAPSHOT,
  NODE
>

export interface ViewSnapshot {
  id: string
  type: string
  [key: string]: unknown
}

export interface WidgetSnapshot {
  id: string
  type: string
  [key: string]: unknown
}

export interface ConnectionSnapshot {
  type: string
  [key: string]: unknown
}

export interface InternetAccountSnapshot {
  type: string
  [key: string]: unknown
}

/**
 * Every pluggable element group, in the order `elementCreationSchedule` builds
 * them. The array is the declaration and the union is derived from it, so a
 * consumer that has to visit every group — `pruneUnbuildableNodes` walking a
 * session snapshot for containers of a pluggable union — enumerates them at
 * runtime instead of keeping a second hand-written list that goes stale.
 */
export const pluggableElementTypeGroups = [
  'adapter',
  'text search adapter',
  'display',
  'track',
  'connection',
  'view',
  'widget',
  'rpc method',
  'internet account',
  'add track workflow',
] as const

export type PluggableElementTypeGroup =
  (typeof pluggableElementTypeGroups)[number]

function pluggableUnionName(
  groupName: PluggableElementTypeGroup,
  fieldName: string,
) {
  return `pluggable(${groupName} ${fieldName})`
}

/**
 * The group a `pluggableMstType(group, 'stateModel')` union holds, read off
 * its name: with every member a lazy model not yet loaded, the union has no
 * members to recognise it by.
 */
export function pluggableStateModelGroup(type: IAnyType) {
  return pluggableElementTypeGroups.find(
    group => type.name === pluggableUnionName(group, 'stateModel'),
  )
}

function fieldOf(element: PluggableElementBase, name: string): unknown {
  return Reflect.get(element, name)
}

function isUnloadedLazyElement(
  element: PluggableElementBase,
): element is LazyStateModelElement {
  return element instanceof LazyStateModelElement && !element.isStateModelLoaded
}

/** internal class that holds the info for a certain element type */
class TypeRecord<ElementClass extends PluggableElementBase> {
  registeredTypes: Record<string, ElementClass> = {}
  typeName: string

  /** Moves whenever the record's membership, or a lazy member's state model, changes. */
  version = 0

  private describeFailures: () => string

  constructor(typeName: string, describeFailures: () => string) {
    this.typeName = typeName
    this.describeFailures = describeFailures
  }

  add(name: string, t: ElementClass) {
    this.registeredTypes[name] = t
    this.version++
    if (t instanceof LazyStateModelElement) {
      t.onStateModelChange(() => {
        this.version++
      })
    }
  }

  has(name: string) {
    return name in this.registeredTypes
  }

  // The message a build with the wrong plugin set gets, and usually the ONLY
  // one. The lookups that reach here are mostly registration-time and
  // cross-plugin — `pm.getDisplayType('LinearAlignmentsDisplay')` from a track's
  // install — so in an embedded product, whose consumer supplies the plugin
  // array, this throw is what lands in `pluginManagerError` and replaces the
  // whole app. Naming the missing type alone still leaves "which plugin" to
  // guess, which is what the registered list answers: a build short one plugin
  // is visibly short that plugin's group of names.
  get(name: string) {
    const type = this.registeredTypes[name]
    if (!type) {
      throw new Error(
        `${this.typeName} '${name}' is not registered: a plugin providing it either failed to load or is not in this build's plugin list.${this.describeFailures()} Registered ${this.typeName}s: ${this.registeredNames()}`,
      )
    }
    return type
  }

  registeredNames() {
    const names = Object.keys(this.registeredTypes).sort()
    if (names.length === 0) {
      // distinguishable from "the plugin is missing", and a different bug: a
      // getter called before createPluggableElements() sees every record empty
      return 'none at all, so this ran before createPluggableElements()'
    }
    const shown = names.slice(0, 25)
    const rest = names.length - shown.length
    return rest > 0 ? `${shown.join(', ')}, and ${rest} more` : shown.join(', ')
  }

  all() {
    return Object.values(this.registeredTypes)
  }
}

type AnyFunction = (...args: any) => any
type ExtensionPointCallback = (
  extendee: unknown,
  props?: Record<string, unknown>,
) => unknown

/**
 * Marks a component built by wrapping the one the extension point accumulated
 * so far, so {@link PluginManager.evaluateComponentExtensionPoint} can tell
 * composition (two plugins each wrapping, both still visible) from a genuine
 * clobber (a second plugin discarding the first). Set by `wrapComponent`.
 */
export const wrappedComponent = Symbol.for('jbrowse.wrappedComponent')

// a callback that forgets to return hands `undefined` to every later callback
// and to the producer, which is a silent no-op the author has no way to see —
// the accumulator survives instead, since "return what you were passed" is the
// documented way to opt out
function nextAccumulator(name: string, accumulator: unknown, result: unknown) {
  let next = result
  if (result === undefined && accumulator !== undefined) {
    console.warn(
      `a ${name} extension point callback returned undefined instead of the value it was passed, so its result was ignored`,
    )
    next = accumulator
  }
  return next
}

function listLengths<K, V>(lists: Map<K, V[]>) {
  return new Map([...lists].map(([key, list]) => [key, list.length]))
}

function truncateLists<K, V>(lists: Map<K, V[]>, lengths: Map<K, number>) {
  for (const [key, list] of lists) {
    const length = lengths.get(key)
    if (length === undefined) {
      lists.delete(key)
    } else {
      list.length = length
    }
  }
}

// a bare stack from minified plugin code names nothing, so say which point
function logCallbackError(name: string, error: unknown) {
  console.error(`error in a ${name} extension point callback`, error)
}

// Typed registry for extension points, mirroring RpcRegistry. Plugins augment
// this interface via declaration merging so the addToExtensionPoint /
// evaluateExtensionPoint / evaluateAsyncExtensionPoint overloads narrow per
// extension point name.
//
// Each entry declares:
//   args:   the value passed as `extendee` (also the accumulator type)
//   result: the value each callback must return
//   props:  (optional) the read-only context object passed unchanged to every
//           callback. Use for notification-style points where the payload
//           should not be mutated between callbacks.
//
// Declaring `args` as an array makes the point *accumulating*, which changes
// how plugins register on it: they call contributeToExtensionPoint and return
// only their own entries, never the array. Everything else threads one value
// through addToExtensionPoint, where each callback receives the previous one's
// return value as its first arg — so for side-effect points (LaunchView-*,
// etc.) declare `result` equal to `args` and return the args unchanged so
// subsequent callbacks see the original payload.
//
// Example augmentation in a plugin:
//
//   declare module '@jbrowse/core/PluginManager' {
//     interface ExtensionPointRegistry {
//       'LaunchView-LinearGenomeView': {
//         args: LaunchArgs
//         result: LaunchArgs
//         props: { session: AbstractSessionModel } // optional
//       }
//     }
//   }
//
// A point that resolves to UI names one of the three shapes below instead of
// spelling out the triple, because the shape decides which producer renders it
// and which helper registers on it. Sniffing that back off `args` does not
// work: a TrackTypeGuesser takes an argument and returns a string, so it
// satisfies ComponentType too — extensionPointShapes.test.ts pins the seams
// against it.
//
// Untyped extension points still work — they hit the second overload of each
// method and fall back to the prior loose typing. Built-in points defined here
// in PluginManager are declared inline; points owned by other modules augment
// this interface via `declare module '@jbrowse/core/PluginManager'`.

// #region uiShapes
/**
 * A point that resolves to one component — a slot with a default, which a
 * plugin wraps or replaces. Declared as
 * `'Core-replaceWidget': ComponentSlot<ReplaceWidgetProps>`, produced by
 * {@link PluggableComponent}, registered on with `wrapComponent`.
 */
export interface ComponentSlot<P> {
  args: ComponentType<P>
  result: ComponentType<P>
  props: P
  /**
   * Type-only: never present at runtime, and what makes the shape *declared*
   * rather than guessed. Reading it off the value cannot work — a
   * `TrackTypeGuesser` takes an argument and returns a string, which is also
   * what a function component does, so a structural test admits it as a slot.
   */
  kind: 'componentSlot'
}

/**
 * A point that accumulates an array of components — the panel points. Produced
 * by {@link PluggableComponents}, registered on with
 * {@link PluginManager.contributeToExtensionPoint}; each panel scopes itself
 * and draws its own chrome.
 */
export interface ComponentList<P> {
  args: ComponentType<P>[]
  result: ComponentType<P>[]
  props: P
  /** type-only, see {@link ComponentSlot.kind} */
  kind: 'componentList'
}

/**
 * A point that accumulates already-rendered elements — the overlay points.
 * Produced by {@link PluggableElements}, registered on with
 * `addExtensionElement`, which fixes the React key at registration time.
 */
export interface ElementList<P> {
  args: ReactNode[]
  result: ReactNode[]
  props: P
  /** type-only, see {@link ComponentSlot.kind} */
  kind: 'elementList'
}
// #endregion

/** The names of the points declared as `K`. */
export type PointsOfKind<K extends string> = {
  [N in ExtensionPointName]: ExtensionPointRegistry[N] extends { kind: K }
    ? N
    : never
}[ExtensionPointName]
// a feature-detail widget carries trackId/trackType (undefined when the
// producing track was closed), which is what lets a panel scope itself to a
// track
type FeatureWidgetModel = IStateTreeNode & {
  trackId?: string
  trackType?: string
}

// any widget additionally exposes its type discriminator, which scopes a
// replacement to a kind of widget
type WidgetModel = FeatureWidgetModel & {
  type: string
}

// props passed to Core-extraFeaturePanel components (and threaded as the second
// arg to each accumulating callback)
// #region featurePanelProps
export interface FeaturePanelProps {
  /** has `trackId` and `trackType` */
  model: FeatureWidgetModel
  /** snapshot of the feature being shown, as `formatDetails` reshaped it */
  feature: SimpleFeatureSerialized
  /** the same feature before `formatDetails` ran */
  unformatted?: SimpleFeatureSerialized
  /**
   * how far down the subfeature tree this card is: 0 is the feature the user
   * clicked, 1 its subfeatures, and so on. The point fires for every card, so a
   * panel that belongs only on the clicked feature selects on `depth === 0`
   */
  depth: number
}
// #endregion

// props passed to Core-replaceWidget components
// #region replaceWidgetProps
export interface ReplaceWidgetProps {
  session: AbstractSessionModel
  /** has `type`; feature detail widgets also have `trackId` and `trackType` */
  model: WidgetModel
  toolbarHeight?: number
}
// #endregion

/**
 * Typed registries of the view and display types a plugin can extend, in the
 * same shape as {@link ExtensionPointRegistry} and augmented the same way:
 *
 *   declare module '@jbrowse/core/PluginManager' {
 *     interface ViewTypeRegistry {
 *       LinearGenomeView: LinearGenomeViewStateModel
 *     }
 *   }
 *
 * That is what makes `extendViewType(pm, 'LinearGenomeView', …)` hand back a
 * typed state model, and a misspelled or renamed name a compile error rather
 * than an extension that quietly never applies. `getViewType` reads it too, so
 * a caller composing another view's model into its own gets the real type
 * instead of `IAnyModelType`.
 *
 * AN AUGMENTATION IS HAND-WRITTEN, so each registration annotates the model it
 * passes to `ViewType` against its own entry here (`const stateModel:
 * ViewTypeRegistry['CircularView'] = …`). That one line is what makes the
 * registry earn what `getViewType` promises: without it a drifted entry is
 * worse than the `IAnyModelType` it replaced, since a caller would get a
 * confidently wrong type rather than an unchecked one. It cannot live on
 * `ViewType`'s constructor — TypeScript forbids type parameters there, and a
 * class parameter widens `name` to `string`, so the conditional never fires. Declaring them here rather than
 * beside the helpers is load-bearing: an interface can only be augmented
 * through the module that declares it, and a barrel re-exporting the type would
 * give every augmentation its own unrelated copy.
 */
export interface ViewTypeRegistry {}
export interface DisplayTypeRegistry {}

export type ViewTypeName = keyof ViewTypeRegistry
export type DisplayTypeName = keyof DisplayTypeRegistry

/**
 * What `addView(name, snapshot)` takes for a view type name. A registered name
 * gets the view's authored shape — the snapshot type `withLaunchInput` widened
 * to accept the launch keys beside the declared properties — so a misspelled
 * key is a compile error at the literal site. `type` is optional because
 * `addView` writes it. An unregistered name stays `Record<string, unknown>`,
 * which is what an out-of-tree view's `addView` has always been.
 *
 * Read off `ViewTypeRegistry` rather than registered a second time, so the
 * snapshot type cannot drift from the model: a view that augments the registry
 * has typed `addView`, `replaceView` and `addOrReplaceView` for free.
 */
export type ViewSnapshotInput<N extends string> = N extends ViewTypeName
  ? Omit<SnapshotIn<ViewTypeRegistry[N]>, 'type'> & { type?: N }
  : Record<string, unknown>

/**
 * What `addView(name, snapshot)` hands back for a view type name: the view's
 * own model for a registered name, the base view otherwise.
 */
export type ViewModelOf<N extends string> = IBaseViewModel &
  (N extends ViewTypeName ? Instance<ViewTypeRegistry[N]> : unknown)

/**
 * what a plugin knows of an assembly the session does not hold, answered
 * without connecting anything: its assembly config as the config holding it
 * writes it, a relative uri carrying the `baseUri` it resolves against, and
 * the adapter of its gene track. A multi-way synteny display holds the
 * assembly as a temporary one while it draws that genome's lane, so renaming
 * reaches its sequence and aliases the way it reaches any assembly's
 */
export interface AssemblyDescription {
  assembly?: Record<string, unknown>
  geneAdapter?: Record<string, unknown>
}

export interface ExtensionPointRegistry {
  // the session model type, extended and handed back. Callbacks compose, each
  // building on the model the one before it returned
  'Core-extendSession': {
    args: IAnyModelType
    result: IAnyModelType
  }
  // A notification: a handler works out of band (adding a connection, say) and
  // the assembly turning up is what the manager reacts to. Nothing reads a
  // returned *value* — but an async handler is awaited, which is what tells
  // waitForAssembly it has finished trying, the difference between waiting on
  // an event and waiting on a clock.
  'Core-handleUnrecognizedAssembly': {
    args: undefined
    // the completion signal, not data: an async observer's promise is what a
    // producer awaits to learn that handlers have finished trying
    result: undefined | Promise<void>
    props: {
      assemblyName: string
      /**
       * the session the lookup came from. `unknown` because the assembly
       * manager holds it as the narrow shape it needs rather than the whole
       * session model, and nothing in tree reads it — narrow it yourself if you
       * do
       */
      session?: unknown
    }
  }
  'Core-describeAssemblies': {
    args: Record<string, AssemblyDescription>
    result: Record<string, AssemblyDescription>
    props: {
      assemblyNames: string[]
      session?: unknown
    }
  }
  'Core-extendPluggableElement': {
    args: PluggableElementType
    result: PluggableElementType
    // Which kind of element this is. The point fires for every one of them, so
    // without this a callback can only match on `name` and then *assert* the
    // element is the kind that name implies — which is what every hand-written
    // one did, in two independently reinvented lying type guards. `addElementType`
    // has known the group all along; it just never said.
    props: { group: PluggableElementTypeGroup }
  }
  'Core-extraFeaturePanel': ComponentList<FeaturePanelProps>
  // Fired via PluggableComponent's `name` prop (no string-literal call site),
  // so the docs tag lives here at the contract.
  /** #extensionPoint Core-replaceWidget | sync | Replace or wrap the component that renders a widget */
  'Core-replaceWidget': ComponentSlot<ReplaceWidgetProps>
}

export type ExtensionPointName = keyof ExtensionPointRegistry

export type ExtensionPointArgs<N extends ExtensionPointName> =
  ExtensionPointRegistry[N]['args']

export type ExtensionPointResult<N extends ExtensionPointName> =
  ExtensionPointRegistry[N]['result']

export type ExtensionPointProps<N extends ExtensionPointName> =
  'props' extends keyof ExtensionPointRegistry[N]
    ? ExtensionPointRegistry[N]['props']
    : Record<string, unknown>

/**
 * Points that carry their whole payload in `props` and whose return value
 * nothing reads — a notification rather than a fold. Registered with
 * {@link PluginManager.listenToExtensionPoint}.
 */
export type NotificationPointName = {
  [N in ExtensionPointName]: ExtensionPointArgs<N> extends undefined ? N : never
}[ExtensionPointName]

/**
 * Points whose `args` are an array accumulate: the value threaded through the
 * fold is every plugin's entries so far. They are registered with
 * {@link PluginManager.contributeToExtensionPoint}, never
 * {@link PluginManager.addToExtensionPoint} — see the entry type below for why.
 */
export type AccumulatingPointName = {
  [N in ExtensionPointName]: ExtensionPointArgs<N> extends readonly unknown[]
    ? N
    : never
}[ExtensionPointName]

/** One element of an accumulating point's array — what a plugin contributes. */
export type ExtensionPointEntry<N extends AccumulatingPointName> =
  ExtensionPointArgs<N> extends readonly (infer E)[] ? E : never

/**
 * The trailing `props` parameter of the evaluate methods, required exactly when
 * the point declares one. Omitting it there used to typecheck and then hand
 * `undefined` to every callback, so each one threw on destructuring the props
 * it was promised.
 */
export type ExtensionPointPropsArgs<N extends ExtensionPointName> =
  'props' extends keyof ExtensionPointRegistry[N]
    ? [props: ExtensionPointProps<N>]
    : [props?: Record<string, unknown>]

/**
 * A point name that is *not* in the registry, which is what the loose evaluate
 * overloads accept. Keeping a registered name out of them is what makes the
 * typed overload binding: they otherwise match whenever it doesn't, so a call
 * that omitted a required `props` or passed the wrong `extendee` fell through
 * and compiled. Plugin-defined points, and any name that isn't a literal, are
 * unaffected.
 *
 * A registered name resolves to a message-shaped type rather than `never`
 * because this overload is the last one tried, so its error is the one TS
 * reports: `not assignable to never` says nothing about what to fix.
 */
export type UnregisteredPointName<S extends string> =
  S extends ExtensionPointName
    ? {
        ERROR: 'this extension point is in ExtensionPointRegistry; check the extendee type, and pass props if it declares them'
      }
    : S

/**
 * The same guard for `addToExtensionPoint`'s loose overload. Each excluded kind
 * needs its own message, because the useful thing to say is which method the
 * point does belong to.
 *
 * Excluding those names from the *typed* overload is not enough on its own. The
 * loose overload matches whenever the typed one doesn't, so
 * `addToExtensionPoint('Core-extraFeaturePanel', panels => [MyPanel])` — the one
 * call `contributeToExtensionPoint` exists to make impossible — fell through and
 * compiled, with `T` inferred from whatever the callback returned, dropping every
 * other plugin's panels exactly as if the exclusion weren't there.
 *
 * `S` is inferred from the name, so this binds on the ordinary call. It does not
 * bind when a caller writes the type argument out — `addToExtensionPoint<T>(…)`
 * pins `T` and leaves `S` on its default — which is the price of keeping that
 * arity working for plugins compiled against the older signature.
 */
export type FoldPointName<S extends string> = S extends AccumulatingPointName
  ? {
      ERROR: 'this extension point accumulates a list; register with contributeToExtensionPoint, whose callback returns only its own entries'
    }
  : S extends NotificationPointName
    ? {
        ERROR: 'this extension point is a notification; register with listenToExtensionPoint, which joins async handlers rather than letting the last one registered replace the rest'
      }
    : S extends ExtensionPointName
      ? {
          ERROR: 'this extension point is in ExtensionPointRegistry; check the callback against its args/result types'
        }
      : S

/**
 * metadata related to the instance of this plugin. `isCore` is set when the
 * plugin was loaded as part of the "core" set of plugins for this application,
 * and `url` records the resolved location it was loaded from. The index
 * signature keeps it free-form so other things about why the plugin is loaded
 * (where it came from, what depends on it, etc.) can be stashed too.
 */
export interface PluginMetadata {
  isCore?: boolean
  // Desktop's global plugins: loaded into every session from the user's global
  // list rather than from this config, so the in-session plugin store must not
  // offer to uninstall one — removing it from the config it isn't in silently
  // does nothing.
  isGlobal?: boolean
  home?: PluginHome
  url?: string
  [key: string]: unknown
}

export interface PluginLoadRecord {
  metadata?: PluginMetadata
  plugin: Plugin
}

/**
 * Instantiate an application's bundled plugin list as `isCore` load records —
 * what tells the plugin store these came with the bundle rather than being
 * installed by the user, so `InstalledPluginsList` filters them out and the
 * About widget lists them. Every product and every test harness builds its
 * manager from one of these lists, and a harness that passed bare instances
 * silently disagreed with the app it was testing.
 */
export function corePluginRecords(
  plugins: PluginConstructor[],
): PluginLoadRecord[] {
  return plugins.map(P => ({ plugin: new P(), metadata: { isCore: true } }))
}
export interface RuntimePluginLoadRecord extends PluginLoadRecord {
  definition: PluginDefinition
}

/**
 * Instantiate what `PluginLoader` loaded, each with the definition it came
 * from: `addPlugin` reads the name and url the plugin store shows off it, and
 * `RpcManager` ships it to the worker so the worker loads the same plugin.
 */
export function runtimePluginRecords(
  records: readonly PluginRecord[],
): RuntimePluginLoadRecord[] {
  return records.map(({ plugin: P, definition, home }) => {
    try {
      return { plugin: new P(), definition, metadata: { home } }
    } catch (error) {
      throw pluginLoadError(definition, error)
    }
  })
}

/** Every object in a snapshot, at any depth */
function* objectsIn(node: unknown): Generator<Record<string, unknown>> {
  if (node && typeof node === 'object') {
    if (!Array.isArray(node)) {
      yield node as Record<string, unknown>
    }
    for (const child of Object.values(node)) {
      yield* objectsIn(child)
    }
  }
}

export default class PluginManager {
  plugins: Plugin[] = []

  jexl = createJexlInstance()

  pluginMetadata: Record<string, PluginMetadata> = {}

  runtimePluginDefinitions: PluginDefinition[] = []

  /**
   * runtime plugins that threw from install(), from an element-creation
   * callback or from configure(): one that threw from install() is left out of
   * this manager, and one that threw later keeps what it had registered.
   * The RPC worker adds the plugins that never loaded there.
   */
  installFailures: PluginLoadFailure[] = []

  /**
   * The failed plugins and what each threw, as a sentence to follow an error
   * about something missing, or '' where none failed
   */
  describeFailures = () =>
    this.installFailures.length > 0
      ? ` Failed plugins: ${this.installFailures
          .map(
            ({ definition, error }) =>
              `${pluginLabel(definition)}: ${error instanceof Error && error.message !== '' ? error.message : String(error)}`,
          )
          .join('; ')}.`
      : ''

  #installingRuntimePlugin?: RuntimePluginLoadRecord

  #runtimePlugins = new Map<Plugin, RuntimePluginLoadRecord>()

  #failedRuntimePlugins = new Set<Plugin>()

  elementCreationSchedule = new PhasedScheduler<PluggableElementTypeGroup>(
    ...pluggableElementTypeGroups,
  )

  pluggableElementsCreated = false

  adapterTypes = new TypeRecord<AdapterType>(
    'AdapterType',
    this.describeFailures,
  )

  textSearchAdapterTypes = new TypeRecord<TextSearchAdapterType>(
    'TextSearchAdapterType',
    this.describeFailures,
  )

  trackTypes = new TypeRecord<TrackType>('TrackType', this.describeFailures)

  displayTypes = new TypeRecord<DisplayType>(
    'DisplayType',
    this.describeFailures,
  )

  connectionTypes = new TypeRecord<ConnectionType>(
    'ConnectionType',
    this.describeFailures,
  )

  viewTypes = new TypeRecord<ViewType>('ViewType', this.describeFailures)

  widgetTypes = new TypeRecord<WidgetType>('WidgetType', this.describeFailures)

  rpcMethods = new TypeRecord<RpcMethodType>(
    'RpcMethodType',
    this.describeFailures,
  )

  addTrackWidgets = new TypeRecord<AddTrackWorkflowType>(
    'AddTrackWorkflow',
    this.describeFailures,
  )

  internetAccountTypes = new TypeRecord<InternetAccountType>(
    'InternetAccountType',
    this.describeFailures,
  )

  #typeRecords: Record<
    PluggableElementTypeGroup,
    TypeRecord<PluggableElementBase>
  > = {
    adapter: this.adapterTypes,
    'text search adapter': this.textSearchAdapterTypes,
    connection: this.connectionTypes,
    widget: this.widgetTypes,
    display: this.displayTypes,
    track: this.trackTypes,
    view: this.viewTypes,
    'rpc method': this.rpcMethods,
    'internet account': this.internetAccountTypes,
    'add track workflow': this.addTrackWidgets,
  }

  configured = false

  rootModel?: AbstractRootModel

  extensionPoints = new Map<string, ExtensionPointCallback[]>()

  // singular component points are re-evaluated on every render, so the
  // clobber warning is emitted once per point per app
  warnedClobber = new Set<string>()

  #trackConfigHydrationCache = new WeakMap<object, WeakMap<object, unknown>>()

  /**
   * The lazily-hydrated MST config node for one frozen track config, built by
   * `build` on first ask and returned by identity after that.
   * `configuration/configurationSchema.ts` is the only caller.
   *
   * `jbrowse.tracks` is `types.frozen` for large-tracklist performance, so a
   * track config is a plain JS object until first referenced; hydrating it into
   * an MST node is deferred to that read. MST's custom-reference `getValue` has
   * no memoization of its own — it reruns on every property access — so without
   * this, every read of `track.configuration` would fabricate a fresh,
   * non-identical node. Keyed by schemaType (each track type's config schema is
   * rebuilt fresh per PluginManager instance, see addTrackType) then by the
   * frozen object, so a hit can only ever come from this same instance and this
   * same track type. See ADR-031.
   *
   * The node is never mutated: every edit goes to a private session working
   * copy, not here, and is stored as a delta whose merged config is a new
   * object (ADR-032). In a session composing `SessionTracksManagerSessionMixin`,
   * which every product does, `track.configuration` resolves to that working
   * copy, so this memo serves `hydrateTrackConfig` and sessions without the
   * mixin. Both levels are `WeakMap`s so
   * entries collect normally — no manual invalidation needed, which is why this
   * is a memo and not a cache with a lifecycle to expose.
   */
  hydratedTrackConfig(
    schemaType: IAnyType,
    frozen: object,
    build: () => unknown,
  ) {
    let byFrozen = this.#trackConfigHydrationCache.get(schemaType)
    if (!byFrozen) {
      byFrozen = new WeakMap()
      this.#trackConfigHydrationCache.set(schemaType, byFrozen)
    }
    let node = byFrozen.get(frozen)
    if (!node) {
      node = build()
      byFrozen.set(frozen, node)
    }
    return node
  }

  constructor(
    initialPlugins: (
      | Plugin
      | PluginLoadRecord
      | RuntimePluginLoadRecord
    )[] = [],
  ) {
    // add the core plugin
    this.addPlugin({
      plugin: new CorePlugin(),
      metadata: {
        isCore: true,
      },
    })

    // add all the initial plugins
    for (const plugin of initialPlugins) {
      this.addPlugin(plugin)
    }
  }

  pluginConfigurationNamespacedSchemas() {
    const configurationSchemas: Record<string, unknown> = {}
    for (const plugin of this.plugins) {
      if (plugin.configurationSchema) {
        configurationSchemas[plugin.name] = plugin.configurationSchema
      }
    }
    return configurationSchemas
  }

  pluginConfigurationRootSchemas() {
    const configurationSchemas: Record<string, unknown> = {}
    for (const plugin of this.plugins) {
      if (plugin.rootConfigurationSchema) {
        Object.assign(
          configurationSchemas,
          plugin.rootConfigurationSchema(this),
        )
      }
    }
    return configurationSchemas
  }

  addPlugin(load: Plugin | PluginLoadRecord | RuntimePluginLoadRecord) {
    if (this.configured) {
      throw new Error('JBrowse already configured, cannot add plugins')
    }

    const [plugin, metadata]: [Plugin, PluginMetadata] =
      'plugin' in load
        ? [
            load.plugin,
            {
              ...('definition' in load
                ? pluginDefinitionMetadata(load.definition)
                : {}),
              ...load.metadata,
            },
          ]
        : [load, {}]

    // Refuse a second copy of the same plugin, matched by name rather than by
    // object identity: the two copies of a plugin a product bundles AND a
    // config names are different classes from different bundles, so an
    // identity check never sees them.
    //
    // The pluggable-element registry has its own first-wins guard, but a
    // plugin's install()/configure() side effects have none — appendToMenu is a
    // plain push, so a second copy silently doubles that plugin's menu items.
    // Enforcing it here means a product does not have to remember to drop the
    // config entry for everything it vendors.
    //
    // Warn and skip rather than throw. A config naming a plugin some product
    // bundles is a legitimate config — jbrowse.org's hub configs do exactly
    // that, so Web (which bundles less than Desktop) still gets the plugin —
    // and failing the whole session over it would be worse than the duplicate
    // this prevents. First registration wins, which is the core copy, since
    // core plugins are added before a config's.
    //
    // Two runtime plugins whose definitions name different plugins are not two
    // copies of one: a site's own small plugins are often pasted from each other
    // with the class name unchanged. The later one installs under the name its
    // definition gives it, so every lookup by name still finds one plugin.
    const installed = this.getPlugin(plugin.name)
    const ownName = installed && this.#nameApartFrom(installed, load)
    if (installed && ownName === undefined) {
      console.warn(
        `plugin ${plugin.name} is already installed, ignoring the second copy`,
      )
    } else {
      if (ownName !== undefined) {
        Object.defineProperty(plugin, 'name', {
          value: ownName,
          configurable: true,
          enumerable: true,
          writable: true,
        })
      }
      this.pluginMetadata[plugin.name] = metadata
      if ('definition' in load) {
        this.installRuntimePlugin(plugin, load.definition)
      } else {
        plugin.install(this)
        this.plugins.push(plugin)
      }
    }
    return this
  }

  #nameApartFrom(
    installed: Plugin,
    load: Plugin | PluginLoadRecord | RuntimePluginLoadRecord,
  ) {
    const earlier = this.#runtimePlugins.get(installed)?.definition
    const later = 'definition' in load ? load.definition : undefined
    const name = later && pluginName(later)
    return earlier !== undefined &&
      later !== undefined &&
      name !== undefined &&
      pluginName(earlier) !== undefined &&
      !samePlugin(earlier, later) &&
      !this.hasPlugin(name)
      ? name
      : undefined
  }

  // a throw undoes what the plugin registered, so the worker never hears of it
  private installRuntimePlugin(plugin: Plugin, definition: PluginDefinition) {
    const scheduled = listLengths(this.elementCreationSchedule.phaseCallbacks)
    const extended = listLengths(this.extensionPoints)
    const runtimePlugin = { plugin, definition }
    this.runtimePluginDefinitions.push(definition)
    this.#installingRuntimePlugin = runtimePlugin
    try {
      plugin.install(this)
      this.plugins.push(plugin)
      this.#runtimePlugins.set(plugin, runtimePlugin)
    } catch (error) {
      truncateLists(this.elementCreationSchedule.phaseCallbacks, scheduled)
      truncateLists(this.extensionPoints, extended)
      this.runtimePluginDefinitions.pop()
      delete this.pluginMetadata[plugin.name]
      this.installFailures.push({ definition, error })
    } finally {
      this.#installingRuntimePlugin = undefined
    }
  }

  // with no runtime owner, the throw is a bundled plugin's and stays loud
  #isolated(
    owner: RuntimePluginLoadRecord | undefined,
    phase: string,
    run: () => void,
  ) {
    if (!owner) {
      run()
    } else if (!this.#failedRuntimePlugins.has(owner.plugin)) {
      try {
        run()
      } catch (error) {
        this.#failedRuntimePlugins.add(owner.plugin)
        this.installFailures.push({
          definition: owner.definition,
          error: new Error(
            `plugin ${owner.plugin.name} failed while ${phase}: ${error instanceof Error && error.message !== '' ? error.message : String(error)}`,
            { cause: error },
          ),
        })
      }
    }
  }

  getPlugin(name: string) {
    return this.plugins.find(p => p.name === name)
  }

  hasPlugin(name: string) {
    return this.getPlugin(name) !== undefined
  }

  createPluggableElements() {
    // run the creation callbacks for each element type in order.
    // see elementCreationSchedule above for the creation order
    if (!this.pluggableElementsCreated) {
      this.elementCreationSchedule.run()
      this.pluggableElementsCreated = true
    }
    return this
  }

  setRootModel(rootModel: AbstractRootModel) {
    this.rootModel = rootModel
    return this
  }

  configure() {
    if (this.configured) {
      throw new Error('already configured')
    }

    for (const plugin of this.plugins) {
      this.#isolated(this.#runtimePlugins.get(plugin), 'configuring', () => {
        plugin.configure(this)
      })
    }

    this.configured = true

    return this
  }

  getElementTypeRecord(
    groupName: PluggableElementTypeGroup,
  ): TypeRecord<PluggableElementBase> {
    if (!Object.hasOwn(this.#typeRecords, groupName)) {
      throw new Error(`invalid element type '${groupName}'`)
    }
    return this.#typeRecords[groupName]
  }

  addElementType(
    groupName: PluggableElementTypeGroup,
    creationCallback: (pluginManager: PluginManager) => PluggableElementType,
  ) {
    if (typeof creationCallback !== 'function') {
      throw new Error(
        'must provide a callback function that returns the new type object',
      )
    }
    if (this.pluggableElementsCreated) {
      throw new Error(
        `Cannot add element type after createPluggableElements() has been called`,
      )
    }
    const typeRecord = this.getElementTypeRecord(groupName)
    const owner = this.#installingRuntimePlugin

    const create = () => {
      const newElement = creationCallback(this)
      if (!newElement.name) {
        throw new Error(`cannot add a ${groupName} with no name`)
      }

      if (typeRecord.has(newElement.name)) {
        console.warn(
          `${groupName} ${newElement.name} already registered, cannot register it again`,
        )
      } else {
        const extend = () =>
          this.evaluateExtensionPoint(
            /** #extensionPoint Core-extendPluggableElement | sync | Mutate any pluggable element after it is created */
            'Core-extendPluggableElement',
            newElement,
            { group: groupName },
          )
        // A lazily registered state model is not there for a callback to
        // extend yet, so the point fires when the loader resolves instead.
        // agent-docs/reference/EAGER_BUNDLE.md
        if (isUnloadedLazyElement(newElement)) {
          newElement.onStateModelLoaded = () => {
            const extended = extend()
            if (extended !== newElement) {
              typeRecord.add(newElement.name, extended)
              if (
                extended instanceof LazyStateModelElement &&
                extended.isStateModelLoaded
              ) {
                newElement.stateModel = extended.stateModel
              }
            }
          }
          typeRecord.add(newElement.name, newElement)
        } else {
          typeRecord.add(newElement.name, extend())
        }
      }
    }
    this.elementCreationSchedule.add(groupName, () => {
      this.#isolated(owner, 'creating its elements', create)
    })

    return this
  }

  getElementType(groupName: PluggableElementTypeGroup, typeName: string) {
    return this.getElementTypeRecord(groupName).get(typeName)
  }

  getElementTypesInGroup(groupName: PluggableElementTypeGroup) {
    return this.getElementTypeRecord(groupName).all()
  }

  getViewElements() {
    return this.viewTypes.all()
  }

  getTrackElements() {
    return this.trackTypes.all()
  }

  getConnectionElements() {
    return this.connectionTypes.all()
  }

  getAddTrackWorkflowElements() {
    return this.addTrackWidgets.all()
  }

  getRpcElements() {
    return this.rpcMethods.all()
  }

  getDisplayElements() {
    return this.displayTypes.all()
  }

  getAdapterElements() {
    return this.adapterTypes.all()
  }

  /**
   * get a MST type for the union of all specified pluggable MST types.
   * Membership is late-bound, so a lazily registered state model joins when
   * its loader resolves; a snapshot naming one cannot be cast until then.
   */
  pluggableMstType<DISPLAY extends DisplayModel = DisplayModel>(
    groupName: 'track',
    fieldName: 'stateModel',
  ): PluggableStateModelUnion<TrackModelOf<DISPLAY>, TrackSnapshot>
  pluggableMstType(
    groupName: 'display',
    fieldName: 'stateModel',
  ): PluggableStateModelUnion<DisplayModel, DisplaySnapshot>
  pluggableMstType(
    groupName: 'view',
    fieldName: 'stateModel',
  ): PluggableStateModelUnion<IBaseViewModel, ViewSnapshot>
  pluggableMstType(
    groupName: 'widget',
    fieldName: 'stateModel',
  ): PluggableStateModelUnion<Widget, WidgetSnapshot>
  pluggableMstType(
    groupName: 'connection',
    fieldName: 'stateModel',
  ): PluggableStateModelUnion<Instance<BaseConnectionModel>, ConnectionSnapshot>
  pluggableMstType(
    groupName: 'internet account',
    fieldName: 'stateModel',
  ): PluggableStateModelUnion<BaseInternetAccountModel, InternetAccountSnapshot>
  pluggableMstType(
    groupName: PluggableElementTypeGroup,
    fieldName: string,
    fallback?: IAnyType,
  ): IAnyType
  pluggableMstType(
    groupName: PluggableElementTypeGroup,
    fieldName: string,
    fallback: IAnyType = types.maybe(types.null),
  ): IAnyType {
    const record = this.getElementTypeRecord(groupName)
    const loadedFieldOf = (t: PluggableElementBase) =>
      isUnloadedLazyElement(t) ? undefined : fieldOf(t, fieldName)
    const anyMember = record.all().some(t => {
      const field = loadedFieldOf(t)
      return (
        (isType(field) && isModelType(field)) ||
        typeof fieldOf(t, `${fieldName}Loader`) === 'function'
      )
    })
    if (!anyMember) {
      return fallback
    }
    const modelsOf = () =>
      record
        .all()
        .map(t => loadedFieldOf(t))
        .filter(t => isType(t) && isModelType(t)) as IAnyType[]
    let members = { version: record.version, models: modelsOf() }
    return types.union({
      name: pluggableUnionName(groupName, fieldName),
      members: () => {
        if (members.version !== record.version) {
          members = { version: record.version, models: modelsOf() }
        }
        return members.models
      },
    })
  }

  /**
   * The union of every registered config schema of a pluggable element group,
   * whose instance reads as a config node naming its `type`.
   */
  pluggableConfigSchemaType(
    typeGroup: 'connection',
  ): IType<any, any, BaseConnectionConfigNode>
  pluggableConfigSchemaType(
    typeGroup: 'track',
  ): IType<any, any, TrackConfigNode>
  pluggableConfigSchemaType(
    typeGroup: 'display',
  ): IType<any, any, DisplayConfigNode>
  pluggableConfigSchemaType(
    typeGroup: 'internet account',
  ): IType<any, any, BaseInternetAccountConfigNode>
  pluggableConfigSchemaType(
    typeGroup: PluggableElementTypeGroup,
    fieldName?: string,
  ): PluggableConfigSchemaType
  pluggableConfigSchemaType(
    typeGroup: PluggableElementTypeGroup,
    fieldName = 'configSchema',
  ): PluggableConfigSchemaType {
    const pluggableTypes = this.getElementTypeRecord(typeGroup)
      .all()
      .map(t => fieldOf(t, fieldName))
      .filter(t => isBareConfigurationSchemaType(t)) as IAnyType[]

    if (pluggableTypes.length === 0) {
      pluggableTypes.push(ConfigurationSchema('Null', {}))
    }
    // a union, not a model type: claiming model-ness here is what made a
    // schema taking its base from this look concrete while its own slot reads
    // had already degraded to `any` — see scripts/audit-config-read-types.ts.
    const union = types.union(...pluggableTypes)
    // A track union dispatches on `type`, so the loose `{ trackId, uri }` form
    // has to become a full config before the union sees it. Here rather than
    // at each array that holds tracks, so a session track, a connection track
    // and a direct `create` all take it.
    return (
      typeGroup === 'track'
        ? types.snapshotProcessor(union, {
            preProcessor: (snap: unknown) => expandLooseTrackConfig(snap, this),
          })
        : typeGroup === 'adapter'
          ? types.snapshotProcessor(union, {
              preProcessor: (snap: unknown) =>
                this.canonicalizeAdapterSnapshot(
                  snap,
                  getConfigurationSchemaMetadata(pluggableTypes[0])?.name,
                ),
            })
          : union
    ) as PluggableConfigSchemaType
  }

  /**
   * An adapter union dispatches on `type`, so a config still spelling an
   * adapter's old name has to be rewritten to the name it registers under
   * before the union sees it. Here rather than in each schema holding an
   * adapter slot, so a track, an assembly's sequence and a connection all take
   * it. The union offers a snapshot naming no type to each member in turn, so
   * one is named here, before `untyped`, the first member, takes it.
   */
  private canonicalizeAdapterSnapshot(snap: unknown, untyped?: string) {
    if (
      snap !== undefined &&
      (typeof snap !== 'object' || Array.isArray(snap))
    ) {
      const refusal = `an adapter is an object naming its "type", such as { "type": "BedAdapter", "uri": "x.bed" }, not ${JSON.stringify(snap)}`
      // MST's type check swallows what a preprocessor throws, so a load says it
      // on the console too
      refuseElseWarnOnce(refusal, refusal)
      throw new Error(refusal)
    }
    if (
      isPlainObject(snap) &&
      snap.type === undefined &&
      Object.keys(snap).length > 0
    ) {
      const refusal = `an adapter names its "type", such as "BedAdapter", and ${JSON.stringify(snap)} names none`
      refuseElseWarnOnce(refusal, `${refusal}: loading it as ${untyped}`)
    }
    if (
      typeof snap === 'object' &&
      snap !== null &&
      'type' in snap &&
      typeof snap.type === 'string'
    ) {
      const canonical = this.canonicalAdapterTypeName(snap.type)
      if (!this.hasAdapterType(canonical)) {
        const refusal = `no plugin loaded here registers an adapter type "${snap.type}"`
        refuseElseWarnOnce(refusal, refusal)
      }
      return canonical === snap.type ? snap : { ...snap, type: canonical }
    }
    return snap
  }

  jbrequireCache = new Map()

  // populated by PluginLoader once a runtime plugin is actually being loaded,
  // which is the only thing that can call jbrequire — see ReExports/registry.ts
  get lib() {
    return getReExportRegistry()
  }

  load = <FTYPE extends AnyFunction>(lib: FTYPE): ReturnType<FTYPE> => {
    if (!this.jbrequireCache.has(lib)) {
      this.jbrequireCache.set(lib, lib(this))
    }
    return this.jbrequireCache.get(lib)
  }

  /**
   * Get the re-exported version of the given package name.
   * Throws an error if the package is not re-exported by the plugin manager.
   *
   * @returns the library's default export
   */
  jbrequire = (lib: string | AnyFunction | { default: AnyFunction }): any => {
    if (typeof lib === 'string') {
      const pack = this.lib[lib]

      if (!pack) {
        throw new TypeError(
          `No jbrequire re-export defined for '${lib}'. The host serves what @jbrowse/core/ReExports/list names: the framework singletons, Material UI, and subpaths of @jbrowse/core, @jbrowse/display-kit, @jbrowse/display-ui and @jbrowse/render-core. Anything else, bundle into the plugin.`,
        )
      }
      return pack
    } else if (typeof lib === 'function') {
      return this.load(lib)
    }
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    else if (lib.default) {
      console.warn('initiated jbrequire on a {default:Function}')
      return this.jbrequire(lib.default)
    }

    throw new TypeError(
      'lib passed to jbrequire must be either a string or a function',
    )
  }

  getAdapterType(typeName: string) {
    return this.adapterTypes.get(this.canonicalAdapterTypeName(typeName))
  }

  /**
   * The name an adapter `type` registers under: itself, or the adapter that
   * declares it in `aliases`. A name nothing answers to comes back as written,
   * so the registered-names error still names what the config said.
   */
  canonicalAdapterTypeName(typeName: string) {
    return this.adapterTypes.has(typeName)
      ? typeName
      : (this.adapterTypes.all().find(t => t.aliases?.includes(typeName))
          ?.name ?? typeName)
  }

  /**
   * Whether an adapter type is registered, for a caller walking a config where
   * `type` names a track, a display and an adapter alike — `getAdapterType`
   * throws on a miss, which is right when the name came from a config that
   * claims to be an adapter and wrong when you are asking whether it is one.
   */
  hasAdapterType(typeName: string) {
    return this.adapterTypes.has(this.canonicalAdapterTypeName(typeName))
  }

  getTextSearchAdapterType(typeName: string) {
    return this.textSearchAdapterTypes.get(typeName)
  }

  getTrackType(typeName: string) {
    return this.trackTypes.get(typeName)
  }

  getDisplayType(typeName: string) {
    return this.displayTypes.get(typeName)
  }

  // Overloaded on `ViewTypeRegistry` so a registered name hands back its own
  // state model rather than `IAnyModelType`. The four sites that compose another
  // view's model into their own — the two comparative views' `views` arrays,
  // sv-inspector, the circular embedded product — used to assert the type they
  // expected, and an assertion is exactly as happy naming the wrong one.
  //
  // Widened inside core, and that is not a gap: `ViewTypeRegistry` is declared
  // empty here and filled by module augmentation, so `ViewTypeName` is `never`
  // in this package and the first overload is uninhabitable. The precise type is
  // what the CALLER gets — the same arrangement `extendViewType` documents.
  getViewType<N extends ViewTypeName>(
    typeName: N,
  ): Omit<ViewType, 'stateModel'> & { stateModel: ViewTypeRegistry[N] }
  getViewType(typeName: string): ViewType
  getViewType(typeName: string) {
    return this.viewTypes.get(typeName)
  }

  /**
   * The registered view and display types a snapshot names, from every `type`
   * string anywhere in it — `heldForMissingPlugins` included. Over-collection
   * is harmless: a name that resolves to neither is dropped here.
   */
  private sessionElementTypes(sessionSnapshot: unknown) {
    const names = new Set<string>()
    for (const { type } of objectsIn(sessionSnapshot)) {
      if (typeof type === 'string') {
        names.add(type)
      }
    }
    return [...names].flatMap(name => {
      const display = this.resolveDisplayTypeRecord(name)
      return [
        ...(this.viewTypes.has(name) ? [this.getViewType(name)] : []),
        ...(display ? [display] : []),
      ]
    })
  }

  /**
   * The displays of each open track whose config now names another track type,
   * which `setSession` reopens as that type
   */
  private retypedTrackDisplays(
    sessionSnapshot: unknown,
    configTracks: readonly object[],
  ) {
    const openAs = new Map<string, string>()
    const own: object[] = []
    for (const node of objectsIn(sessionSnapshot)) {
      const { type, configuration, trackId } = node
      if (typeof trackId === 'string') {
        own.push(node)
      } else if (
        typeof type === 'string' &&
        typeof configuration === 'string' &&
        this.trackTypes.has(type)
      ) {
        openAs.set(configuration, type)
      }
    }
    const typeNow = new Map<string, string>()
    for (const conf of openAs.size > 0 ? [...configTracks, ...own] : []) {
      const { trackId, aliases, type } = conf as {
        trackId?: string
        aliases?: string[]
        type?: string
      }
      for (const id of [trackId, ...(aliases ?? [])]) {
        if (id !== undefined && type !== undefined && openAs.has(id)) {
          typeNow.set(id, type)
        }
      }
    }
    return [...typeNow].flatMap(([id, type]) =>
      type !== openAs.get(id) && this.trackTypes.has(type)
        ? this.getTrackType(type).displayTypes
        : [],
    )
  }

  /**
   * Every async code path that hands a snapshot to a synchronous session
   * instantiation (`setSession`, `cast`) must await this first. `configTracks`
   * is for a caller that has no root model yet.
   */
  async preloadSessionTypes(
    sessionSnapshot: unknown,
    configTracks?: readonly object[] | null,
  ) {
    const tracks = configTracks ?? this.rootModel?.jbrowse.tracks ?? []
    await Promise.all([
      ...this.sessionElementTypes(sessionSnapshot).map(t => t.loadStateModel()),
      // a failure costs the session that track, which `setSession` reports
      ...this.retypedTrackDisplays(sessionSnapshot, tracks).map(t =>
        t.loadStateModel().catch((e: unknown) => {
          console.error(e)
        }),
      ),
    ])
  }

  unloadedSessionTypes(sessionSnapshot: unknown) {
    return this.sessionElementTypes(sessionSnapshot)
      .filter(t => !t.isStateModelLoaded)
      .map(t => t.name)
  }

  /**
   * Without this, a snapshot naming an unloaded lazy type fails inside MST as
   * a union mismatch that reads like a corrupt snapshot.
   */
  assertSessionTypesLoaded(sessionSnapshot: unknown) {
    const unloaded = this.unloadedSessionTypes(sessionSnapshot)
    if (unloaded.length > 0) {
      throw new Error(
        `session names lazily loaded types that are not loaded yet: ${unloaded.join(', ')}. Await pluginManager.preloadSessionTypes(snapshot) before setting the session`,
      )
    }
  }

  /**
   * Aliases resolve here because a legacy session names the alias, and the
   * model that remaps it cannot be consulted before it is loaded.
   */
  resolveDisplayTypeRecord(name: string) {
    if (this.displayTypes.has(name)) {
      return this.getDisplayType(name)
    }
    return this.getDisplayElements().find(d => d.aliases?.includes(name))
  }

  getAddTrackWorkflow(typeName: string) {
    return this.addTrackWidgets.get(typeName)
  }

  getWidgetType(typeName: string) {
    return this.widgetTypes.get(typeName)
  }

  getConnectionType(typeName: string) {
    return this.connectionTypes.get(typeName)
  }

  getRpcMethodType(methodName: string) {
    return this.rpcMethods.get(methodName)
  }

  getInternetAccountType(name: string) {
    return this.internetAccountTypes.get(name)
  }

  addAdapterType(cb: (pm: PluginManager) => AdapterType) {
    return this.addElementType('adapter', cb)
  }

  addTextSearchAdapterType(cb: (pm: PluginManager) => TextSearchAdapterType) {
    return this.addElementType('text search adapter', cb)
  }

  addTrackType(cb: (pm: PluginManager) => TrackType) {
    // Goes through the already-created displays and registers the ones that
    // specify this track type
    const callback = () => {
      const track = cb(this)
      for (const display of this.displayTypes.all()) {
        // track may have already added the displayType in its cb
        if (
          [display.trackType].flat().includes(track.name) &&
          !track.displayTypes.includes(display)
        ) {
          track.addDisplayType(display)
        }
      }
      return track
    }
    return this.addElementType('track', callback)
  }

  addDisplayType(cb: (pluginManager: PluginManager) => DisplayType) {
    return this.addElementType('display', cb)
  }

  addViewType(cb: (pluginManager: PluginManager) => ViewType) {
    const callback = () => {
      const newView = cb(this)
      for (const display of this.displayTypes.all()) {
        // view may have already added the displayType in its callback
        // see ViewType for description of extendedName
        if (
          (display.viewType === newView.name ||
            display.viewType === newView.extendedName) &&
          !newView.displayTypes.includes(display)
        ) {
          newView.addDisplayType(display)
        }
      }
      return newView
    }
    return this.addElementType('view', callback)
  }

  // v5 has no renderer registry. A v4 plugin still calls this from `install`,
  // and without the method what it throws is "addRendererType is not a
  // function", which names neither the cause nor the fix.
  addRendererType(_cb?: unknown): never {
    throw new Error(
      'addRendererType was removed in JBrowse 5 along with server-side renderers: this plugin was built for JBrowse 4 or earlier and has to draw from a display instead, as the "Upgrading to v5" guide describes',
    )
  }

  addWidgetType(cb: (pm: PluginManager) => WidgetType) {
    return this.addElementType('widget', cb)
  }

  addConnectionType(cb: (pm: PluginManager) => ConnectionType) {
    return this.addElementType('connection', cb)
  }

  addRpcMethod(cb: (pm: PluginManager) => RpcMethodType) {
    return this.addElementType('rpc method', cb)
  }

  addInternetAccountType(cb: (pm: PluginManager) => InternetAccountType) {
    return this.addElementType('internet account', cb)
  }

  addAddTrackWorkflowType(cb: (pm: PluginManager) => AddTrackWorkflowType) {
    return this.addElementType('add track workflow', cb)
  }

  /**
   * Contribute entries to an accumulating point.
   *
   * The callback is handed only the props and returns what it wants to add —
   * one entry, several, or `undefined` to add nothing. It never receives the
   * array, which is the whole point: the concatenation happens here, once, so
   * no plugin can write the `[MyEntry]` that silently drops every other
   * plugin's entries. That mistake looked correct to whoever made it, because
   * with one plugin registered there is nothing to drop.
   */
  contributeToExtensionPoint<N extends AccumulatingPointName>(
    extensionPointName: N,
    callback: (
      props: ExtensionPointProps<N>,
    ) => ExtensionPointEntry<N> | ExtensionPointEntry<N>[] | undefined,
  ): void {
    this.pushExtensionPointCallback(extensionPointName, (entries, props) => {
      const contributed = callback(props as ExtensionPointProps<N>)
      const accumulated = entries as ExtensionPointEntry<N>[]
      return contributed === undefined
        ? accumulated
        : [
            ...accumulated,
            ...(Array.isArray(contributed) ? contributed : [contributed]),
          ]
    })
  }

  /**
   * Listen to a notification point — one that carries its payload in `props`
   * and whose return value nothing reads. The callback returns nothing;
   * `addToExtensionPoint` rejects these names, so this is the only way in.
   *
   * The reason it is the only way in is the async join below, not the shorter
   * callback. A handler that works asynchronously states so by returning a
   * promise, and the producer waits on the folded value; written by hand
   * through `addToExtensionPoint`, the second async handler's promise silently
   * replaced the first's, so the producer stopped waiting as soon as the
   * *last*-registered handler finished rather than when they all had. That is
   * not a mistake a plugin author can see, which is why it is not left to them.
   */
  listenToExtensionPoint<N extends NotificationPointName>(
    extensionPointName: N,
    callback: (props: ExtensionPointProps<N>) => void | Promise<void>,
  ): void {
    this.pushExtensionPointCallback(extensionPointName, (extendee, props) => {
      const ret = callback(props as ExtensionPointProps<N>)
      // An async handler is awaited — by evaluateAsyncExtensionPoint, or by a
      // producer that checks the folded value for a thenable to learn when
      // handlers have finished. A sync one passes through whatever an earlier
      // handler left, so its promise is not dropped on the way past.
      //
      // Two async ones are joined rather than the later replacing the earlier;
      // under the sync runner nothing awaits between callbacks. waitForAssembly
      // is the producer that depends on it.
      if (!(ret instanceof Promise)) {
        return extendee
      }
      return extendee instanceof Promise
        ? Promise.all([extendee, ret]).then(() => undefined)
        : ret.then(() => undefined)
    })
  }

  // Accumulating and notification points are both excluded: they go through
  // contributeToExtensionPoint, which owns the concatenation, and
  // listenToExtensionPoint, which owns the async join. Leaving either reachable
  // here would leave the road that quietly does the wrong thing open beside the
  // one that doesn't.
  addToExtensionPoint<
    N extends Exclude<
      ExtensionPointName,
      AccumulatingPointName | NotificationPointName
    >,
  >(
    extensionPointName: N,
    callback: (
      extendee: ExtensionPointArgs<N>,
      props: ExtensionPointProps<N>,
    ) => ExtensionPointResult<N> | Promise<ExtensionPointResult<N>>,
  ): void
  // untyped fallback, for a plugin-defined point; mirrors the typed overload in
  // allowing a promise, since evaluateAsyncExtensionPoint awaits each callback.
  // Registered names are kept out of it — see FoldPointName
  addToExtensionPoint<T, S extends string = string>(
    extensionPointName: FoldPointName<S>,
    callback: (extendee: T, props: Record<string, unknown>) => T | Promise<T>,
  ): void
  addToExtensionPoint(
    extensionPointName: string,
    callback: (extendee: unknown, props: Record<string, unknown>) => unknown,
  ) {
    this.pushExtensionPointCallback(
      extensionPointName,
      callback as ExtensionPointCallback,
    )
  }

  /**
   * The one place a callback joins a point's chain. The three public
   * registration methods go through this rather than through each other:
   * `contributeToExtensionPoint` and `listenToExtensionPoint` register on exactly
   * the point names their own signatures reject, so routing them via
   * `addToExtensionPoint` would either fail to compile or force its guard to be
   * loose enough to let a plugin do the same thing by hand.
   */
  private pushExtensionPointCallback(
    extensionPointName: string,
    callback: ExtensionPointCallback,
  ) {
    // `Core-extendPluggableElement` fires once per element, inside
    // createPluggableElements(). Registering after that run joins a fold that
    // has already happened, so the extension never applies — the same mistake
    // `addElementType` throws on, and the reason it throws: from `configure()`
    // instead of `install()`, an extendViewType call compiles, runs, and
    // silently extends nothing.
    if (
      extensionPointName === 'Core-extendPluggableElement' &&
      this.pluggableElementsCreated
    ) {
      throw new Error(
        "Cannot register on Core-extendPluggableElement after createPluggableElements() has been called: the point has already fired for every element, so this callback would never run. Register it from a plugin's install(), not configure().",
      )
    }
    let callbacks = this.extensionPoints.get(extensionPointName)
    if (!callbacks) {
      callbacks = []
      this.extensionPoints.set(extensionPointName, callbacks)
    }
    callbacks.push(callback)
  }

  evaluateExtensionPoint<N extends ExtensionPointName>(
    extensionPointName: N,
    extendee: ExtensionPointArgs<N>,
    ...props: ExtensionPointPropsArgs<N>
  ): ExtensionPointResult<N>
  evaluateExtensionPoint<S extends string>(
    extensionPointName: UnregisteredPointName<S>,
    extendee: unknown,
    props?: Record<string, unknown>,
  ): unknown
  evaluateExtensionPoint(
    extensionPointName: string,
    extendee: unknown,
    props?: Record<string, unknown>,
  ) {
    const callbacks = this.extensionPoints.get(extensionPointName)
    let accumulator = extendee
    if (callbacks) {
      for (const callback of callbacks) {
        try {
          accumulator = nextAccumulator(
            extensionPointName,
            accumulator,
            callback(accumulator, props),
          )
        } catch (error) {
          logCallbackError(extensionPointName, error)
        }
      }
    }
    return accumulator
  }

  /**
   * Fire a *singular* component point — one where exactly one component can
   * render, so a plugin that returns its own discards whatever the plugin
   * before it returned. Same fold as {@link evaluateExtensionPoint}, plus a
   * one-time warning naming the point when more than one callback genuinely
   * takes the slot. A component built by `wrapComponent` still renders the
   * one it wrapped, so it composes and is not counted.
   *
   * Used by {@link PluggableComponent}; producers should render through that
   * rather than calling this directly.
   */
  evaluateComponentExtensionPoint<N extends ExtensionPointName>(
    extensionPointName: N,
    extendee: ExtensionPointArgs<N>,
    ...props: ExtensionPointPropsArgs<N>
  ): ExtensionPointResult<N>
  evaluateComponentExtensionPoint(
    extensionPointName: string,
    extendee: unknown,
    props?: Record<string, unknown>,
  ) {
    const callbacks = this.extensionPoints.get(extensionPointName)
    let accumulator = extendee
    let claims = 0
    if (callbacks) {
      for (const callback of callbacks) {
        try {
          const result = nextAccumulator(
            extensionPointName,
            accumulator,
            callback(accumulator, props),
          )
          if (
            result !== accumulator &&
            (result as { [wrappedComponent]?: unknown } | undefined)?.[
              wrappedComponent
            ] !== accumulator
          ) {
            claims++
          }
          accumulator = result
        } catch (error) {
          logCallbackError(extensionPointName, error)
        }
      }
    }
    if (claims > 1 && !this.warnedClobber.has(extensionPointName)) {
      this.warnedClobber.add(extensionPointName)
      console.warn(
        `more than one plugin replaced the ${extensionPointName} slot; only the last one registered is visible. Use a wrapper if the intent was to add to the default rather than replace it`,
      )
    }
    return accumulator
  }

  /**
   * How many callbacks are registered on `extensionPointName`. For a caller
   * that has to tell "every handler declined" apart from "nobody was
   * listening" — the two look identical in the folded result, and
   * assemblyManager waits out the first but not the second.
   */
  extensionPointCallbackCount(extensionPointName: string) {
    return this.extensionPoints.get(extensionPointName)?.length ?? 0
  }

  evaluateAsyncExtensionPoint<N extends ExtensionPointName>(
    extensionPointName: N,
    extendee: ExtensionPointArgs<N>,
    ...props: ExtensionPointPropsArgs<N>
  ): Promise<ExtensionPointResult<N>>
  evaluateAsyncExtensionPoint<S extends string>(
    extensionPointName: UnregisteredPointName<S>,
    extendee: unknown,
    props?: Record<string, unknown>,
  ): Promise<unknown>
  async evaluateAsyncExtensionPoint(
    extensionPointName: string,
    extendee: unknown,
    props?: Record<string, unknown>,
  ) {
    const callbacks = this.extensionPoints.get(extensionPointName)
    let accumulator = extendee
    if (callbacks) {
      for (const callback of callbacks) {
        try {
          accumulator = nextAccumulator(
            extensionPointName,
            accumulator,
            await callback(accumulator, props),
          )
        } catch (error) {
          logCallbackError(extensionPointName, error)
        }
      }
    }
    return accumulator
  }

  // Like evaluateAsyncExtensionPoint but does NOT swallow callback errors. The
  // swallow-and-continue in the plain variant suits accumulator points where one
  // plugin failing should not sink the others; side-effecting points (launching
  // a view, etc.) instead want the error to reach the caller so it can be
  // surfaced rather than leaving the user with a silent no-op.
  evaluateAsyncExtensionPointStrict<N extends ExtensionPointName>(
    extensionPointName: N,
    extendee: ExtensionPointArgs<N>,
    ...props: ExtensionPointPropsArgs<N>
  ): Promise<ExtensionPointResult<N>>
  evaluateAsyncExtensionPointStrict<S extends string>(
    extensionPointName: UnregisteredPointName<S>,
    extendee: unknown,
    props?: Record<string, unknown>,
  ): Promise<unknown>
  async evaluateAsyncExtensionPointStrict(
    extensionPointName: string,
    extendee: unknown,
    props?: Record<string, unknown>,
  ) {
    const callbacks = this.extensionPoints.get(extensionPointName)
    let accumulator = extendee
    if (callbacks) {
      for (const callback of callbacks) {
        accumulator = nextAccumulator(
          extensionPointName,
          accumulator,
          await callback(accumulator, props),
        )
      }
    }
    return accumulator
  }
}
