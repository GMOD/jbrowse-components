import { useState } from 'react'

import { ResizeHandle } from '@jbrowse/core/ui'
import { alpha } from '@jbrowse/core/ui/palette'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import useMeasure from '@jbrowse/core/util/useMeasure'
import { observer } from 'mobx-react'

import LabelsCanvas from './LabelsCanvas.tsx'
import SequenceCanvas from './SequenceCanvas.tsx'
import SequenceTooltip from './SequenceTooltip.tsx'
import { CHAR_WIDTH, ROW_HEIGHT } from './constants.ts'
import { colToLocus } from './genomePos.ts'

import type { MafSequences } from '../MafGetSequencesRpc/MafGetSequences.ts'
import type { MafSequenceWidgetModel } from './stateModelFactory.ts'

interface HoverState {
  col?: number
  row?: number
  x: number
  y: number
}

const DEFAULT_LABEL_WIDTH = 150
const MIN_LABEL_WIDTH = 50
const MAX_LABEL_WIDTH = 400

const useStyles = makeStyles()(theme => ({
  container: {
    border: `1px solid ${theme.palette.divider}`,
    borderRadius: theme.shape.borderRadius,
    // Sized to the alignment: the flex box takes its height from
    // `sequenceInner`, which is `samples.length * ROW_HEIGHT` tall. A fixed
    // 400px scrolled a 464-haplotype cohort inside a widget panel that was
    // itself scrolling and mostly empty. The cap is the viewport rather than a
    // pixel count, so the box never grows past what the panel can show.
    maxHeight: '70vh',
    width: '100%',
    backgroundColor: theme.palette.background.paper,
    display: 'flex',
    overflow: 'hidden',
  },
  labelsWrapper: {
    flexShrink: 0,
    overflow: 'hidden',
    position: 'relative',
  },
  resizeHandle: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  sequenceWrapper: {
    flexGrow: 1,
    minWidth: 0,
    overflow: 'auto',
  },
  // The canvas box can overshoot its CSS extent by up to half a device px
  // (`syncCanvasSize`); at a dpr under 0.9 that grew the scroll range by 1 px,
  // or showed a scrollbar on content that fits.
  sequenceInner: {
    position: 'relative',
    overflow: 'clip',
  },
  hoverColumn: {
    position: 'absolute',
    top: 0,
    width: CHAR_WIDTH,
    pointerEvents: 'none',
    background: alpha(theme.palette.highlight.main, 0.5),
  },
  regionEdge: {
    position: 'absolute',
    top: 0,
    pointerEvents: 'none',
    borderLeft: `2px solid ${theme.palette.text.primary}`,
  },
}))

interface SequenceDisplayProps {
  model: MafSequenceWidgetModel
  alignment: MafSequences
  colorBackground: boolean
  showSampleNames: boolean
}

const SequenceDisplay = observer(function SequenceDisplay({
  model,
  alignment,
  colorBackground,
  showSampleNames,
}: SequenceDisplayProps) {
  const { classes } = useStyles()
  const [seqWrapperRef, { width, height }] = useMeasure()
  const { samples, regions } = model
  const { rows: sequences, regionStartCols } = alignment

  const [scrollTop, setScrollTop] = useState(0)
  const [scrollLeft, setScrollLeft] = useState(0)
  const [labelWidth, setLabelWidth] = useState(DEFAULT_LABEL_WIDTH)
  const [hover, setHover] = useState<HoverState>()

  const seqLength = sequences[0]?.length ?? 0
  const totalSeqWidth = seqLength * CHAR_WIDTH
  const totalHeight = samples ? samples.length * ROW_HEIGHT : 0

  function handleHover(
    col: number | undefined,
    row: number | undefined,
    clientX: number,
    clientY: number,
  ) {
    if (regions) {
      setHover({ col, row, x: clientX, y: clientY })
      model.setHoverHighlight(
        col === undefined ? undefined : colToLocus(col, alignment, regions),
      )
    }
  }

  function handleLeave() {
    setHover(undefined)
    model.setHoverHighlight(undefined)
  }

  if (!samples || !regions || sequences.length === 0) {
    return <div>No sequence data</div>
  }

  const hoveredSample =
    hover?.row !== undefined ? samples[hover.row] : undefined
  const hoveredChar =
    hover?.row !== undefined && hover.col !== undefined
      ? sequences[hover.row]?.[hover.col]
      : undefined

  return (
    <div className={classes.container}>
      {showSampleNames && height !== undefined && (
        <div
          className={classes.labelsWrapper}
          style={{ width: labelWidth, height }}
        >
          <LabelsCanvas
            samples={samples}
            labelWidth={labelWidth}
            scrollTop={scrollTop}
            containerHeight={height}
          />
          <ResizeHandle
            bar
            vertical
            className={classes.resizeHandle}
            value={labelWidth}
            onChange={width => {
              setLabelWidth(
                Math.min(MAX_LABEL_WIDTH, Math.max(MIN_LABEL_WIDTH, width)),
              )
            }}
          />
        </div>
      )}
      {/* The wrapper renders unconditionally so `useMeasure` can size it; the
          canvas paints only once measured, avoiding a guessed-size first frame. */}
      <div
        ref={seqWrapperRef}
        className={classes.sequenceWrapper}
        onScroll={e => {
          setScrollTop(e.currentTarget.scrollTop)
          setScrollLeft(e.currentTarget.scrollLeft)
          handleLeave()
        }}
      >
        <div
          className={classes.sequenceInner}
          style={{ width: totalSeqWidth, height: totalHeight }}
        >
          {width !== undefined && height !== undefined ? (
            <SequenceCanvas
              samples={samples}
              sequences={sequences}
              colorBackground={colorBackground}
              scrollTop={scrollTop}
              scrollLeft={scrollLeft}
              containerHeight={height}
              containerWidth={width}
              onHover={handleHover}
              onLeave={handleLeave}
            />
          ) : null}
          {regionStartCols.slice(1).map(col => (
            <div
              key={col}
              className={classes.regionEdge}
              style={{ left: col * CHAR_WIDTH, height: totalHeight }}
            />
          ))}
          {hover?.col !== undefined ? (
            <div
              className={classes.hoverColumn}
              style={{ left: hover.col * CHAR_WIDTH, height: totalHeight }}
            />
          ) : null}
        </div>
      </div>
      {hover && hoveredSample && (
        <SequenceTooltip
          x={hover.x}
          y={hover.y}
          sample={hoveredSample}
          base={hoveredChar}
          locus={model.hoverHighlight}
        />
      )}
    </div>
  )
})

export default SequenceDisplay
