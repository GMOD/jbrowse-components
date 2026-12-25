import { useImperativeHandle } from 'react'

import { LoadingEllipses } from '@jbrowse/core/ui'
import {
  useAsyncEngineLifecycle,
  useSessionObservers,
} from '@jbrowse/product-core'
import { observer } from 'mobx-react'

import JBrowseCircularGenomeView from '../JBrowseCircularGenomeView/index.ts'
import createViewState from '../createViewState.ts'

import type { ViewModel } from '../createModel/createModel.ts'
import type { CreateViewStateBaseOptions } from '../createViewState.ts'
import type { SessionObservers } from '@jbrowse/product-core'
import type { Ref } from 'react'

export interface CircularGenomeViewProps
  extends
    CreateViewStateBaseOptions,
    Pick<SessionObservers, 'onFeatureSelect' | 'onSessionChange'> {
  /** a genome hosted at genomes.jbrowse.org, or several, in place of `assembly` */
  jbrowseHub?: string | string[]
  // ref to the live engine, for imperative control after launch (showTrack,
  // ...). Good for firing an action from an event handler; a host that has to
  // *read* the engine while rendering — to disable its own button until the
  // view is up, to show what is on the ring — gets it a render too late, and
  // should build the engine with useCreateViewState
  ref?: Ref<ViewModel | undefined>
}

/**
 * Uncontrolled, prop-driven wrapper around the `viewState`-based
 * {@link JBrowseCircularGenomeView}. Props are initial values (like an input's
 * `defaultValue`): the engine is constructed once and later prop changes are
 * ignored. To swap assembly/plugins, remount via React `key`.
 *
 * `view` is the declarative input; for imperative control after launch take a
 * `ref` to the live engine. The `ref` arrives a render after mount, so a host
 * that needs the engine *during* render should call {@link useCreateViewState}
 * with the same options and render `<JBrowseCircularGenomeView>` itself — that
 * is this component's body, minus the ref.
 *
 * React owns the engine: it is destroyed, with its RPC worker threads and
 * autoruns, when the component unmounts or its `key` changes. A model taken
 * from the `ref` must not be used after that. Hiding the component inside
 * React's `<Activity>` destroys the engine too, and showing it again does not
 * rebuild it.
 */
const CircularGenomeView = observer(function CircularGenomeView({
  ref,
  onFeatureSelect,
  onSessionChange,
  ...rest
}: CircularGenomeViewProps) {
  // `view` is passed straight through: createViewState takes the same blob and
  // fills in the assembly name, so this component is the prop-shaped face of
  // that call and nothing about launching a view lives only here. With no view
  // the configured assembly is drawn anyway — a circular view's default is the
  // whole genome, unlike the linear product, where no view means the import
  // form.
  //
  // `useAsyncEngineLifecycle`, not `useState(() => …)`: StrictMode double-invokes
  // a state initializer and discards the second result, which for an engine is a
  // whole orphaned worker pool per mount.
  const state = useAsyncEngineLifecycle(() => createViewState(rest))

  useSessionObservers(state, { onFeatureSelect, onSessionChange })
  useImperativeHandle(ref, () => state, [state])

  return state ? (
    <JBrowseCircularGenomeView viewState={state} />
  ) : (
    <LoadingEllipses />
  )
})

export default CircularGenomeView
