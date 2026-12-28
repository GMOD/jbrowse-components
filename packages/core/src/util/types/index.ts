import { getEnv, isStateTreeNode } from '@jbrowse/mobx-state-tree'

import { isSessionServices } from './services.ts'

import type PluginManager from '../../PluginManager.ts'
import type { ViewSnapshotInput } from '../../PluginManager.ts'
import type TextSearchManager from '../../TextSearch/TextSearchManager.ts'
import type { BaseAssemblyConfigModel } from '../../assemblyManager/assemblyConfigSchema.ts'
import type {
  AnyConfigurationModel,
  AnyTrackConfig,
  TrackConfigEntry,
} from '../../configuration/index.ts'
import type { BaseConnectionConfigModel } from '../../pluggableElementTypes/models/baseConnectionConfig.ts'
import type {
  BaseInternetAccountModel,
  BaseTrackConfig,
} from '../../pluggableElementTypes/models/index.ts'
import type { PluginDefinition } from '../../pluginDefinitions.ts'
import type RpcManager from '../../rpc/RpcManager.ts'
import type { MenuItem } from '../../ui/index.ts'
import type { TextSearchAdapterConfig } from '../expandLooseSearchIndex.ts'
import type { HighlightType } from '../highlights.ts'
import type { Feature } from '../simpleFeature.ts'
import type { TrackConfigChange } from '../trackConfigDelta.ts'
import type { LaunchTrackOptions } from '../tracks.ts'
import type { UriLocation } from './data.ts'
import type { JBrowseConfigModel, RootConfigModel } from './jbrowseConfig.ts'
import type { RenderingServices } from './renderingServices.ts'
import type { DialogHost, NotificationSink, ViewProblem } from './services.ts'
import type {
  IAnyType,
  IStateTreeNode,
  SnapshotIn,
} from '@jbrowse/mobx-state-tree'
import type { Theme, ThemeOptions } from '@mui/material'

export type {
  AnyReactComponentType,
  ClassReturnedBy,
  InstanceTypeRestrictive,
  TypeTestedByPredicate,
} from './util.ts'
export type { IsAny } from './isAny.ts'
export type {
  AppRootConfigModel,
  EditableJBrowseConfigModel,
  JBrowseConfigModel,
  RootConfigModel,
} from './jbrowseConfig.ts'
export {
  DEFAULT_SHARE_URL,
  appRootConfigSchemaFields,
  editableConfig,
  isEditableJBrowseConfig,
} from './jbrowseConfig.ts'
export { isProblemHost, isSessionServices } from './services.ts'
export type {
  DialogComponentType,
  DialogHost,
  NotificationLevel,
  NotificationSink,
  PaletteHost,
  ProblemHost,
  RpcCaller,
  RpcHost,
  SessionServices,
  SnackAction,
  ViewProblem,
} from './services.ts'
export type {
  AssemblyHost,
  AssemblyManager,
  RenderingServices,
} from './renderingServices.ts'

// The plain-data half of this file's former self, kept re-exported here so
// `@jbrowse/core/util/types` still offers it. A module that only needs a
// `Region` or a `FileLocation` imports './data.ts' directly — see the note at
// the top of that file.
export {
  AuthNeededError,
  isAuthNeededException,
  isBlobLocation,
  isFileHandleLocation,
  isFileLocation,
  isLocalPathLocation,
  isUriLocation,
} from './data.ts'
export type {
  AugmentedRegion,
  BasePlugin,
  BlobLocation,
  FileHandleLocation,
  FileLocation,
  JBrowsePlugin,
  JBrowsePluginVersion,
  LocalPathLocation,
  NoAssemblyRegion,
  PreBlobLocation,
  PreFileHandleLocation,
  PreFileLocation,
  PreLocalPathLocation,
  PreUriLocation,
  Region,
  UriLocation,
} from './data.ts'

/** abstract type for a model that contains multiple views */
export interface AbstractViewContainer extends IStateTreeNode {
  views: AbstractViewModel[]
  removeView(view: AbstractViewModel): void
  addView<N extends string>(
    typeName: N,
    initialState?: NoInfer<ViewSnapshotInput<N>>,
  ): AbstractViewModel
  launchView(
    typeName: string,
    initialState?: Record<string, unknown>,
  ): Promise<AbstractViewModel>
}
export function isViewContainer(
  thing: unknown,
): thing is AbstractViewContainer {
  return (
    isStateTreeNode(thing) &&
    'removeView' in thing &&
    'addView' in thing &&
    'views' in thing
  )
}

/**
 * the slice of a view that track-action menu items need: opening a track, and
 * (for views that show tracks) reporting which display is active for a given
 * track so the config editor can expand it and collapse the rest
 */
