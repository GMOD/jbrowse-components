import { containingLgv } from '@jbrowse/plugin-linear-genome-view'
import { observer } from 'mobx-react'

import GeneGlyphControl from './GeneGlyphControl.tsx'

import type { LinearFeatureBaseDisplayModel } from '../baseModel.ts'

// Its own observer, so the notice hook's reads re-render this chip rather than
// the whole body.
const GeneGlyphIndicator = observer(function GeneGlyphIndicator({
  model,
}: {
  model: LinearFeatureBaseDisplayModel
}) {
  const notice = model.geneGlyphNotice
  return notice ? (
    <GeneGlyphControl
      collapsed={notice.collapsed}
      maxIsoforms={notice.maxIsoforms}
      picks={notice.picks}
      // a stacked row is short, and every row would repeat the notice over its
      // genes, so there it starts as the icon
      dismissed={notice.dismissed || !containingLgv(model).isTopLevelView}
      transcriptMode={notice.mode}
      onSetTranscriptMode={value => {
        notice.setMode(value)
      }}
      onDismiss={() => {
        notice.dismiss()
      }}
    />
  ) : null
})

export default GeneGlyphIndicator
