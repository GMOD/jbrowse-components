// Re-exported from the published @jbrowse/capture, so the figure generator,
// the browser tests and outside scripts share one meaning of "finished
// rendering" and one callout overlay. See website/docs/agents_authoring.md.
export {
  PENDING_DISPLAYS,
  assemblyFromSession,
  assertValidAnnotations,
  clearAnnotations,
  delay,
  describeDisplays,
  displayCensusInPage,
  displayPainted,
  displaySettled,
  drawAnnotations,
  encodeSessionSpec,
  findChromeExecutable,
  isBrowserConsoleNoise,
  resolveAnchor,
  sessionSpecQuery,
  trackIdsFromSession,
  waitForAppSettled,
  waitForFrame,
  waitForJBrowseReady,
  waitForSelectorAttributed,
  waitForSession,
  withPageErrors,
} from '@jbrowse/capture'
export {
  ANNOTATION_OVERLAY_ID,
  assertOverlayDrawn,
  drawAnnotationOverlay,
  parseAnnotationLocus,
} from '@jbrowse/capture/annotationOverlay'
export {
  CALLOUT_FONT,
  CALLOUT_FONT_FAMILY,
  loadCalloutFontInPage,
} from '@jbrowse/capture/calloutFont'
export { graphNodePoint, locateGraphPane } from '@jbrowse/capture/graphAnchor'

export {
  waitForDisplayPhases,
  waitForLoadingComplete,
  waitForViewPhases,
} from './phaseWaits.ts'

export { BASE_CHROME_ARGS, chromeAtDpr } from './chromeArgs.ts'
export { createSecureTestServer, createTestServer } from './server.ts'
export { DESKTOP_VIEWPORT, smokeExamplesSite } from './examplesSmoke.ts'
export { measureDemoHeights } from './examplesDemoHeights.ts'
export {
  checkDemoAboveFold,
  checkDemoHeights,
  checkPluginTookEffect,
  checkRingsPainted,
  checkSessionUrlRoundTrip,
  checkTextContrast,
  checkTrackToggles,
} from './examplesChecks.ts'
export {
  buildDocIndex,
  findBrokenCrossLinks,
  findBrokenDocLinks,
  findLongDescriptions,
  findLongDocs,
  findLongPages,
  findOrphanDocs,
  runExamplesSiteChecks,
  suggestDocLinks,
} from './docLinks.ts'
export {
  hashFile,
  isVerdictStale,
  loadReport,
  saveReport,
  updateReport,
} from './reviewVerdicts.ts'
export {
  createVerdictRoutes,
  parseNameBody,
  parseVerdictBody,
  readBody,
  sendJson,
} from './reviewServer.ts'
export {
  buildReviewPage,
  createReviewBundle,
  serveReviewBundle,
} from './reviewBundle.ts'

export type {
  Annotation,
  AnnotationAnchor,
  PayloadAnnotation,
  ResolvedAnnotationAnchor,
} from '@jbrowse/capture/annotationOverlay'
export type { TestServerOptions } from './server.ts'
export type { SmokeOptions } from './examplesSmoke.ts'
export type { DemoHeightOptions } from './examplesDemoHeights.ts'
export type {
  BrokenCrossLink,
  BrokenLink,
  DocPage,
  DocSuggestion,
  LongProse,
} from './docLinks.ts'
export type { Verdict } from './reviewVerdicts.ts'
export type { VerdictRouteOptions } from './reviewServer.ts'
export type {
  ReviewBundle,
  ReviewBundleHost,
  ReviewBundleOptions,
} from './reviewBundle.ts'
