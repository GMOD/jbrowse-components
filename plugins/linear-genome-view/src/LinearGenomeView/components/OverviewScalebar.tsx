import { PluggableElements } from '@jbrowse/core/ui'
import { alpha } from '@jbrowse/core/ui/palette'
import { getEnv, getSession } from '@jbrowse/core/util'
import { cx, makeStyles } from '@jbrowse/core/util/tss-react'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { HEADER_BAR_HEIGHT, HEADER_OVERVIEW_HEIGHT } from '../consts.ts'
import {
  REF_NAME_LABEL_FONT_SIZE,
  getBlockRefName,
  overviewRefNameLabel,
  showRefNameLabels,
} from '../util.ts'
import Cytobands from './Cytobands.tsx'
import OverviewHighlight from './OverviewHighlight.tsx'
import OverviewRubberband from './OverviewRubberband.tsx'
import OverviewScalebarPolygon from './OverviewScalebarPolygon.tsx'
import OverviewScalebarTickLabels from './OverviewScalebarTickLabels.tsx'
import { cytobandsFor, elidedBlockStyles } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type { ContentBlock } from '@jbrowse/core/util/blockTypes'
import type { ReactNode } from 'react'

const useStyles = makeStyles()(theme => ({
  scalebar: {
    height: HEADER_OVERVIEW_HEIGHT,
    contain: 'layout style',
  },
  scalebarBorder: {
    border: `1px solid ${theme.palette.grey[theme.palette.mode === 'dark' ? 600 : 400]}`,
  },
  refNameColorRule: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 3,
  },
  scalebarContig: {
    backgroundColor: theme.palette.background.default,
    position: 'absolute',
    top: 0,
    left: 0,
    height: HEADER_OVERVIEW_HEIGHT,
    // clip rather than hidden so this never becomes a scroll container (see
    // Scalebar)
    overflow: 'clip',
  },
  // cytoband strip keeps a fixed light backdrop in both light/dark mode: the
  // Giemsa greyscale runs to pure black (gpos100/gvar), which would vanish on
  // the dark theme's background.default. UCSC/IGV likewise draw the ideogram on
  // a fixed white strip.
  scalebarContigCytoband: {
    backgroundColor: theme.palette.common.white,
  },
  scalebarContigForward: {
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 15 9'%3E%3Cpath d='M-.1 0L6 4.5L-.1 9' fill='none' stroke='${theme.palette.divider}'/%3E%3C/svg%3E")`,
    backgroundRepeat: 'repeat',
  },
  scalebarContigReverse: {
    backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 15 9'%3E%3Cpath d='M6 0L0 4.5L6 9' fill='none' stroke='${theme.palette.divider}'/%3E%3C/svg%3E")`,
    backgroundRepeat: 'repeat',
  },

  scalebarRefName: {
    position: 'absolute',
    top: 0,
    fontSize: REF_NAME_LABEL_FONT_SIZE,
    fontWeight: 'bold',
    color: theme.palette.text.primary,
    pointerEvents: 'none',
    zIndex: 100,
    // clip, not hidden: transform is patched per zoom frame, and clip keeps this
    // out of the scroll-container path. ellipsis renders identically under clip
    // (verified pixel-for-pixel), since text-overflow applies at any non-visible
    // overflow
    overflow: 'clip',
    whiteSpace: 'nowrap',
    textOverflow: 'ellipsis',
    maxWidth: 'calc(100% - 6px)',
  },
  scalebarVisibleRegion: {
    position: 'absolute',
    height: HEADER_OVERVIEW_HEIGHT,
    pointerEvents: 'none',
    zIndex: 100,
    border: '1px solid',
    left: 0,
  },
  overview: {
    // the band the "you are here" trapezoid is drawn over, and the box the
    // controls row sits in — a minimum so the row can outgrow it, since the
    // svg above is absolutely positioned and does not hold it open
    minHeight: HEADER_BAR_HEIGHT,
    position: 'relative',
  },
  overviewSvg: {
    pointerEvents: 'none',
    width: '100%',
    position: 'absolute',
  },
  elidedOverviewBlock: {
    ...elidedBlockStyles,
  },
  cytoSvg: {
    width: '100%',
  },
}))

type LGV = LinearGenomeViewModel