export interface TrackActionView {
  showTrack: (id: string) => void
  launchTrack: (id: string) => Promise<unknown>
  getActiveDisplayId?: (trackId: string) => string | undefined
  getTrack?: (trackId: string) =>
    | {
        activeDisplay: {
          applyDisplaySettings: (settings: Record<string, unknown>) => unknown
        }
      }
    | undefined
}

/**
 * controls feature-layout animations. 'system' respects the OS
 * prefers-reduced-motion setting, 'enabled' always animates, 'disabled' never
 * animates
 */
export type AnimationMode = 'system' | 'enabled' | 'disabled'

/**
 * The tracks and assemblies a host offers, which is what a track picker, a
 * track-name lookup and a search result read.
 *
 * App-shaped by construction — `AnyConfigurationModel` is the configuration
 * schema machinery — so this lives here beside the session family rather than
 * in `./services.ts`, which is the file that stays cheap to name.
 */
export interface TrackCatalog {
  tracks: TrackConfigEntry[]
  assemblies: BaseAssemblyConfigModel[]
  connectionInstances?: { tracks: TrackConfigEntry[] }[]
  getTrackById: (id: string) => AnyTrackConfig | undefined
  // absent in a catalog that knows no aliases, where every id is its own
  canonicalTrackId?: (id: string) => string
}

/** minimum interface that all session state models must implement */
export interface AbstractSessionModel
  extends
    AbstractViewContainer,
    RenderingServices,
    NotificationSink,
    DialogHost,
    TrackCatalog {
  /** @deprecated prefer the per-id reactive `getTrackById(id)` */
  getTracksById: () => Record<string, AnyTrackConfig>
  jbrowse: JBrowseConfigModel
  drawerPosition?: DrawerPosition
  // per-browser UI preference (localStorage-backed, stripped from snapshots by
  // MultipleViewsSessionMixin). Optional here rather than behind a guard: the
  // two readers — a view deciding whether to pin its own header, and the app
  // shell's ViewHeader — both want "false when the session has no such notion",
  // which is what a plain `=== true` read of an absent member already gives
  stickyViewHeaders?: boolean
  configuration: RootConfigModel
  rpcManager: RpcManager
  assemblyNames: string[]
  selection?: unknown
  // the track whose records a selected feature's id names
  selectionTrackId?: string
  focusedViewId?: string
  // whether a workspace tab or a maximized cell keeps the view off screen
  isViewHidden?: (viewId: string) => boolean
  themeName?: string
  // `palette`, on PaletteHost, is what rendering reads: plain color strings, no
  // toolkit, and serializable. `theme` is the Material UI theme for the
  // components that are Material UI. Both come from the same `resolvePalette`
  // call, so they cannot disagree.
  theme: Theme
  animationMode: AnimationMode
  scrollZoom: boolean
  highlights: readonly HighlightType[]
  addHighlight: (highlight: HighlightType) => void
  removeHighlight: (highlight: HighlightType) => void
  updateHighlight: (old: HighlightType, updates: Partial<HighlightType>) => void
  setHighlights: (highlights: HighlightType[]) => void
  highlightsVisible: boolean
  setHighlightsVisible: (arg: boolean) => void
  highlightLabelsVisible: boolean
  setHighlightLabelsVisible: (arg: boolean) => void
  // The runtime user-preference store, all of it declared by `BaseSessionModel`
  // and therefore present on every session in every product — required, not
  // optional, so its readers (the scroll-zoom toggles, the preferences dialog)
  // call it plainly. `AssertSessionModel` on
  // each product's session model is what turns a member drifting out of this set
  // into a build error rather than a silently-skipped `?.` call.
  getPreference: (key: string) => unknown
  setPreferenceOverride: (key: string, value: unknown) => void
  clearPreferenceOverrides: () => void
  setScrollZoom: (flag: boolean) => void
  hovered: unknown
  setHovered: (arg: unknown) => void
  setFocusedViewId: (id: string) => void
  allThemes?: () => Record<string, ThemeOptions & { name?: string }>
  getActiveThemeOptions: (
    name?: string,
  ) => (ThemeOptions & { name?: string }) | undefined
  setSelection: (feature: Feature, trackId?: string) => void
  setSession?: (arg: { name: string; [key: string]: unknown }) => void
  // the snapshot lacks an edit made in the last 400 ms until this is called
  savePendingTrackEdits: () => void
  clearSelection: () => void
  version: string
  gitCommit?: string
  getTrackActionMenuItems?: (arg: {
    config: BaseTrackConfig
    view?: TrackActionView
  }) => MenuItem[]
  getTrackActions?: (arg: AnyTrackConfig, view?: TrackActionView) => MenuItem[]
  getTrackListMenuItems?: (
    arg: AnyTrackConfig,
    view?: TrackActionView,
  ) => MenuItem[]
  addAssembly?: (conf: Record<string, unknown>) => void
  addSessionAssembly?: (conf: Record<string, unknown>) => void
  sessionAssemblies?: BaseAssemblyConfigModel[]
  removeAssembly?: (name: string) => void
  canEditAssembly?: (name: string) => boolean
  editAssembly?: (name: string) => void
  textSearchManager?: TextSearchManager
  connections: BaseConnectionConfigModel[]
  deleteConnection?: (arg: BaseConnectionConfigModel) => void
  temporaryAssemblies?: BaseAssemblyConfigModel[]
  addTemporaryAssembly?: (arg: Record<string, unknown>) => void
  removeTemporaryAssembly?: (arg: string) => void
  sessionConnections?: BaseConnectionConfigModel[]
  sessionTracks?: AnyConfigurationModel[]
  trackConfigDeltas?: Record<
    string,
    { trackId: string; [key: string]: unknown }
  >
  // effective per-track config edits vs the base, and the action that drops them
  // (web session only; see SessionTracks / trackConfigDeltas)
  getTrackConfigChanges?: (trackId: string) => TrackConfigChange[]
  resetTrackConfiguration?: (trackId: string) => void
  connectionInstances?: ConnectionInstance[]
  connectionTrackConfigs?: Record<
    string,
    { connectionId: string; config: Record<string, unknown> }
  >
  connectionTextSearchAdapters?: Record<string, TextSearchAdapterConfig[]>
  setConnectionTextSearchAdapters?: (
    connectionId: string,
    indexes: TextSearchAdapterConfig[],
  ) => void
  makeConnection?: (arg: BaseConnectionConfigModel) => void
  breakConnection?: (arg: BaseConnectionConfigModel) => void
  captureConnectionTrack?: (trackId: string) => void
  pruneConnectionTrackConfig?: (trackId: string) => void
  hydrateConnection?: (connectionId: string) => void
  adminMode: boolean
  showWidget?: (widget: Widget) => void
  addWidget?: (
    typeName: string,
    id: string,
    initialState?: Record<string, unknown>,
    configuration?: { type: string },
  ) => Widget

  name: string
  id?: string
}
export function isSessionModel(thing: unknown): thing is AbstractSessionModel {
  return isSessionServices(thing)
}

