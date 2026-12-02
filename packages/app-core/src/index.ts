export {
  App,
  DialogQueue,
  preloadAppFrame,
  preloadAppShell,
} from './ui/index.ts'
export { acceptsFileDrop, webFileDropRoutes } from './FileDrop/index.ts'
export type { FileDropRoutes } from './FileDrop/index.ts'
export { HistoryManagementMixin } from './HistoryManagement/index.ts'
export {
  DEFAULT_SHARE_URL,
  JBrowseConfigF,
  resolveShareUrl,
} from './JBrowseConfig/index.ts'
export { JBrowseModelF } from './JBrowseModel/index.ts'
export { AssembliesMixin } from './Assemblies/index.ts'
export { AppSessionMixin, AppSessionModel } from './AppSession/index.ts'
export type { AppSessionRoot, UndoHistory } from './AppSession/index.ts'
export { RootAppMenuMixin } from './RootMenu/index.ts'
export {
  PluginsUpdatedMixin,
  loadedFromEntry,
  onPluginsUpdated,
} from './PluginsUpdated/index.ts'
export { WorkspaceLayoutMixin } from './WorkspaceLayout/index.ts'
export type {
  WorkspaceLayoutMixinType,
  WorkspaceLayout,
  LayoutTree,
  PanelNode,
  TabNode,
  // named by the emitted BaseWebSession/sessionModel declarations, whose
  // `applyLayoutSpec`/`setPendingMove`/`tileViews`/`findTab` signatures tsc
  // otherwise serializes as a `src/` path a published tarball doesn't ship
  LayoutSpecNode,
  PendingMove,
  TileMode,
  TabHome,
} from './WorkspaceLayout/index.ts'
export {
  addSessionTracks,
  buildLgvInit,
  hubConnectionSpec,
  hubLinkSpec,
  loadLinkSpec,
  loadSessionSpec,
  parseConfigUrl,
  parseSessionSnapshotUrl,
  parseSessionSpec,
  parseSessionSpecUrl,
  parseSessionTracks,
  readHubUrlParam,
  readNavParam,
  readTracklistParam,
} from './SessionSpec/index.ts'
export type {
  LayoutNode,
  LinkSpec,
  ParsedSessionSnapshotUrl,
  ParsedSessionSpec,
  SessionSpec,
  ViewSpec,
} from './SessionSpec/index.ts'
// URL params, for the two products that own their page (web, desktop). An
// embedded product must not rewrite its host's URL — see queryParams.ts
export {
  deleteQueryParams,
  queryParamsHref,
  readAllQueryParams,
  readQueryParams,
  setQueryParams,
  useQueryParam,
} from './queryParams.ts'
export { createPluginCrashMarker } from './pluginCrashMarker.ts'
export { processMutableMenuActions, resolveMenus } from './menus.ts'
export { createAutosaveReporter } from './autosaveReporter.ts'
export { formatSessionSummary, summarizeSession } from './sessionSummary.ts'
export type { SessionSummary } from './sessionSummary.ts'
export type { Menu, MenuAction } from './menus.ts'
export {
  AGENT_DOCS_URL,
  AGENT_SKILLS_URL,
  ConnectAgentDialog,
  commandLineAgentRoute,
  inPageAgentRoute,
} from './ConnectAgent/index.ts'
export type { AgentRoute, AgentSnippet } from './ConnectAgent/index.ts'
// The helper library an agent drives the app through: desktop serves it to
// run_javascript over MCP, web hands it to the page as window.jb
export {
  createJbApi,
  drainPageErrors,
  ensureReExports,
  safeJson,
  sessionOf,
  undeliveredNotifications,
  waitReady,
  watchPageErrors,
} from './JbApi/index.ts'
export type { JbApi, PageError } from './JbApi/index.ts'
export { default as AppWidgetsPlugin } from './AppWidgets/index.ts'
export {
  aboutMenuItem,
  assemblyManagerMenuItem,
  exportSessionMenuItem,
  helpMenuItem,
  importSessionMenuItem,
  newSessionMenuItem,
  pluginStoreMenuItem,
  redoMenuItem,
  undoMenuItem,
} from './AppWidgets/menuItems.ts'
export { getOrCreateJobsListWidget } from './AppWidgets/JobsListWidget/getOrCreateJobsListWidget.ts'
export type {
  JobInput,
  JobsListModel,
} from './AppWidgets/JobsListWidget/model.ts'
export type { JobState } from './AppWidgets/JobsListWidget/jobModel.ts'
export {
  WebSessionConnectionsMixin,
  isWebSessionWithConnections,
} from './WebSession/SessionConnections.ts'
export type { WebSessionWithConnections } from './WebSession/SessionConnections.ts'
export {
  BaseWebSession,
  BaseWebSessionModel,
} from './WebSession/BaseWebSession.ts'
export { byLastUsedDesc, sessionLastUsed } from './WebSession/WebRootModel.ts'
export type {
  AbstractJBrowseModel,
  AbstractWebRootModel,
  AbstractWebSessionDbRootModel,
  SessionMetadata,
} from './WebSession/WebRootModel.ts'
export { WebSessionManagementMixin } from './WebSession/WebSessionManagement.ts'
