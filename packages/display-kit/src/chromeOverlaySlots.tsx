import { isRegionTooLargeError } from '@jbrowse/core/rpc/byteBudget'
import { gpuFallbackAction } from '@jbrowse/core/ui/gpuFallback'
import { isLiveModel, tooLargeBannerText } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import { fileFixAction } from './fileFixAction.ts'

import type { DisplayChromeOverlays } from '@jbrowse/display-ui'

/** What the error slot reads: a failed fetch, and the way to run it again. */
export interface ErrorSource {
  error: unknown
  reload: () => void
  /** the display whose settings section "All settings..." opens expanded */
  configuration?: { displayId: string }
}

/** What the too-large slot reads. */
export interface TooLargeSource {
  regionTooLargeReason: string
  zoomCanReleaseGate: boolean
  /** the banner's advice in place of zooming in, where zooming shrinks no fetch */
  tooLargeRelease?: string
  forceLoad: () => void
}

/** What the loading and background-progress slots read. */
export interface StatusSource {
  statusMessage?: string
  statusProgress?: number
  fetchCanceled?: boolean
  cancelFetchByUser?: () => void
  reload?: () => void
}

// Each slot reads the display model for one overlay and hands it plain values,
// so a status tick re-renders that slot and not the chrome around it, and
// every overlay set gets the same rules: a byte-gate error offers no Retry, and
// a button pressed after the track closed calls nothing.

/**
 * The Retry a failed fetch offers, or none where a retry cannot clear it (the
 * byte gate tripped inside the fetch) or the model has no `reload`. Every
 * surface that draws an error asks here, the ones that cannot draw an
 * `ErrorBar` included (a circular ring's arc text).
 */
export function errorRetry(model: { error?: unknown; reload?: () => void }) {
  return isRegionTooLargeError(model.error) || !model.reload
    ? undefined
    : () => {
        if (isLiveModel(model)) {
          model.reload?.()
        }
      }
}

export const ErrorBarSlot = observer(function ErrorBarSlot({
  model,
  ErrorBar,
}: {
  model: ErrorSource
  ErrorBar: DisplayChromeOverlays['ErrorBar']
}) {
  const { error } = model
  return error ? (
    <ErrorBar
      error={error}
      onRetry={errorRetry(model)}
      fileFix={fileFixAction(model)}
    />
  ) : null
})

/** What the render-error slot reads. */
export interface RenderErrorSource {
  renderError: unknown
  height: number
}

/**
 * `onRetry` is the backend hook's re-init, which checks the model is live
 * itself. The Canvas2D fallback is decided here, so a set that draws
 * `gpuFallback` offers it exactly when it would help.
 */
export const RenderErrorSlot = observer(function RenderErrorSlot({
  model,
  RenderError,
  onRetry,
}: {
  model: RenderErrorSource
  RenderError: DisplayChromeOverlays['RenderError']
  onRetry: () => void
}) {
  const { renderError, height } = model
  return (
    <RenderError
      error={renderError}
      height={height}
      onRetry={onRetry}
      gpuFallback={gpuFallbackAction(renderError, onRetry)}
    />
  )
})

export const TooLargeSlot = observer(function TooLargeSlot({
  model,
  TooLarge,
}: {
  model: TooLargeSource
  TooLarge: DisplayChromeOverlays['TooLarge']
}) {
  return (
    <TooLarge
      message={tooLargeBannerText(model.regionTooLargeReason, {
        zoomCanRelease: model.zoomCanReleaseGate,
        release: model.tooLargeRelease,
      })}
      onForceLoad={() => {
        if (isLiveModel(model)) {
          model.forceLoad()
        }
      }}
    />
  )
})

export const LoadingSlot = observer(function LoadingSlot({
  model,
  Loading,
  visible,
  immediate,
}: {
  model: StatusSource
  Loading: DisplayChromeOverlays['Loading']
  visible: boolean
  immediate?: boolean
}) {
  return (
    <Loading
      visible={visible}
      immediate={immediate}
      message={model.statusMessage}
      progress={model.statusProgress}
      canceled={model.fetchCanceled}
      onCancel={
        model.cancelFetchByUser
          ? () => {
              if (isLiveModel(model)) {
                model.cancelFetchByUser?.()
              }
            }
          : undefined
      }
      onRetry={
        model.reload
          ? () => {
              if (isLiveModel(model)) {
                model.reload?.()
              }
            }
          : undefined
      }
    />
  )
})

/** The chip for a status message set while the phase is `ready`. */
export const BackgroundProgressSlot = observer(function BackgroundProgressSlot({
  model,
  BackgroundProgress,
  visible,
}: {
  model: StatusSource
  BackgroundProgress: DisplayChromeOverlays['BackgroundProgress']
  visible: boolean
}) {
  return visible && model.statusMessage ? (
    <BackgroundProgress
      message={model.statusMessage}
      progress={model.statusProgress}
    />
  ) : null
})