/** abstract interface for a session allows editing configurations */
export interface SessionWithConfigEditing extends AbstractSessionModel {
  editConfiguration(
    configuration: AnyConfigurationModel,
    opts?: { expandedDisplayId?: string },
  ): void
  // persist an edited track snapshot (admins → jbrowse config in place, others
  // → a shareable delta in trackConfigDeltas against the same-id base config)
  updateTrackConfiguration(trackConf: {
    trackId: string
    [key: string]: unknown
  }): void
}
export function isSessionModelWithConfigEditing(
  t: unknown,
): t is SessionWithConfigEditing {
  return isSessionModel(t) && 'editConfiguration' in t
}

/**
 * A session that edits its tracks as deltas over a base it can hand back: what
 * a display compares its live config against to say whether a setting is the
 * reader's or the one the track was configured or added with.
 */
export interface SessionWithBaseTrackConfig extends AbstractSessionModel {
  baseTrackConfig(
    trackId: string,
  ): { trackId: string; [key: string]: unknown } | undefined
}
export function isSessionWithBaseTrackConfig(
  t: unknown,
): t is SessionWithBaseTrackConfig {
  return isSessionModel(t) && 'baseTrackConfig' in t
}

/**
 * A session that hands a shown track a private working copy of its config, so
 * a non-admin's quick edits land as deltas and never on the shared base
 * (ADR-032). `TrackConfigurationReference` resolves through it where it is
 * one, and through `getTrackById` otherwise.
 */
export interface SessionWithEditableTrackConfig extends AbstractSessionModel {
  getEditableTrackConfig(
    trackId: string,
    schemaType: IAnyType,
  ): AnyConfigurationModel | undefined
}
export function isSessionWithEditableTrackConfig(
  t: unknown,
): t is SessionWithEditableTrackConfig {
  return isSessionModel(t) && 'getEditableTrackConfig' in t
}

/**
 * The working copy `trackId` resolves to (ADR-032), through its track type's
 * own schema, which is the one a shown track's `configuration` reference
 * holds, so both reach one node. Re-resolves on every read: an undo or a
 * session restore replaces the working copy. Undefined when the session keeps
 * no working copies or nothing answers the id.
 */
export function getEditableTrackConfigById(session: unknown, trackId: string) {
  if (!isSessionWithEditableTrackConfig(session)) {
    return undefined
  }
  const type = session.getTrackById(trackId)?.type
  const schema =
    typeof type === 'string'
      ? getEnv<{ pluginManager: PluginManager }>(
          session,
        ).pluginManager.getTrackType(type).configSchema
      : undefined
  return schema ? session.getEditableTrackConfig(trackId, schema) : undefined
}

