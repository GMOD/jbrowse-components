import { useImperativeHandle } from 'react'

import { LoadingEllipses } from '@jbrowse/core/ui'
import { useEventCallback } from '@jbrowse/core/util/useEventCallback'
import {
  useAsyncEngineLifecycle,
  useSessionObservers,
} from '@jbrowse/product-core'
import { observer } from 'mobx-react'

import JBrowseApp from '../JBrowseApp/index.ts'
import { createViewStateFromPropsAsync } from '../createViewStateFromProps.ts'

import type { ViewModel } from '../createModel.ts'
import type { CreateViewStateOptions } from '../createViewState.ts'
import type { PluginsUpdate } from '../rootModel/rootModel.ts'
import type { Config, PluginInput, SessionSnapshot } from '../types.ts'
import type { LocalFileInput, SessionObservers } from '@jbrowse/product-core'
import type { Ref } from 'react'

/**
 * One view to open at launch. `type` picks the view type and every setting is
 * written directly beside it — a LinearGenomeView's `assembly`/`loc`/`tracks`,
 * a LinearSyntenyView's or BreakpointSplitView's `views`, and any persisted
 * property of that view type. The same object a `config.json`'s
 * `defaultSession.views` entry takes.
 *
 * Open-shaped because the list is heterogeneous and a host may open a view type
 * from its own plugin: what a key means is the view type's business, and an
 * unrecognized one is reported at runtime by the view it was written on.
 */
export interface ManagedView {
  type: string
  id?: string
  [key: string]: unknown
}

export interface JBrowseProps extends SessionObservers {
  assemblies: Config['assemblies']
  tracks?: Config['tracks']
  connections?: Config['connections']
  internetAccounts?: Config['internetAccounts']
  aggregateTextSearchAdapters?: Config['aggregateTextSearchAdapters']
  configuration?: Config['configuration']
  plugins?: PluginInput[]
  /**
   * In-memory files, `name -> bytes`, that `tracks` may then refer to by that
   * name as if it were a URL — for a host whose data lives in a process rather
   * than at a URL (a notebook kernel, an R session), with no web server and no
   * CORS. They are read by byte range, so register an index under its
   * conventional sibling name (`peaks.bed.gz` + `peaks.bed.gz.tbi`) and the
   * file stays indexed: only the bytes the current view needs are touched.
   */
  localFiles?: LocalFileInput
  /** Builds the RPC worker; without it, data loads on the main thread: https://jbrowse.org/jb2/docs/embedded_components/#the-rpc-worker */
  makeWorkerInstance?: () => Worker
  // called when the plugin set changes (the plugin store, addSessionPlugin).
  // Hands back the plugins to load and the session to restore, so the host can
  // loadPlugins + remount; without it the change is only reported to the user.
  onPluginsUpdated?: CreateViewStateOptions['onPluginsUpdated']
  /** `{ show: false }` leaves out the app bar, `headerButtons` included */
  menuBar?: CreateViewStateOptions['menuBar']

  // declarative description of the session to open: the views to show, each
  // with its type and its settings written directly on it. mirrors a
  // config.json's defaultSession.views, so the same shape round-trips through
  // saved sessions
  views?: ManagedView[]
  sessionName?: string
  // a previously serialized session to restore instead — from decodeSession(),
  // or a getSnapshot(viewState.session) you stored yourself. Unlike `views`
  // (a launch description) this carries full state: navigation, open tracks,
  // per-display settings, widgets. `views` still describes what File → New
  // session returns to.
  session?: SessionSnapshot
  // your own controls in the app toolbar — a Share button, a link back to your
  // app. Only you know the URL your page is served at, so a link-building
  // button has to be yours; see encodeSession and the session-in-url example
  headerButtons?: React.ReactElement
  // ref to the live engine, for imperative control after launch
  // (session.addView, navToLocString, ...). Undefined until the engine is
  // built, which is a wait: the view and display types a session names are
  // loaded first.
  ref?: Ref<ViewModel | undefined>
}

/**
 * Uncontrolled, prop-driven wrapper around the `viewState`-based
 * {@link JBrowseApp}. Unlike the single-view products this is session-centric:
 * `views` lists the views to open at launch, each with its settings written
 * directly on it, or `session` restores a previously serialized one. Props are
 * initial values; the engine is built once (remount via React `key` to swap
 * assemblies/plugins), except that the callbacks are always the latest ones.
 * A build that fails throws from render, for an error boundary around this. For
 * imperative control after launch (session.addView,
 * navToLocString, ...) take a `ref` to the live engine.
 *
 * React owns the engine: it is destroyed, with its RPC worker threads and
 * autoruns, when the component unmounts or its `key` changes. A model taken
 * from the `ref` must not be used after that. Hiding the component inside
 * React's `<Activity>` destroys the engine too, and showing it again does not
 * rebuild it.
 */
const JBrowse = observer(function JBrowse({
  ref,
  headerButtons,
  ...opts
}: JBrowseProps) {
  const pluginsUpdated = useEventCallback((update: PluginsUpdate) => {
    opts.onPluginsUpdated?.(update)
  })
  // `useAsyncEngineLifecycle`, not `useState(() => …)`: StrictMode double-invokes
  // a state initializer and discards the second result, which for an engine is a
  // whole orphaned worker pool per mount. Async because `views`/`session` name
  // view and display types whose state models are loaded on demand.
  const state = useAsyncEngineLifecycle(() =>
    createViewStateFromPropsAsync({
      ...opts,
      onPluginsUpdated: opts.onPluginsUpdated ? pluginsUpdated : undefined,
    }),
  )

  useSessionObservers(state, opts)
  useImperativeHandle(ref, () => state, [state])

  return state ? (
    <JBrowseApp viewState={state} headerButtons={headerButtons} />
  ) : (
    <LoadingEllipses />
  )
})

export default JBrowse
