import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Typography } from '@mui/material'
import { observer } from 'mobx-react'

const useStyles = makeStyles()(theme => ({
  highlight: {
    height: '100%',
    position: 'absolute',
    left: 0,
    // clip, not hidden: never a scroll container
    overflow: 'clip',
    zIndex: 1,
    pointerEvents: 'none',
  },
  // no `top`: the static position keeps the label clear of the first track's label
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
