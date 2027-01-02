import { pluralize } from '@jbrowse/core/util'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

const PreviewMessages = observer(function PreviewMessages({
  orphanIndexCount,
  warnings,
  skippedCount,
  needsSetupCount,
  needsIndexCount,
}: {
  orphanIndexCount: number
  warnings: string[]
  skippedCount: number
  needsSetupCount: number
  needsIndexCount: number
}) {
  return (
    <>
      {orphanIndexCount > 0 ? (
        <Typography variant="body2" color="textSecondary">
          {orphanIndexCount} index {pluralize(orphanIndexCount, 'file')} could
          not be matched to a data file and{' '}
          {pluralize(orphanIndexCount, 'was', 'were')} ignored
        </Typography>
      ) : null}
      {warnings.map(warning => (
        <Typography key={warning} variant="body2" color="warning">
          {warning}
        </Typography>
      ))}
      {skippedCount > 0 ? (
        <Typography variant="body2" color="error">
          {skippedCount} {pluralize(skippedCount, 'row')} with unrecognized
          types will not be added
        </Typography>
      ) : null}
      {needsSetupCount > 0 ? (
        <Typography variant="body2" color="warning">
          {needsSetupCount} {pluralize(needsSetupCount, 'row')}{' '}
          {pluralize(needsSetupCount, 'needs', 'need')} more than one assembly
          (a synteny file) and will not be added. Add{' '}
          {pluralize(needsSetupCount, 'it', 'them')} with the single-track form
        </Typography>
      ) : null}
      {needsIndexCount > 0 ? (
        <Typography variant="body2" color="warning">
          {needsIndexCount} {pluralize(needsIndexCount, 'row')}{' '}
          {pluralize(needsIndexCount, 'needs its', 'need their')} index file and
          will not be added. Drop the index in alongside its data file, and add
          files that share a name one at a time
        </Typography>
      ) : null}
    </>
  )
})

export default PreviewMessages