/**
 * abstract interface for a session that keeps a list of views, so that `addView`
 * appends and the view a launch came out of survives it.
 *
 * `AbstractViewContainer` alone does not say this. The single-view embedded
 * products satisfy it with a `views` getter that wraps their one `view` in a
 * fresh plain array and an `addView` that overwrites that view, so "Open in new
 * view" there would destroy the view it was offered from. A view list that is
 * itself part of the state tree is what tells the two apart: only a session
 * that stores its views can hold one more.
 */
export interface SessionWithMultipleViews extends AbstractSessionModel {
  views: AbstractViewModel[] & IStateTreeNode
}
export function isSessionWithMultipleViews(
  t: unknown,
): t is SessionWithMultipleViews {
  return isSessionModel(t) && isStateTreeNode(t.views)
}

/**
 * abstract interface for a session that can swap one of its views for a new one
 * of another type, in the slot the old view occupied.
 *
 * Separate from AbstractViewContainer rather than an optional member on it: the
 * single-view embedded products implement addView by destructively replacing
 * their one view, which is the same words for a different contract — there is
 * no slot and nothing to name. Only a real multi-view container can offer this,
 * and the guard is what a launcher asks before offering it.
 */
export interface SessionWithViewReplacement extends AbstractSessionModel {
  replaceView<N extends string>(
    view: AbstractViewModel,
    typeName: N,
    initialState?: NoInfer<ViewSnapshotInput<N>>,
  ): AbstractViewModel
}
export function isSessionWithViewReplacement(
  t: unknown,
): t is SessionWithViewReplacement {
  return isSessionModel(t) && 'replaceView' in t
}

/**
 * Whether `view` is a view a launcher can actually offer to swap out — i.e.
 * whether "Replace current view" would replace anything.
 *
 * Both halves are needed. The session must be able to replace a view at all,
 * and the view must be one of the session's OWN: a launcher resolves its source
 * with `getContainingView`, which inside a LinearSyntenyView (or a dotplot)
 * returns the row's inner LGV, and that view occupies no session slot. Replacing
 * it falls through to `addView`, so the button did what Submit does while saying
 * otherwise — the launched view appended below the untouched source. Asking this
 * instead leaves those cases with the one button that tells the truth.
 */
export function canReplaceView(
  session: AbstractViewContainer,
  view: AbstractViewModel | undefined,
): view is AbstractViewModel {
  return (
    view !== undefined &&
    isSessionWithViewReplacement(session) &&
    session.views.includes(view)
  )
}

/**
 * Open a launched view, either in the slot `replacing` occupies or appended.
 *
 * The branch every launcher that offers "Replace current view" would otherwise
 * write for itself, kept in one place with the guard it depends on. A session
 * that can't replace a view falls back to appending, so a caller passes the
 * source view unconditionally and never has to ask twice.
 */
export function addOrReplaceView<N extends string>({
  session,
  typeName,
  initialState,
  replacing,
}: {
  session: AbstractViewContainer
  typeName: N
  initialState?: NoInfer<ViewSnapshotInput<N>>
  replacing?: AbstractViewModel
}) {
  return replacing && isSessionWithViewReplacement(session)
    ? session.replaceView(replacing, typeName, initialState)
    : session.addView(typeName, initialState)
}

/**
 * abstract interface for a session that can publish a track config to the
 * shared catalog on behalf of whoever is looking.
 *
 * The capability the "Add track" workflows need, and nothing else: an admin's
 * track goes into the config.json every visitor is served. A feature standing a
 * track up on the user's behalf wants `SessionWithAddSessionTrack` below —
 * every session has that one, so reaching for this is a statement about the
 * workflow rather than a fallback when the other is missing.
 */
export interface SessionWithPublishTrackConf extends AbstractSessionModel {
  // returns the added config, or undefined if it was invalid (surfaced as a
  // snackbar) — see SessionTracks.publishTrackConf
  publishTrackConf(
    configuration: AnyConfigurationModel | SnapshotIn<AnyConfigurationModel>,
  ): AnyTrackConfig | undefined
}
export function isSessionWithPublishTrackConf(
  t: unknown,
): t is SessionWithPublishTrackConf {
  return (
    isSessionModel(t) &&
    'publishTrackConf' in t &&
    !('disableAddTracks' in t && t.disableAddTracks)
  )
}

/**
 * abstract interface for a session that keeps a user's own added/copied tracks
 * separate from the ones the config ships. `AbstractSessionModel` already
 * declares `sessionTracks` optionally; this is the narrowing a caller needs to
 * read it, and it lives here rather than in product-core so a plugin — in-tree
 * or external — can ask the question through the ABI it already depends on.
 */
