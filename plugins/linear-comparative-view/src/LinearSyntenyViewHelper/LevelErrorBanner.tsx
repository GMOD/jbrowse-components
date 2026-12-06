import { ErrorBanner, GpuFallbackButton } from '@jbrowse/core/ui'
import {
  FileFixButton,
  firstFileFix,
} from '@jbrowse/display-kit/DisplayErrorBar'
import { observer } from 'mobx-react'

import type { LinearSyntenyViewHelperModel } from './stateModelFactory.ts'

/**
 * One banner stacks the GPU error and every display's fetch error, so Retry
 * has to undo whichever are present: `retry()` re-inits the backend,
 * `reload()` refires each display's fetch autorun. It used to pass `retry`
 * alone, so a PAF 404 with no GPU error rendered a banner with no button and
 * the only way out was reloading the tab.
 */
const LevelErrorBanner = observer(function LevelErrorBanner({
  model,
  error,
  gpuError,
  retry,
}: {
  model: LinearSyntenyViewHelperModel
  error: string
  gpuError: unknown
  retry: () => void
}) {
  const fileFix = firstFileFix(model.linearSyntenyDisplays)
  return (
    <ErrorBanner
      error={error}
      // gated on `gpuError`, NOT `error` — the latter is a joined string, and
      // the lost-context flag lives on the error object, so the predicate
      // would answer false for every real context loss and the button would
      // never appear. Retry is `retry` alone here: switching backend fixes the
      // GPU half, and a display's fetch error is not its to clear. The file
      // fix is the LGV error bar's.
      extraAction={
        <>
          <GpuFallbackButton error={gpuError} onRetry={retry} />
          {fileFix ? <FileFixButton fileFix={fileFix} /> : null}
        </>
      }
      onReset={() => {
        if (gpuError) {
          retry()
        }
        for (const d of model.linearSyntenyDisplays) {
          if (d.error) {
            d.reload()
          }
        }
      }}
    />
  )
})

export default LevelErrorBanner
