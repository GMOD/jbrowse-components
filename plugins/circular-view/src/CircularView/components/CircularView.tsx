import { Suspense, lazy } from 'react'

import { ErrorBanner, ResizeHandle, ViewLoadingScreen } from '@jbrowse/core/ui'
import ContextMenu from '@jbrowse/core/ui/ContextMenu'
import { getSession } from '@jbrowse/core/util'
import { getEnv } from '@jbrowse/core/util/mstUtils'
import { cx, makeStyles } from '@jbrowse/core/util/tss-react'
import { retryFailedAssemblies } from '@jbrowse/core/util/viewStatus'
import { FloatingLegend } from '@jbrowse/display-ui'
import {
  ComparativeTooltip,
  DiagonalizeLoadingScreen,
  ShortAlignmentsNote,
} from '@jbrowse/synteny-core'
import { observer } from 'mobx-react'

import ChordLayer from '../../chords/ChordLayer.tsx'
import { RingAxes } from '../../rings/RingAxes.tsx'
import { RingCanvases, RingStrips } from '../../rings/RingLayer.tsx'
import { RingOverlay } from '../../rings/RingOverlay.tsx'
import { RingStatus } from '../../rings/RingStatus.tsx'
import Controls from './Controls.tsx'
import { Rulers } from './Ruler.tsx'
import { useCircularInteraction } from './useCircularInteraction.ts'

import type { CircularViewModel } from '../model.ts'

// suspends under its own boundary, since the SV inspector renders this view
// inside its own
const ImportForm = lazy(() => import('./ImportForm/index.tsx'))

const useStyles = makeStyles()(theme => ({
  root: {
    position: 'relative',
    marginBottom: theme.spacing(1),
    overflow: 'hidden',
  },
  panWrapper: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  circularSvg: {
    position: 'absolute',
    left: 0,
    top: 0,
    userSelect: 'none',
    overflow: 'visible',
  },
  grab: {
    cursor: 'grab',
  },
  grabbing: {
    cursor: 'grabbing',
  },
  crosshair: {
    cursor: 'crosshair',
  },
  pointer: {
    cursor: 'pointer',
  },
  resizeHandle: {
    position: 'absolute',
    bottom: 0,
    left: 0,
  },
}))

const Slices = observer(function Slices({
  model,
}: {
  model: CircularViewModel
}) {
  return (
    <>
      <Rulers model={model} box={model.zoomBox} />
      <RingAxes model={model} box={model.zoomBox} />
      <RingOverlay model={model} />
      <RingStatus model={model} />
      {model.trackDisplays
        .filter(display => !model.isRingDisplay(display))
        .map(display => {
          // a chord display's component takes its model as `display`, not as
          // the `model` BaseDisplay's RenderingComponent names
          const { ReactComponent } = getEnv(model).pluginManager.getDisplayType(
            display.type,
          )
          return (
            <ReactComponent key={display.id} display={display} view={model} />
          )
        })}
    </>
  )
})

const BAND_TOOLTIP_ROWS = 6

function bandLines({
  name,
  shares,
}: {
  name: string
  shares: { partner: string; fraction: number }[]
}) {
  const shown = shares
    .map(s => ({ ...s, percent: Math.round(s.fraction * 100) }))
    .filter(s => s.percent > 0)
    .slice(0, BAND_TOOLTIP_ROWS)
  const rest = shares.length - shown.length
  return [
    name,
    ...shown.map(s => `${s.percent}% ${s.partner}`),
    ...(rest > 0 ? [`${rest} more`] : []),
  ]
}

const PointerTooltip = observer(function PointerTooltip({
  model,
}: {
  model: CircularViewModel
}) {
  const { hoveredChord, bandComposition, hoverClientXY } = model
  const lines = hoveredChord
    ? [hoveredChord.display.shapeLabel(hoveredChord.feature)]
    : bandComposition
      ? bandLines(bandComposition)
      : []
  return hoverClientXY && lines.length ? (
    <ComparativeTooltip
      lines={lines}
      clientPoint={{ x: hoverClientXY[0], y: hoverClientXY[1] }}
    />
  ) : null
})

const CircularView = observer(function CircularView({
  model,
}: {
  model: CircularViewModel
}) {
  const { loading, showView, showImportForm } = model
  if (model.awaitingAutoDiagonalize) {
    return (
      <DiagonalizeLoadingScreen
        status={model.diagonalizeStatus}
        onCancel={() => {
          model.cancelAutoDiagonalize()
        }}
      />
    )
  } else if (loading) {
    return <ViewLoadingScreen {...loading} />
  } else if (showImportForm) {
    return (
      <Suspense fallback={null}>
        <ImportForm model={model} />
      </Suspense>
    )
  } else if (model.error) {
    // reached only with `importForm.show` off
    return (
      <ErrorBanner
        error={model.error}
        onReset={retryFailedAssemblies(getSession(model).assemblyManager, [
          ...model.launchAssemblyNames,
          ...model.assemblyNames,
        ])}
      />
    )
  } else if (showView) {
    return (
      <>
        <Controls model={model} />
        <CircularViewLoaded model={model} />
      </>
    )
  } else {
    // no regions yet with `importForm.show` off
    return null
  }
})

const CircularViewLoaded = observer(function CircularViewLoaded({
  model,
}: {
  model: CircularViewModel
}) {
  const {
    width,
    height,
    id,
    offsetRadians,
    centerXY,
    figureSize,
    figureOriginXY,
    showResizeHandle,
  } = model
  const { classes } = useStyles()
  const {
    containerRef,
    isDragging,
    chromosomeMenu,
    closeChromosomeMenu,
    figureProps,
  } = useCircularInteraction(model)

  return (
    <div
      ref={containerRef}
      className={classes.root}
      style={{ width, height }}
      data-testid={id}
    >
      <RingCanvases view={model} />
      <ChordLayer view={model} />
      <div
        className={classes.panWrapper}
        style={{
          transform: `translate(${figureOriginXY[0]}px,${figureOriginXY[1]}px)`,
        }}
      >
        <svg
          className={cx(
            classes.circularSvg,
            isDragging
              ? classes.grabbing
              : model.hoversChord
                ? classes.crosshair
                : model.hover?.kind === 'band' &&
                    model.chromosomeMenuItems(model.hover.key).length
                  ? classes.pointer
                  : classes.grab,
          )}
          style={{
            transform: `rotate(${offsetRadians}rad)`,
            transformOrigin: centerXY.map(x => `${x}px`).join(' '),
          }}
          width={figureSize}
          height={figureSize}
          {...figureProps}
        >
          <g transform={`translate(${centerXY})`}>
            <Slices model={model} />
          </g>
        </svg>
      </div>
      <RingStrips host={model.ringHost} />
      <PointerTooltip model={model} />
      <ContextMenu
        anchor={chromosomeMenu}
        menuItems={() =>
          chromosomeMenu ? model.chromosomeMenuItems(chromosomeMenu.key) : []
        }
        onClose={closeChromosomeMenu}
      />
      <ShortAlignmentsNote model={model} />
      {model.showLegend ? (
        <FloatingLegend
          title={model.legendSpec.title}
          sections={model.legendSpec.sections}
          maxWidth={440}
          onDismiss={() => {
            model.setShowLegend(false)
          }}
          onDismissSection={id => {
            model.dismissLegendSection(id)
          }}
        />
      ) : null}
      {showResizeHandle ? (
        <ResizeHandle
          grip
          value={model.height}
          onChange={height => model.setHeight(height)}
          className={classes.resizeHandle}
        />
      ) : null}
    </div>
  )
})

export default CircularView