export interface SessionWithSessionTracks extends AbstractSessionModel {
  sessionTracks: AnyConfigurationModel[]
}
export function isSessionWithSessionTracks(
  t: unknown,
): t is SessionWithSessionTracks {
  return isSessionModel(t) && 'sessionTracks' in t
}

/**
 * abstract interface for a session that can be given a track belonging to the
 * session itself.
 *
 * The default, and what a feature standing a track up on the user's behalf
 * wants: an admin opening a VCF in the SV inspector does not thereby mean to
 * publish it to every visitor. Every session mixin defines
 * `addSessionTrackConf`, so a false here means the host turned tracks off
 * (`disableAddTracks`) rather than that this product lacks a session scope —
 * the guard is about permission, not about capability.
 */
export interface SessionWithAddSessionTrack extends AbstractSessionModel {
  addSessionTrackConf(
    configuration: AnyConfigurationModel | SnapshotIn<AnyConfigurationModel>,
  ): AnyTrackConfig | undefined
}
export function isSessionWithAddSessionTrack(
  t: unknown,
): t is SessionWithAddSessionTrack {
  return (
    isSessionModel(t) &&
    'addSessionTrackConf' in t &&
    !('disableAddTracks' in t && t.disableAddTracks)
  )
}

/**
 * @deprecated ask `isSessionWithAddSessionTrack` for a track a feature stands
 * up on the user's behalf, or `isSessionWithPublishTrackConf` in an Add-track
 * workflow.
 *
 * Kept because a prebuilt plugin bundle links it by name off
 * `JBrowseExports['@jbrowse/core/util']` and cannot be recompiled, so dropping
 * the export makes its call `undefined is not a function` rather than failing a
 * build. It answers the session-scoped question, which is the one such a caller
 * wants before going on to `session.addTrackConf`.
 *
 * Nothing in tree may call it; `no-restricted-syntax` says so.
 */
export const isSessionWithAddTracks = isSessionWithAddSessionTrack

/** abstract interface for a session that allows adding session assemblies */
export interface SessionWithAddAssembly extends AbstractSessionModel {
  addSessionAssembly(conf: Record<string, unknown>): void
}
export function isSessionWithAddAssembly(
  t: unknown,
): t is SessionWithAddAssembly {
  return isSessionModel(t) && typeof t.addSessionAssembly === 'function'
}

/** abstract interface for a session that allows deleting track configs */
export interface SessionWithDeleteTrackConf extends AbstractSessionModel {
  deleteTrackConf(configuration: AnyTrackConfig): void
  // optional so a plugin's session with only deleteTrackConf still qualifies
  deleteTrackConfsWithUndo?(configurations: AnyTrackConfig[]): void
}
export function isSessionWithDeleteTrackConf(
  t: unknown,
): t is SessionWithDeleteTrackConf {
  return isSessionModel(t) && 'deleteTrackConf' in t
}

/**
 * a session that names a share service; an empty `shareURL` is one too, the
 * service relative to the page
 */
export interface SessionWithShareURL extends AbstractSessionModel {
  shareURL: string
}
export function isSessionWithShareURL(
  thing: unknown,
): thing is SessionWithShareURL {
  return (
    isSessionModel(thing) &&
    'shareURL' in thing &&
    typeof thing.shareURL === 'string'
  )
}

export interface Widget extends IStateTreeNode {
  type: string
  id: string
  view?: { id: string }
  /** a drawer width drawn in place of the saved one, without changing it */
  preferredDrawerWidth?: number
  setPreferredDrawerWidth?: (width: number) => void
  /** a width the drawer slides out to over the views, which keep theirs */
  overlayDrawerWidth?: number
  /** the widget's own rows atop the drawer header's ⋮ menu */
  drawerMenuItems?: () => readonly { label: string; onClick: () => void }[]
}

/** Minimal map interface compatible with both native Map and MST IMSTMap */
export interface WidgetMap<K, V> {
  size: number
  has(key: K): boolean
  get(key: K): V | undefined
  keys(): IterableIterator<K>
  values(): IterableIterator<V>
  entries(): IterableIterator<[K, V]>
  forEach(callbackfn: (value: V, key: K) => void): void
  [Symbol.iterator](): IterableIterator<[K, V]>
}

/** abstract interface for a session that manages widgets */
export interface SessionWithWidgets extends AbstractSessionModel {
  minimized: boolean
  visibleWidget?: Widget
  widgets: WidgetMap<string, Widget>
  activeWidgets: WidgetMap<string, Widget>
  hideAllWidgets: () => void
  addWidget(
    typeName: string,
    id: string,
    initialState?: Record<string, unknown>,
    configuration?: { type: string },
  ): Widget
  openWidget(
    typeName: string,
    id: string,
    initialState?: Record<string, unknown>,
    configuration?: { type: string },
  ): Widget
  showWidget(widget: Widget): void
  hideWidget(widget: Widget): void
}

