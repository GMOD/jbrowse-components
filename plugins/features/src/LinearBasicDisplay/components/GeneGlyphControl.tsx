import TrackControl from '@jbrowse/display-kit/TrackControl'
import { observer } from 'mobx-react'

import { TRANSCRIPT_MODE_OPTIONS } from '../transcriptMode.ts'
import { geneGlyphChipLabel, geneGlyphTooltip } from './geneGlyphTooltip.ts'

import type { IsoformPicks } from '../../RenderFeatureDataRPC/isoformPicks.ts'
import type { TranscriptMode } from '../transcriptMode.ts'

// Opening the menu is how the user reads the notice, so the menu closing by any
// route is the acknowledgement that shrinks the chip back to its icon.
const GeneGlyphControl = observer(function GeneGlyphControl({
  collapsed,
  maxIsoforms,
  picks,
  dismissed,
  transcriptMode,
  onSetTranscriptMode,
  onDismiss,
}: {
  collapsed: boolean
  maxIsoforms?: number
  picks?: IsoformPicks
  dismissed: boolean
  transcriptMode: TranscriptMode
  onSetTranscriptMode: (value: TranscriptMode) => void
  onDismiss: () => void
}) {
  const noticeShowing = collapsed && !dismissed
  return (
    <TrackControl
      icon="isoform"
      tooltip={geneGlyphTooltip({
        mode: transcriptMode,
        collapsed,
        maxIsoforms,
        picks,
      })}
      label={noticeShowing ? geneGlyphChipLabel(maxIsoforms, picks) : undefined}
      onMenuClose={noticeShowing ? onDismiss : undefined}
      options={TRANSCRIPT_MODE_OPTIONS.map(option => ({
        label: option.label,
        selected: transcriptMode === option.value,
        onSelect: () => {
          onSetTranscriptMode(option.value)
        },
      }))}
    />
  )
})

export default GeneGlyphControl
