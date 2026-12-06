import ErrorBar from '@jbrowse/core/ui/ErrorBar'
import { Button } from '@mui/material'
import { observer } from 'mobx-react'

import BlockMsg from './BlockMsg.tsx'
import { fileFixAction } from './fileFixAction.ts'

import type { ErrorSource } from './chromeOverlaySlots.tsx'
import type { ErrorBarProps, OverlayAction } from '@jbrowse/display-ui'

export const FileFixButton = observer(function FileFixButton({
  fileFix,
}: {
  fileFix: OverlayAction
}) {
  return (
    <Button
      data-testid="file_fix_button"
      variant="outlined"
      color="inherit"
      size="small"
      sx={{ whiteSpace: 'nowrap', flexShrink: 0, alignSelf: 'center' }}
      onClick={fileFix.onClick}
    >
      {fileFix.label}
    </Button>
  )
})

/**
 * The error bar's file fix for a banner drawn outside the chrome, where one
 * banner can stand for several failed displays (the synteny level's): the fix
 * of the first failed model that has one. Its dialog names that track, and once
 * the track reloads the next one's fix takes its place. Data rather than a
 * button, so a banner can draw it as `FileFixButton` and an `ErrorBar` can take
 * it as its `fileFix`.
 */
export function firstFileFix(models: readonly ErrorSource[]) {
  return models
    .filter(model => model.error)
    .map(model => fileFixAction(model))
    .find(action => action !== undefined)
}

const DisplayErrorBar = observer(function DisplayErrorBar({
  error,
  onRetry,
  fileFix,
}: ErrorBarProps) {
  return onRetry ? (
    <ErrorBar
      error={error}
      onRetry={onRetry}
      extraAction={fileFix ? <FileFixButton fileFix={fileFix} /> : undefined}
    />
  ) : (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 10,
        pointerEvents: 'auto',
      }}
    >
      <BlockMsg
        severity="info"
        message={error instanceof Error ? error.message : String(error)}
      />
    </div>
  )
})

export default DisplayErrorBar