/**
 * Which side of the main content the drawer sits on. A closed set rather than a
 * string: the drawer's three readers disagree about what an unrecognized value
 * means -- the grid template treats anything but `right` as a left column, the
 * resize handle treats anything but `left` as a right-hand one, and the app
 * shell renders the drawer only for an exact match, so a junk value left a
 * reserved column with nothing in it.
 */
export type DrawerPosition = 'left' | 'right'

/* only some sessions with widgets use a drawer widget */
export interface SessionWithDrawerWidgets extends SessionWithWidgets {
  drawerWidth: number
  /** the visible widget's preferred width when it has one, else `drawerWidth` */
  effectiveDrawerWidth: number
  /**
   * @param distance - px the handle travelled
   * @param availableWidth - width the drawer and the main area share, which
   * bounds the drawer. Defaults to the window, which is only the same thing in a
   * full-window app
   */
  resizeDrawer(distance: number, availableWidth?: number): number
  /**
   * @param availableWidth - the width the drawer and the main area share,
   * defaulting to the window's
   * @returns the width set, clamped
   */
  updateDrawerWidth(drawerWidth: number, availableWidth?: number): number
  minimizeWidgetDrawer(): void
  showWidgetDrawer: () => void
  /** whether the drawer column is on screen at all */
  drawerVisible: boolean
  drawerPosition: DrawerPosition
  setDrawerPosition(arg: DrawerPosition): void
  /** true while the visible widget is shown in a modal instead of the drawer */
  poppedOut: boolean
  popoutWidget(): void
  returnWidgetToDrawer(): void
  /** true on a host with no room for a drawer, where every widget is a modal */
  modalWidgets: boolean
  setModalWidgets(flag: boolean): void
  /** whether the visible widget is on screen in a modal */
  modalWidgetVisible: boolean
  closeModalWidget(): void
}

export function isSessionModelWithWidgets(
  thing: unknown,
): thing is SessionWithWidgets {
  return isSessionModel(thing) && 'widgets' in thing
}

export function isSessionWithDrawerWidgets(
  thing: unknown,
): thing is SessionWithDrawerWidgets {
  return isSessionModelWithWidgets(thing) && 'popoutWidget' in thing
}
/** a live connection instance held in a session's `connectionInstances` */
export interface ConnectionInstance {
  name: string
  connectionId: string
  tracks: TrackConfigEntry[]
  configuration: BaseConnectionConfigModel
  // true while the connection is fetching its tracks
  loading: boolean
}
/** a session that can turn connections on and off */
export interface SessionWithConnections extends AbstractSessionModel {
  connectionInstances: ConnectionInstance[]
  makeConnection: (arg: BaseConnectionConfigModel) => void
  breakConnection: (arg: BaseConnectionConfigModel) => void
  deleteConnection: (arg: BaseConnectionConfigModel) => void
}
export function isSessionModelWithConnections(
  thing: unknown,
): thing is SessionWithConnections {
  return isSessionModel(thing) && 'makeConnection' in thing
}

/** a session that can also add new connection configs */
export interface SessionWithConnectionEditing extends SessionWithConnections {
  addConnectionConf: (arg: AnyConfigurationModel) => BaseConnectionConfigModel
}
export function isSessionModelWithConnectionEditing(
  thing: unknown,
): thing is SessionWithConnectionEditing {
  return (
    isSessionModel(thing) &&
    'addConnectionConf' in thing &&
    !('disableAddTracks' in thing && thing.disableAddTracks)
  )
}

export interface SessionWithSessionPlugins extends AbstractSessionModel {
  sessionPlugins: (PluginDefinition & { name: string })[]
  addSessionPlugin: (plugin: PluginDefinition & { name: string }) => void
  removeSessionPlugin: (plugin: PluginDefinition) => void
}
export function isSessionWithSessionPlugins(
  thing: unknown,
): thing is SessionWithSessionPlugins {
  return isSessionModel(thing) && 'sessionPlugins' in thing
}

export interface PermanentPluginsSafeMode {
  reason: 'requested' | 'previousLaunchFailed'
  /** what was loading when the launch that failed did not finish */
  suspects: string[]
}

/**
 * A session whose product keeps a plugin list of its own, outside both the
 * config and the session — jbrowse-web's permanent plugins, stored in the
 * browser against the config being viewed, so an install survives a new session
 * and the next visit.
 *
 * The plugin store is the whole surface: the pin beside an installed plugin
 * writes the list, and an entry the load skipped is a row there with a switch
 * on it, which is what makes the safe mode below something a user can act on.
 */
