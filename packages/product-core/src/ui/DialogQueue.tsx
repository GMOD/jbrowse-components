import { Suspense, lazy } from 'react'

import { ErrorBoundary } from '@jbrowse/core/ui/ErrorBoundary'
import { observer } from 'mobx-react'

import type { DialogHost } from '@jbrowse/core/util'

const DialogErrorFallback = lazy(() => import('./DialogErrorFallback.tsx'))

interface DialogQueueSession extends Pick<
  DialogHost,
  'DialogComponent' | 'DialogProps'
> {
  removeActiveDialog: () => void
}

const entryKeys = new WeakMap<object, number>()
let lastEntryKey = 0

/** A React key per queue entry, whose props object is its own. */
function entryKey(props: object | undefined) {
  if (!props) {
    return undefined
  }
  const key = entryKeys.get(props) ?? ++lastEntryKey
  entryKeys.set(props, key)
  return key
}

/**
 * The session's dialog, and the boundary that keeps a dialog that throws from
 * being an application-wide failure.
 *
 * `core/ui/Dialog` already wraps its own CHILDREN, which covers a dialog body
 * that throws. It cannot cover the dialog component's own render, and that is
 * where the reachable case is: a launch dialog resolves its source with
 * `getSession` / `getContainingView` off a track, and "Replace current view"
 * destroys the view that track lives in. This queue renders under `App` and
 * `EmbeddedViewContainer`, above every per-view boundary, so without this the
 * next one up is jbrowse-web's fatal-error dialog, which takes every view the
 * user had open, or for an embedded view the host page's own tree. ADR-069,
 * and `cancer_sv/multihop_split_view` is the figure it took.
 *
 * Keyed on the queue entry, so the next one starts fresh: without its banner,
 * and without what was typed into the dialog before it, when both are the same
 * component.
 */
const DialogQueue = observer(function DialogQueue({
  session,
}: {
  session: DialogQueueSession
}) {
  const { DialogComponent, DialogProps } = session
  return DialogComponent ? (
    <ErrorBoundary
      key={entryKey(DialogProps)}
      FallbackComponent={({ error }) => (
        <Suspense fallback={null}>
          <DialogErrorFallback
            error={error}
            onClose={() => {
              session.removeActiveDialog()
            }}
          />
        </Suspense>
      )}
    >
      <Suspense fallback={null}>
        <DialogComponent {...DialogProps} />
      </Suspense>
    </ErrorBoundary>
  ) : null
})

export default DialogQueue
