import { warnUnknownOptions } from '@jbrowse/product-core'

import { createViewStateAsync } from './createViewState.ts'

import type { JBrowseProps, ManagedView } from './JBrowse/index.ts'
import type { SessionSnapshot } from './types.ts'

/**
 * A declarative description of the app to mount. This is the framework-agnostic
 * twin of the `<JBrowse>` React component's props: `views` lists the views to
 * open, each with its settings written directly on it — the same shape a
 * `config.json`'s `defaultSession.views` uses, so a single vocabulary describes
 * a linear genome view, a synteny view, a dotplot, and so on:
 *
 * ```js
 * createApp(el, {
 *   assemblies: [hg38, mm39],
 *   tracks: [{ trackId: 'hg38_mm39.paf', ...paf }],
 *   views: [
 *     {
 *       type: 'LinearSyntenyView',
 *       views: [{ assembly: 'hg38' }, { assembly: 'mm39' }],
 *       tracks: ['hg38_mm39.paf'],
 *     },
 *   ],
 * })
 * ```
 */
// `headerButtons` is dropped along with `ref`: both are React values, and this
// is the shape a host that doesn't write JSX passes in.
export interface CreateAppOptions extends Omit<
  JBrowseProps,
  'ref' | 'headerButtons'
> {}

// The `views`-derived session, narrowed from the open SessionSnapshot shape so
// viewsToSession's mapping is checked. Assignable to SessionSnapshot (whose
// index signature it inherits), so it drops straight into createViewState.
export interface AppSessionSnapshot extends SessionSnapshot {
  views?: (ManagedView & { id: string })[]
}

// Turn the declarative `views` list into a session snapshot, defaulting each
// view's id. Pure (no engine/DOM) so the mapping is unit-testable.
//
// The entry is carried over whole rather than picked apart: a view's settings
// live directly on it, so naming the keys here would be this file deciding what
// each of the seven view types accepts. A key the view does not know is
// reported by the view, once, on attach.
export function viewsToSession(
  sessionName: string,
  views: ManagedView[] | undefined,
): AppSessionSnapshot {
  return {
    name: sessionName,
    ...(views?.length
      ? {
          views: views.map((view, i) => ({
            ...view,
            id: view.id ?? `view-${i}`,
          })),
        }
      : {}),
  }
}

/**
 * Build the engine from the declarative props, for the two entry points that
 * accept them: <JBrowse> and createApp. Asynchronous because the config or
 * session may name lazily loaded view types — see `createViewStateAsync`.
 */
export function createViewStateFromPropsAsync(opts: CreateAppOptions) {
  return createViewStateAsync(viewStateOptionsFromProps(opts))
}

function viewStateOptionsFromProps(opts: CreateAppOptions) {
  const {
    assemblies,
    tracks,
    connections,
    internetAccounts,
    aggregateTextSearchAdapters,
    configuration,
    plugins,
    makeWorkerInstance,
    onPluginsUpdated,
    views,
    session,
    sessionName = 'session',
    localFiles,
    menuBar,
    // read by observeSession
    onLocationChange: _onLocationChange,
    onFeatureSelect: _onFeatureSelect,
    onSessionChange: _onSessionChange,
    ...unread
  } = opts
  warnUnknownOptions('JBrowse', unread)
  return {
    config: {
      assemblies,
      tracks,
      connections,
      internetAccounts,
      aggregateTextSearchAdapters,
      configuration,
      // `views` describes the app's own starting state, so it stays the
      // defaultSession even when a restored `session` opens instead — File →
      // New session then returns here rather than to the restored one. With no
      // views given, the session opens empty but still honors `sessionName`.
      defaultSession: viewsToSession(sessionName, views),
    },
    session,
    plugins,
    onPluginsUpdated,
    makeWorkerInstance,
    menuBar,
    // forwarded rather than resolved here: the substitution needs the plugin
    // manager (to expand a `{ type, uri }` adapter into the location keys it
    // then rewrites), and that does not exist until createViewState builds it
    localFiles,
  }
}
