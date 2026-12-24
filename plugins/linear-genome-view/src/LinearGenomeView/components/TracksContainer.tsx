import { Suspense, lazy, useRef } from 'react'

import { PluggableElements } from '@jbrowse/core/ui'
import { useStyleTheme } from '@jbrowse/core/ui/PaletteContext'
import { zoomLinkColor } from '@jbrowse/core/ui/palette'
import { getEnv, getSession } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import { SCALE_BAR_HEIGHT } from '../consts.ts'
import Gridlines from './Gridlines.tsx'
import HighlightBand from './HighlightBand.tsx'
import { InsertionGapFills } from './InsertionGaps.tsx'
import OverviewHighlightBand from './OverviewHighlightBand.tsx'
import PaddingBlocks from './PaddingBlocks.tsx'
import RangeSelectOverlay from './RangeSelectOverlay.tsx'
import Rubberband from './Rubberband.tsx'
import VerticalGuide from './VerticalGuide.tsx'
import { useRangeSelect } from './useRangeSelect.ts'
import { useSideScroll } from './useSideScroll.ts'
import { getHighlightColor, highlightKey } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'

const CenterLine = lazy(() => import('./CenterLine.tsx'))
const Highlight = lazy(() => import('./Highlight.tsx'))

const useStyles = makeStyles()({
  tracksContainer: {
    position: 'relative',
    contain: 'layout style',
    touchAction: 'pan-y',
  },
  scalebarHighlights: {
    position: 'absolute',
    top: 0,
    height: SCALE_BAR_HEIGHT,
    width: '100%',
    // above Rubberband (825), below RubberbandSpan (830)
    zIndex: 826,
    pointerEvents: 'none',
  },
})

type LGV = LinearGenomeViewModel

const TracksContainer = observer(function TracksContainer({
  children,
  model,
}: {
  children: React.ReactNode
  model: LGV
}) {
  const { classes } = useStyles()
  const { pluginManager } = getEnv(model)
  const sideScroll = useSideScroll(model)
  const { axisGrid: showGridlines, showCenterLine } = model
  const ref = useRef<HTMLDivElement>(null)
  // separate from the range select inside <Rubberband>: different areas, do not dedupe
  const range = useRangeSelect(ref, model, true)

  return (
    <div
      ref={ref}
      data-testid="tracksContainer"
      className={classes.tracksContainer}
      {...sideScroll}
      onMouseDown={range.mouseDown}
      onMouseMove={event => {
        range.mouseMove(event)
      }}
      onMouseLeave={() => {
        range.mouseOut()
      }}
    >
      {showGridlines ? (
        <>
          <Gridlines model={model} />
          <PaddingBlocks model={model} />
        </>
      ) : null}
      <InsertionGapFills model={model} />
      <Suspense fallback={null}>
        {showCenterLine ? <CenterLine model={model} /> : null}
      </Suspense>
      <RangeSelectOverlay model={model} range={range} />
      {model.volatileGuides.map((guide, idx) => (
        // eslint-disable-next-line @eslint-react/no-array-index-key -- fixed 2-entry positional list (left/right guide), never reordered
        <VerticalGuide key={idx} model={model} coordX={guide.xPos} />
      ))}
      <Rubberband model={model} />
      <ScalebarHighlightGroup model={model} />
      <HighlightGroup model={model} />
      <ZoomMarkerGroup model={model} />
      <PluggableElements
        pluginManager={pluginManager}
        name="LinearGenomeView-TracksContainerComponent"
        props={{ model }}
      />
      {children}
    </div>
  )
})

const HighlightGroup = observer(function HighlightGroup({
  model,
}: {
  model: LGV
}) {
  return getSession(model).highlightsVisible && model.highlights.length ? (
    <Suspense fallback={null}>
      {model.highlights.map((highlight, idx) => (
        <Highlight
          key={highlightKey(highlight, idx)}
          model={model}
          highlight={highlight}
        />
      ))}
    </Suspense>
  ) : null
})

const ZoomMarkerGroup = observer(function ZoomMarkerGroup({
  model,
}: {
  model: LGV
}) {
  const theme = useStyleTheme()
  const background = zoomLinkColor(theme.palette.tertiary.light)
  const gaps = model.nonGenomicTrackBands()
  return model.zoomMarkers.map(marker => (
    <HighlightBand
      key={marker.id}
      coords={marker}
      background={background}
      gaps={gaps}
    />
  ))
})

const ScalebarHighlightGroup = observer(function ScalebarHighlightGroup({
  model,
}: {
  model: LGV
}) {
  const theme = useStyleTheme()
  const { pluginManager } = getEnv(model)
  const { classes } = useStyles()
  const viewBands = getSession(model).highlightsVisible
    ? model.highlights.map((h, idx) => {
        const coords = model.getHighlightCoords(h)
        return coords ? (
          <OverviewHighlightBand
            key={highlightKey(h, idx)}
            coords={coords}
            background={getHighlightColor(h, theme).toRgbString()}
          />
        ) : null
      })
    : []
  return (
    <div className={classes.scalebarHighlights}>
      {viewBands}
      <PluggableElements
        pluginManager={pluginManager}
        name="LinearGenomeView-ScalebarHighlightComponent"
        props={{ model }}
      />
    </div>
  )
})

export default TracksContainer
