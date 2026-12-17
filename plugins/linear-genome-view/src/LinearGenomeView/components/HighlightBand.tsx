import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

const useStyles = makeStyles()(theme => ({
  highlight: {
    height: '100%',
    position: 'absolute',
    left: 0,
    // clip rather than hidden so this never becomes a scroll container (see
    // Scalebar)
    overflow: 'clip',
    // paint above sibling TrackContainers (which would otherwise win in tree
    // order). pointer-events:none lets clicks fall through to the tracks; an
    // interactive chip re-enables pointer-events on itself
    zIndex: 1,
    pointerEvents: 'none',
  },
  // a sibling of the band, so a label wider than a narrow band runs past its
  // right edge. No `top`: its static position is the band's top edge, where
  // the first track's TrackLabel (zIndex 200) would otherwise cover it.
  // Moving it to the band's top-right was tried 2026-12-16 and declined: a
  // band at the view's left edge pushed it off-view, it landed under the
  // hideHeader MiniControls, the SVG export keeps its label at the left, and
  // ~15 labelled-highlight figures would have moved.
  overlay: {
    position: 'absolute',
    left: 3,
    zIndex: 201,
    pointerEvents: 'none',
    whiteSpace: 'nowrap',
  },
  label: {
    color: theme.palette.text.primary,
  },
}))

export function gapMask(gaps: { top: number; height: number }[]) {
  const stops = gaps.flatMap(g => [
    `#000 ${g.top}px`,
    `transparent ${g.top}px`,
    `transparent ${g.top + g.height}px`,
    `#000 ${g.top + g.height}px`,
  ])
  return `linear-gradient(to bottom, ${stops.join(', ')})`
}

// A colored band with an optional top label; when `children` (the highlight
// chip) is passed it renders that instead of the plain label. Clicks fall
// through it to the tracks, which is what keeps it apart from the hoverable
// OverviewHighlightBand. Visibility is toggled from the view menu
const HighlightBand = observer(function HighlightBand({
  coords,
  background,
  label,
  gaps,
  children,
}: {
  coords: { left: number; width: number }
  background: string
  label?: string
  gaps?: { top: number; height: number }[]
  children?: React.ReactNode
}) {
  const { classes } = useStyles()
  const mask = gaps?.length ? gapMask(gaps) : undefined
  const content =
    children ??
    (label ? (
      <Typography variant="caption" className={classes.label} noWrap>
        {label}
      </Typography>
    ) : null)
  return (
    <>
      <div
        data-testid="highlight-band"
        className={classes.highlight}
        style={{
          transform: `translateX(${coords.left}px)`,
          width: coords.width,
          background,
          maskImage: mask,
          WebkitMaskImage: mask,
        }}
      />
      {content ? (
        <div
          className={classes.overlay}
          style={{ transform: `translateX(${coords.left}px)` }}
        >
          {content}
        </div>
      ) : null}
    </>
  )
})

export default HighlightBand
