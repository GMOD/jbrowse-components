export type { AssertExtends, AssertNotAny } from './assertExtends.ts'
export { asRoot, asSession } from './siblingCast.ts'
export { scheduleDetachedDestroy } from '@jbrowse/core/util'

export {
  BaseRootModelFactory,
  FormatAboutConfigSchemaFactory,
  FormatDetailsConfigSchemaFactory,
  HierarchicalConfigSchemaFactory,
  InternetAccountsRootModelMixin,
  PreferencesConfigSchemaFactory,
  connectionConfActions,
  createConfigModel,
  expandLooseCatalog,
  dropRetiredAccounts,
  openConnectionMenuItem,
  openTrackMenuItem,
  preferencesMenuItem,
} from './RootModel/index.ts'
export type {
  BaseRootModel,
  BaseRootModelType,
  RootSession,
  RootConfigurationSnapshot,
  RootModelWithInternetAccounts,
  RootModelWithInternetAccountsType,
} from './RootModel/index.ts'

export {
  BaseSessionModel,
  assertNotReaddedDifferently,
  ConnectionManagementSessionMixin,
  DrawerWidgetSessionMixin,
  MultipleViewsSessionMixin,
  PreferencesSessionMixin,
  ReferenceManagementSessionMixin,
  SessionTracksManagerSessionMixin,
  ThemeManagerSessionMixin,
  TrackMenuItemsSessionMixin,
  TrackMenuSessionMixin,
  focusView,
  viewHoldsFocus,
  getShareableSessionSnapshot,
  copyTrackSnapshot,
  finalizeSession,
  displayForms,
  hydratedAssemblyForm,
  isBaseSession,
  isSessionWithConnections,
  storedThemeArgs,
  trackActionItems,
} from './Session/index.ts'
export type {
  AssemblyForm,
  AssemblySnapshot,
  AssertSessionModel,
  BaseSession,
  BaseSessionRoot,
  BaseSessionType,
  ConnectionTrackConfigEntry,
  DeletedTrack,
  EditableTrackConfig,
  PlainTrackConfig,
  ReferringNode,
  SessionWithConnections,
  SessionWithConnectionsType,
  SessionWithDrawerWidgets,
  SessionWithDrawerWidgetsType,
  SessionWithMultipleViews,
  SessionWithMultipleViewsType,
  SessionWithReferenceManagement,
  SessionWithReferenceManagementType,
  SessionWithSessionTracks,
  SessionWithSessionTracksType,
  SessionWithThemes,
  SessionWithThemesType,
  ThemeModeSelection,
  TrackSnapshot,
} from './Session/index.ts'

export {
  AboutDialog,
  AppReadyMarker,
  DialogQueue,
  Drawer,
  DrawerControls,
  DrawerHeader,
  DrawerWidget,
  DrawerWidgetSelector,
  ModalWidget,
  PreferencesDialog,
  WidgetBody,
  drawerGridTemplateColumns,
} from './ui/index.ts'
export type {
  AboutPanelProps,
  PreferencesDialogSession,
  PreferencesPanelDescriptor,
} from './ui/index.ts'

export { initializeWorker } from './rpcWorker.ts'
export { embeddedRpcOptions, toPluginLoadRecord } from './pluginInput.ts'
export type { PluginInput } from './pluginInput.ts'
export {
  createNamingFailedPlugins,
  loadRuntimePlugins,
  notifyPluginLoadFailures,
} from './loadPlugins.ts'
export type { LoadPluginsArgs } from './loadPlugins.ts'
export {
  decodeSessionFromUrl,
  encodeSessionToUrl,
  isSessionSnapshot,
} from './sessionUrl.ts'
export type { SessionSnapshot, SharedSessionSource } from './sessionUrl.ts'
// in-memory files as tracks, for hosts whose data lives in a process rather
// than at a URL (a notebook kernel, an R session) — read by byte range, so an
// indexed file stays indexed
export {
  normalizeAdapterSnapshots,
  registerLocalFiles,
  resolveLocalConfig,
  resolveLocalFileUris,
} from './localFiles.ts'
export type { LocalFileInput } from './localFiles.ts'
export { searchIndexKey } from '@jbrowse/core/util/expandLooseSearchIndex'
export { withHostOverrides } from './controllerTracks.ts'
export type { TrackInput } from './controllerTracks.ts'
// the lifecycle behind each single-view product's imperative controller
export { createEmbeddedController } from './embeddedController.ts'
// hub names, sequence URIs and hub configs -> assembly configs, so every
// product takes the same assembly vocabulary
export {
  ONE_GENOME_SOURCE,
  genomesOf,
  resolveAssemblies,
  resolveAssembly,
} from './resolveAssemblies.ts'
export type { AssemblyInput, ResolvedAssemblies } from './resolveAssemblies.ts'
// engine teardown, for a host that builds and discards engines — React unmount
// alone leaves the RPC workers and autoruns running
export { destroyViewState } from './destroyViewState.ts'
export { warnUnknownOptions } from './warnUnknownOptions.ts'
export { assertOpensSynchronously } from './assertOpensSynchronously.ts'
// the two halves of "React owns this engine", both of which have a StrictMode
// trap in them that the obvious spelling walks straight into
export {
  useAsyncEngineLifecycle,
  useCreateOnce,
  useCreateOnceAsync,
} from './useEngineLifecycle.ts'
// the JS -> host direction of an embedded controller: where each view is
// looking, what got selected, and the layout as plain JSON
export { getSessionSnapshot, observeSession } from './observeSession.ts'
export type {
  ObservedRoot,
  SessionObservers,
  ViewLocation,
} from './observeSession.ts'
export { useSessionObservers } from './useSessionObservers.ts'
export {
  migrateSessionSnapshot,
  migratedDisplayInstanceKeys,
} from './sessionMigrations/index.ts'
// named by the emitted session model declarations (heldForMissingPlugins)
export type { HeldNode } from './pruneUnbuildableNodes.ts'
export { dropUnloadableTracks } from './sessionUtils.ts'
export { namedAsCopy } from './sessionCopy.ts'
export type { DroppedSessionNode } from './sessionUtils.ts'
export { default as EmbeddedViewContainer } from './embedded/EmbeddedViewContainer.tsx'
export { createEmbeddedRootModel } from './embedded/createEmbeddedRootModel.ts'
// an embed answers the keyboard only while the reader is in it
export { HoldsKeysMixin } from './embedded/HoldsKeysMixin.ts'
export { useHoldsKeys } from './embedded/useHoldsKeys.ts'
export { EmbeddedSessionMixin } from './embedded/EmbeddedSessionMixin.ts'
export type { EmbeddedSessionParent } from './embedded/EmbeddedSessionMixin.ts'
export { EmbeddedSessionThemeMixin } from './embedded/EmbeddedSessionThemeMixin.ts'