export interface SessionWithPermanentPlugins extends AbstractSessionModel {
  permanentPlugins: (PluginDefinition & { disabled?: boolean })[]
  // set while the list is being skipped (safe mode), when adding to it would
  // take a plugin out of the session and load it nowhere
  permanentPluginsSafeMode: PermanentPluginsSafeMode | undefined
  /** answers whether the list could be saved */
  addPermanentPlugin: (plugin: PluginDefinition) => boolean
  removePermanentPlugin: (plugin: PluginDefinition) => void
  setPermanentPluginDisabled: (
    plugin: PluginDefinition,
    disabled: boolean,
  ) => void
  reloadWithPermanentPlugins: () => void
}
export function isSessionWithPermanentPlugins(
  thing: unknown,
): thing is SessionWithPermanentPlugins {
  return isSessionModel(thing) && 'permanentPlugins' in thing
}

/** abstract interface for a session that manages a global selection */
export interface SelectionContainer extends AbstractSessionModel {
  selection?: unknown
  selectionTrackId?: string
  setSelection(thing: unknown, trackId?: string): void
}
export function isSelectionContainer(
  thing: unknown,
): thing is SelectionContainer {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'selection' in thing &&
    'setSelection' in thing
  )
}

/** abstract interface for a session allows applying focus to views and widgets */
export interface SessionWithFocusedViewAndDrawerWidgets extends SessionWithDrawerWidgets {
  focusedViewId: string | undefined
  setFocusedViewId(id: string): void
}

/**
 * the slice of a view that the track-selector and add-track widgets write into:
 * a track list, the assemblies it may show tracks for, and the open/close
 * actions. A plain view is its own track container; a view that owns several
 * (the synteny view's per-level track lists) hands them out via
 * `trackContainerFor`.
 */
export interface TrackContainer {
  tracks: {
    configuration: { trackId: string }
    displays: { type: string; configuration: AnyConfigurationModel }[]
  }[]
  assemblyNames?: string[]
  /**
   * The trailing three are `showTrackGeneric`'s, and only the last has a caller
   * here: `addTrackFromWidget` passes a config the session must not keep. A
   * container that implements the one-argument form still satisfies this, and
   * drops the config — `showTrackGeneric` then finds no track by that id and
   * throws "Could not resolve identifier", which is a snackbar rather than a
   * silence.
   */
  showTrack: (
    trackId: string,
    initialSnapshot?: object,
    displayInitialSnapshot?: Record<string, unknown>,
    inlineConf?: Record<string, unknown>,
  ) => unknown
  /**
   * The sync pair still works on an unloaded display — it loads and shows a
   * tick later, returning undefined — so these are for a caller that needs
   * the track back.
   */
  launchTrack: (
    trackId: string,
    options?: LaunchTrackOptions,
  ) => Promise<unknown>
  launchToggleTrack: (trackId: string) => Promise<unknown>
  hideTrack: (trackId: string) => unknown
  toggleTrack: (trackId: string) => unknown
}

export function isTrackContainer(thing: unknown): thing is TrackContainer {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'tracks' in thing &&
    'showTrack' in thing &&
    'hideTrack' in thing
  )
}

/** minimum interface that all view state models must implement */
export interface AbstractViewModel {
  id: string
  type: string
  width: number
  minimized: boolean
  /**
   * Whether the view's container has its body in the DOM — see
   * `BaseViewModel.bodyMounted`. A display's phase excuses the first paint it
   * will never make while this is false.
   */
  bodyMounted: boolean
  /**
   * The same, counting the views this one is nested inside — a synteny row has
   * no container of its own to write `bodyMounted`, so that flag alone reads
   * `true` for a row whose whole stack is off screen — and false while the body
   * renders none of its displays (`rendersDisplays`). This is what a display's
   * phase asks.
   */
  effectiveBodyMounted: boolean
  /** See `BaseViewModel.rendersDisplays`. */
  rendersDisplays: boolean
  /** See `BaseViewModel.problems`. */
  problems: readonly ViewProblem[]
  addProblem(problem: ViewProblem): void
  setWidth(width: number): void
  setBodyMounted(flag: boolean): void
  setMinimized(flag: boolean): void
  displayName: string | undefined
  setDisplayName: (arg: string) => void
  menuItems: () => MenuItem[]
  assemblyNames?: string[]
  /**
   * a track container owned by this view, by its id. Only views holding more
   * than one track list implement it; for every other view the widget targets
   * the view itself.
   */
  trackContainerFor?: (id: string) => TrackContainer | undefined
  /**
   * the node a display in this view lays its regions out against, where that
   * is not the view's own box — the circular view's strip. A display's
   * foundation reads its host through `containingHost`, which answers this
   * before the view itself.
   */
  regionHost?: unknown
  /**
   * every track container this view owns INSTEAD of a `tracks` array of its
   * own. The synteny view is the only one: its tracks hang off the levels, one
   * per band, so anything walking `view.tracks` to reach a display finds
   * nothing there and reads a still-fetching synteny view as idle.
   * `trackContainerFor` cannot answer that — a walker has no id to ask with.
   */
  trackContainers?: TrackContainer[]
  /**
   * what this view contributes to the census of what is open: the tracks it
   * holds itself, and the views nested directly inside it. `BaseViewModel`
   * answers both with nothing, so a view declares what it owns instead of the
   * base reading properties whose meaning belongs to the view — see
   * `util/openViews.ts`, where the recursion over them lives.
   *
   * Required, like `bodyMounted`, so a stand-in that means to be enumerated
   * says so; the empty default means forgetting under-reports rather than
   * putting something that is not a track in front of the readiness marker.
   */
  ownTracks: AbstractTrackModel[]
  /** the views nested directly inside this one — see `ownTracks` */
  ownViews: AbstractViewModel[]
}
export function isViewModel(thing: unknown): thing is AbstractViewModel {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'width' in thing &&
    'setWidth' in thing
  )
}

