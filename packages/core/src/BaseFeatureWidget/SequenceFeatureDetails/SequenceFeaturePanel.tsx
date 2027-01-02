import { Suspense, lazy } from 'react'

import Help from '@mui/icons-material/Help'
import { Button, FormControl, IconButton } from '@mui/material'
import { observer } from 'mobx-react'

import { LoadingEllipses } from '../../ui/index.ts'
import { getDialogHost, getSession } from '../../util/index.ts'
import { makeStyles } from '../../util/tss-react/index.ts'
import { panelAssemblyName } from './panelAssemblyName.ts'

import type { SimpleFeatureSerialized } from '../../util/index.ts'
import type { FeatureDetailsModel } from '../types.tsx'
import type { TranscriptPick } from './useTranscriptPick.ts'

// lazies
const SequenceFeatureDetails = lazy(
  () => import('./SequenceFeatureDetails.tsx'),
)
const HelpDialog = lazy(() => import('./dialogs/HelpDialog.tsx'))

const useStyles = makeStyles()(theme => ({
  formControl: {
    margin: 0,
  },

  container: {
    marginTop: theme.spacing(4),
    marginBottom: theme.spacing(4),
  },
}))

// display the stitched-together sequence of a gene's CDS, cDNA, or protein
// sequence. this is a best effort and weird genomic phenomena could lead these
// to not be 100% accurate
const SequenceFeaturePanel = observer(function SequenceFeaturePanel({
  model,
  feature,
  transcriptPick,
}: {
  model: FeatureDetailsModel
  feature: SimpleFeatureSerialized
  transcriptPick: TranscriptPick
}) {
  const { classes } = useStyles()
  const { shown } = model.sequenceFeatureDetails
  const session = getSession(model)

  return (
    <div className={classes.container}>
      <FormControl className={classes.formControl}>
        <Button
          variant="contained"
          onClick={() => {
            model.sequenceFeatureDetails.setShown(!shown)
          }}
        >
          {shown ? 'Hide feature sequence' : 'Show feature sequence'}
        </Button>
      </FormControl>

      <IconButton
        aria-label="Feature sequence help"
        onClick={() => {
          getDialogHost(model).queueDialog(handleClose => [
            HelpDialog,
            {
              model: model.sequenceFeatureDetails,
              handleClose,
            },
          ])
        }}
      >
        <Help />
      </IconButton>
      {shown ? (
        <Suspense fallback={<LoadingEllipses />}>
          <SequenceFeatureDetails
            model={model.sequenceFeatureDetails}
            session={session}
            assemblyName={panelAssemblyName({
              feature,
              viewAssemblyName:
                model.viewAssemblyName ?? model.view?.assemblyNames?.[0],
              assemblyManager: session.assemblyManager,
            })}
            feature={feature}
            hoverTarget={model}
            transcriptPick={transcriptPick}
          />
        </Suspense>
      ) : null}
    </div>
  )
})

export default SequenceFeaturePanel
