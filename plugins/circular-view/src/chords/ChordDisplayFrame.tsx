import { errorRetry } from '@jbrowse/display-kit/chromeOverlaySlots'
import { isLiveModel, tooLargeBannerText } from '@jbrowse/display-ui'
import { observer } from 'mobx-react'

import Loading from './Loading.tsx'
import TrackMessage from './TrackMessage.tsx'

import type { ChordDisplayFrameModel } from './types.ts'
import type { ReactNode } from 'react'

const ChordDisplayFrame = observer(function ChordDisplayFrame({
  display,
  children,
}: {
  display: ChordDisplayFrameModel
  children: ReactNode
}) {
  const phase = display.displayPhase
  const cell = display.chordCell
  const { chordPass, chordDisplays } = display.view
  // the displays with a message in place of their chords, which stack in the
  // middle of the circle
  const messages = chordDisplays.filter(d => d.displayPhase !== 'ready')
  const row = Math.max(
    0,
    messages.findIndex(d => d.id === display.id),
  )
  const retry = errorRetry(display)
  const drawn =
    phase === 'error' ||
    phase === 'tooLarge' ||
    (phase === 'ready' &&
      (!cell || chordPass.drew(cell) || chordPass.renderError !== undefined))
  return (
    <g
      // The fourth attribute the chrome publishes, not three: `displayPainted`
      // and `displaySettled` are conjunctions of a testid AND a display
      // attribute on ONE element, and the pending-display census names an entry
      // by it. `structuralVariantChordRenderer` cannot serve — it is on the
      // inner group, which the loading branch does not render.
      data-testid="circular-chord-display"
      data-display-id={display.configuration.displayId}
      // Drawn once the view's chord canvas has painted this display's current
      // cell, or can paint nothing more: an error ring, a too-large banner,
      // or a backend that failed to start, is finished rather than pending, as
      // `foundationPaintInert` reads them for the canvas families.
      data-display-drawn={drawn}
      data-display-phase={phase}
    >
      {phase === 'error' ? (
        <TrackMessage
          model={display}
          row={row}
          text={String(display.displayError)}
          isError
          // the disc stays off a circle where another track's chords drew
          disc={
            row === 0 && !chordDisplays.some(d => d.displayPhase === 'ready')
          }
          actions={[
            {
              label: 'Details',
              onClick: () => {
                display.openErrorDialog()
              },
            },
            ...(retry ? [{ label: 'Retry', onClick: retry }] : []),
          ]}
        />
      ) : phase === 'tooLarge' ? (
        <TrackMessage
          model={display}
          row={row}
          text={display.regionTooLargeReason}
          alone={messages.length <= 1}
          advice={tooLargeBannerText('', {
            zoomCanRelease: display.zoomCanReleaseGate,
            release: display.tooLargeRelease,
          })}
          actions={[
            {
              label: 'Force load',
              onClick: () => {
                if (isLiveModel(display)) {
                  display.forceLoad()
                }
              },
            },
          ]}
        />
      ) : phase === 'loading' ? (
        <Loading model={display} line={row} />
      ) : (
        children
      )}
    </g>
  )
})

export default ChordDisplayFrame