export interface AbstractTrackModel {
  id: string
  displays: AbstractDisplayModel[]
  configuration: BaseTrackConfig
  minimized: boolean
  resizing: boolean
  setResizing: (flag: boolean) => void
  // Write the config to the session now rather than after the session's
  // debounced save; absent on a track model that does not persist edits.
  persistConfigurationNow?: () => void
  // The containing view's assembly this track is on; absent on a track model
  // that does not say.
  viewAssemblyName?: string
}

export function isTrackModel(thing: unknown): thing is AbstractTrackModel {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'configuration' in thing &&
    typeof thing.configuration === 'object' &&
    thing.configuration !== null &&
    'trackId' in thing.configuration &&
    !!thing.configuration.trackId
  )
}

export interface AbstractDisplayModel {
  id: string
  parentTrack: AbstractTrackModel
}
export function isDisplayModel(thing: unknown): thing is AbstractDisplayModel {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'configuration' in thing &&
    typeof thing.configuration === 'object' &&
    thing.configuration !== null &&
    'displayId' in thing.configuration &&
    !!thing.configuration.displayId
  )
}

export interface TrackViewModel extends AbstractViewModel {
  showTrack(trackId: string): void
  hideTrack(trackId: string): void
}
export function isTrackViewModel(thing: unknown): thing is TrackViewModel {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'showTrack' in thing &&
    'hideTrack' in thing
  )
}

/** minimum interface for the root MST model of a JBrowse app */
export interface AbstractRootModel {
  jbrowse: JBrowseConfigModel
  session?: AbstractSessionModel
  setSession?(arg: { name: string; [key: string]: unknown }): void
  setDefaultSession?(): void
  adminMode: boolean
  error?: unknown
}

/** root model with more included for the heavier JBrowse web and desktop app */
export interface AppRootModel extends AbstractRootModel {
  internetAccounts: BaseInternetAccountModel[]
  findAppropriateInternetAccount(
    location: UriLocation,
  ): BaseInternetAccountModel | undefined
  createEphemeralInternetAccount(
    internetAccountId: string,
    initialSnapshot: Record<string, unknown>,
    url: string,
  ): BaseInternetAccountModel
}

export function isAppRootModel(thing: unknown): thing is AppRootModel {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'findAppropriateInternetAccount' in thing
  )
}

export interface RootModelWithInternetAccounts extends AbstractRootModel {
  internetAccounts: BaseInternetAccountModel[]
  findAppropriateInternetAccount(
    location: UriLocation,
  ): BaseInternetAccountModel | undefined
}

export function isRootModelWithInternetAccounts(
  thing: unknown,
): thing is RootModelWithInternetAccounts {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'internetAccounts' in thing &&
    'findAppropriateInternetAccount' in thing
  )
}

/**
 * a root model that manages global menus. Every method records a contribution
 * that is applied when the menu opens, so none of them can report where the
 * item landed
 */
export interface AbstractMenuManager {
  appendMenu(menuName: string): void
  insertMenu(menuName: string, position: number): void
  insertInMenu(menuName: string, menuItem: MenuItem, position: number): void
  appendToMenu(menuName: string, menuItem: MenuItem): void
  appendToSubMenu(menuPath: string[], menuItem: MenuItem): void
  insertInSubMenu(
    menuPath: string[],
    menuItem: MenuItem,
    position: number,
  ): void
}
export function isAbstractMenuManager(
  thing: unknown,
): thing is AbstractMenuManager {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    'appendMenu' in thing &&
    'appendToSubMenu' in thing
  )
}
