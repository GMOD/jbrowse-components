import { useImperativeHandle } from 'react'

import { LoadingEllipses } from '@jbrowse/core/ui'
import { useAsyncEngineLifecycle } from '@jbrowse/product-core'
import { observer } from 'mobx-react'

import JBrowseLinearGenomeView from '../JBrowseLinearGenomeView/index.ts'
import { createViewStateAsync } from '../createViewState.ts'
import { useSessionObservers } from '../sessionObservers.ts'

import type { ViewModel } from '../createModel/createModel.ts'
import type { CreateViewStateBaseOptions } from '../createViewState.ts'
import type { LinearSessionObservers } from '../sessionObservers.ts'
import type { Ref } from 'react'

export interface LinearGenomeViewProps
  extends CreateViewStateBaseOptions, LinearSessionObservers {
  /** a genome hosted at genomes.jbrowse.org, in place of `assembly` */
  jbrowseHub?: string
  // ref to the live engine, for imperative control after launch
  // (navToLocString, showTrack, ...). Good for firing an action from an event
  // handler; a host that has to *read* the engine while rendering — to disable
  // its own button until the view is up, to show what is on screen — gets it a
  // render too late, and should build the engine with useCreateViewState
  ref?: Ref<ViewModel | undefined>
}

/**
 * Uncontrolled, prop-driven wrapper around the `viewState`-based
 * {@link JBrowseLinearGenomeView}. Props are initial values (like an input's
 * `defaultValue`): the engine is constructed once and later prop changes are
 * ignored. To swap assembly/plugins, remount via React `key`.
 *
 * `view` is the declarative input; for imperative control after launch take a
 * `ref` to the live engine. The `ref` arrives a render after mount, so a host
 * that needs the engine *during* render should call {@link useCreateViewState}
 * with the same options and render `<JBrowseLinearGenomeView>` itself — that is
 * this component's body, minus the ref.
 *
 * React owns the engine: it is destroyed, with its RPC worker threads and
 * autoruns, when the component unmounts or its `key` changes. A model taken
 * from the `ref` must not be used after that. Hiding the component inside
 * React's `<Activity>` destroys the engine too, and showing it again does not
 * rebuild it.
 */
const LinearGenomeView = observer(function LinearGenomeView({
  ref,
  onLocationChange,
  onFeatureSelect,
  onSessionChange,
  ...rest
}: LinearGenomeViewProps) {
  // `useAsyncEngineLifecycle`, not `useState(() => …)`: StrictMode double-invokes
  // a state initializer, which orphans a whole worker pool. Built in
  // an effect, so a server render (Next.js prerender) builds no engine.
  const state = useAsyncEngineLifecycle(() => createViewStateAsync(rest))

  useSessionObservers(state, {
    onLocationChange,
    onFeatureSelect,
    onSessionChange,
  })
  useImperativeHandle(ref, () => state, [state])

  return state ? (
    <JBrowseLinearGenomeView viewState={state} />
  ) : (
    <LoadingEllipses />
  )
})

export default LinearGenomeView