const OverviewBox = observer(function OverviewBox({
  model,
  block,
  showRefName,
  showColorRule,
}: {
  model: LGV
  block: ContentBlock
  showRefName: boolean
  showColorRule: boolean
}) {
  const { classes, theme } = useStyles()
  const {
    cytobandOffset,
    displayedRegionsOrientation,
    effectiveShowCytobands,
    overviewLayout: overview,
  } = model
  const { reversed, refName, assemblyName } = block
  const { assemblyManager } = getSession(model)
  const assembly = assemblyManager.get(assemblyName)

  const cytobands = effectiveShowCytobands
    ? cytobandsFor(assembly, refName)
    : []
  const canDisplayCytobands = cytobands.length > 0

  if (canDisplayCytobands) {
    return (
      <>
        {showRefName ? (
          <Typography
            style={{
              // fixed dark: this label overlays the always-white cytoband strip,
              // so text.primary (white in dark mode) would be invisible
              color: theme.palette.common.black,
              transform: `translateX(${block.offsetPx + 3}px)`,
            }}
            className={classes.scalebarRefName}
          >
            {refName}
          </Typography>
        ) : null}
        <div
          className={cx(classes.scalebarContig, classes.scalebarContigCytoband)}
          style={{
            transform: `translateX(${block.offsetPx + cytobandOffset}px)`,
            width: block.widthPx,
          }}
        >
          <svg className={classes.cytoSvg}>
            <Cytobands
              overview={overview}
              cytobands={cytobands}
              block={block}
            />
          </svg>
        </div>
      </>
    )
  }

  const refNameLabel = showRefName
    ? overviewRefNameLabel(block, displayedRegionsOrientation)
    : undefined

  return (
    <div
      className={cx(
        classes.scalebarContig,
        reversed
          ? classes.scalebarContigReverse
          : classes.scalebarContigForward,
        classes.scalebarBorder,
      )}
      style={{
        transform: `translateX(${block.offsetPx + cytobandOffset}px)`,
        width: block.widthPx,
      }}
    >
      {refNameLabel ? (
        <Typography style={{ left: 3 }} className={classes.scalebarRefName}>
          {refNameLabel}
        </Typography>
      ) : null}
      <OverviewScalebarTickLabels
        model={model}
        block={block}
        refNameLabel={refNameLabel}
      />
      {showColorRule ? (
        <div
          data-testid="overview-refname-color"
          className={classes.refNameColorRule}
          style={{ backgroundColor: assembly?.getRefNameColor(refName) }}
        />
      ) : null}
    </div>
  )
})

const VisibleRegionBox = observer(function VisibleRegionBox({
  model,
}: {
  model: LGV
}) {
  const { classes, theme } = useStyles()
  const {
    effectiveShowCytobands,
    cytobandOffset,
    overviewRegionPxSpan: span,
  } = model
  if (!span) {
    return null
  }

  const { color, opacity } = effectiveShowCytobands
    ? { color: '#f00', opacity: 0.1 }
    : { color: theme.palette.tertiary.light, opacity: 0.3 }

  return (
    <div
      className={classes.scalebarVisibleRegion}
      style={{
        width: span.rightPx - span.leftPx,
        transform: `translateX(${span.leftPx + cytobandOffset}px)`,
        background: alpha(color, opacity),
        borderColor: color,
      }}
    />
  )
})

const OverviewScalebarContent = observer(function OverviewScalebarContent({
  model,
}: {
  model: LGV
}) {
  const { classes } = useStyles()
  const { pluginManager } = getEnv(model)
  const { overviewLayout: overview, overviewBlocks } = model

  const showRefName = showRefNameLabels(overviewBlocks, getBlockRefName)
  // with one refName on show, its color tells nothing apart
  const showColorRule =
    new Set(overviewBlocks.map(getBlockRefName).filter(Boolean)).size > 1

  return (
    <div className={classes.scalebar}>
      <VisibleRegionBox model={model} />
      {overviewBlocks.map((block, i) =>
        block.type === 'ContentBlock' ? (
          <OverviewBox
            block={block}
            model={model}
            showRefName={showRefName[i]!}
            showColorRule={showColorRule}
            key={block.key}
          />
        ) : block.type === 'ElidedBlock' ? (
          <div
            key={block.key}
            className={cx(classes.scalebarContig, classes.elidedOverviewBlock)}
            style={{
              width: block.widthPx,
              transform: `translateX(${block.offsetPx}px)`,
            }}
          />
        ) : null,
      )}
      <OverviewHighlight model={model} />
      <PluggableElements
        pluginManager={pluginManager}
        name="LinearGenomeView-OverviewScalebarComponent"
        props={{ model, overview }}
      />
    </div>
  )
})

const OverviewScalebar = observer(function OverviewScalebar({
  model,
  children,
}: {
  model: LGV
  children: ReactNode
}) {
  const { classes } = useStyles()
  const overview = model.overviewLayout

  return (
    <div>
      <OverviewRubberband
        model={model}
        overview={overview}
        ControlComponent={<OverviewScalebarContent model={model} />}
      />
      <div className={classes.overview}>
        <svg height={HEADER_BAR_HEIGHT} className={classes.overviewSvg}>
          <OverviewScalebarPolygon
            model={model}
            overview={overview}
            overviewOffsetPx={model.cytobandOffset}
          />
        </svg>
        {children}
      </div>
    </div>
  )
})

export default OverviewScalebar
