import { lazy } from 'react'

import { getDialogHost, getSession } from '../../util/index.ts'
import { panelAssemblyName } from '../SequenceFeatureDetails/panelAssemblyName.ts'

import type { SimpleFeatureSerialized } from '../../util/index.ts'
import type { FeatureDetailsModel } from '../types.tsx'

const FeatureSequenceDialog = lazy(
  () => import('../SequenceFeatureDetails/dialogs/FeatureSequenceDialog.tsx'),
)

/**
 * What opens a feature's sequence in a dialog, under the settings the widget's
 * own sequence panel reads.
 */
export function featureSequenceOpener(model: FeatureDetailsModel) {
  return (feature: SimpleFeatureSerialized) => {
    const session = getSession(model)
    getDialogHost(model).queueDialog(handleClose => [
      FeatureSequenceDialog,
      {
        feature,
        session,
        settings: model.sequenceFeatureDetails,
        assemblyName: panelAssemblyName({
          feature,
          viewAssemblyName:
            model.viewAssemblyName ?? model.view?.assemblyNames?.[0],
          assemblyManager: session.assemblyManager,
        }),
        hoverTarget: model,
        canonicalTranscripts: model.canonicalTranscripts,
        handleClose,
      },
    ])
  }
}
