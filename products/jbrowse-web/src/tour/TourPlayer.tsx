import { useEffect, useState } from 'react'

import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Button, Paper, Typography } from '@mui/material'
import { observer } from 'mobx-react'
import { createPortal } from 'react-dom'

import { TOUR_ROOT_ID, instructionFor, spotHolds, stepSpots } from './spots.ts'
import { sayAt } from './tour.ts'

import type { Spot } from './spots.ts'
import type { Tour, TourStep } from './tour.ts'

const POLL_MS = 150
const RING_PAD = 4
const MARKER = 22
const CARD_ROOM = 190
// over a menu, a dialog and a tooltip, each of which a step can be inside
const ABOVE_MUI = 1600

const useStyles = makeStyles()(theme => ({
  root: {
    position: 'fixed',
    inset: 0,
    pointerEvents: 'none',
    zIndex: ABOVE_MUI,
  },
  ring: {
    position: 'fixed',
    boxSizing: 'border-box',
    border: `3px solid ${theme.palette.secondary.main}`,
    borderRadius: 6,
    boxShadow: `0 0 0 4px ${theme.palette.secondary.main}44`,
  },
  marker: {
    borderRadius: '50%',
  },
  span: {
    position: 'fixed',
    height: 3,
    background: theme.palette.secondary.main,
  },
  card: {
    position: 'fixed',
    left: '50%',
    transform: 'translateX(-50%)',
    width: 420,
    maxWidth: 'calc(100vw - 32px)',
    padding: theme.spacing(1.5, 2),
    pointerEvents: 'auto',
  },
  buttons: {
    display: 'flex',
    justifyContent: 'flex-end',
    gap: theme.spacing(1),
    marginTop: theme.spacing(1),
  },
}))

const isPoint = (spot: Spot) => spot.width < 4 || spot.height < 4

function ringStyle(spot: Spot) {
  return isPoint(spot)
    ? {
        left: spot.x - MARKER / 2,
        top: spot.y - MARKER / 2,
        width: MARKER,
        height: MARKER,
      }
    : {
        left: spot.left - RING_PAD,
        top: spot.top - RING_PAD,
        width: spot.width + 2 * RING_PAD,
        height: spot.height + 2 * RING_PAD,
      }
}

const sameSpots = (a: Spot[], b: Spot[]) =>
  JSON.stringify(a) === JSON.stringify(b)

const appears = (step: TourStep | undefined) =>
  !!step && stepSpots(step).length > 0

const typedInto = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
    ? target.value.trim().toLowerCase()
    : undefined

const inTour = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest(`#${TOUR_ROOT_ID}`)

// Capture phase: the app's own handlers may stop a click before it bubbles.
function listen<K extends keyof DocumentEventMap>(
  name: K,
  listener: (event: DocumentEventMap[K]) => void,
) {
  document.addEventListener(name, listener, true)
  return () => {
    document.removeEventListener(name, listener, true)
  }
}

const TourPlayer = observer(function TourPlayer({
  tour,
  onClose,
}: {
  tour: Tour
  onClose: () => void
}) {
  const { classes, cx } = useStyles()
  const [index, setIndex] = useState(0)
  const [found, setFound] = useState<{ index: number; spots: Spot[] }>({
    index: 0,
    spots: [],
  })
  const { steps } = tour
  const step = steps[index]

  useEffect(() => {
    const next = steps[index + 1]
    const advance = () => {
      setIndex(index + 1)
    }
    // A step whose result is the next target showing up (a menu opening, a
    // drag raising its menu) is done when that happens, however it was done.
    const nextWasAbsent = !!next && next.type !== 'press' && !appears(next)
    let pressedOnStrip = false

    const poll = setInterval(() => {
      if (nextWasAbsent && appears(next)) {
        advance()
      } else {
        const now = step ? stepSpots(step) : []
        setFound(prev =>
          prev.index === index && sameSpots(prev.spots, now)
            ? prev
            : { index, spots: now },
        )
      }
    }, POLL_MS)

    const onPoint = (wanted: TourStep['type']) => (event: MouseEvent) => {
      if (
        step?.type === wanted &&
        !inTour(event.target) &&
        spotHolds(stepSpots(step)[0], event)
      ) {
        advance()
      }
    }
    const onKey = (event: KeyboardEvent) => {
      if (step?.type === 'press' && event.key === step.key) {
        advance()
      }
    }
    const onInput = (event: Event) => {
      if (
        step?.type === 'type' &&
        typedInto(event.target) === step.value.trim().toLowerCase()
      ) {
        advance()
      }
    }
    const onDown = (event: MouseEvent) => {
      const strip = step?.type === 'drag' ? stepSpots(step)[0] : undefined
      pressedOnStrip = !!strip && Math.abs(event.clientY - strip.y) < 24
    }
    const onUp = () => {
      if (pressedOnStrip) {
        advance()
      }
    }

    const disposers = [
      listen('click', onPoint('click')),
      listen('contextmenu', onPoint('rightclick')),
      listen('mousemove', onPoint('hover')),
      listen('mousedown', onDown),
      listen('mouseup', onUp),
      listen('keydown', onKey),
      listen('input', onInput),
    ]
    return () => {
      clearInterval(poll)
      for (const dispose of disposers) {
        dispose()
      }
    }
  }, [index, step, steps])

  const spots = found.index === index ? found.spots : []
  const [from, to] = spots
  const low = spots.some(
    spot => spot.top + spot.height > window.innerHeight - CARD_ROOM,
  )
  return createPortal(
    <div id={TOUR_ROOT_ID} className={classes.root}>
      {step
        ? spots.map((spot, i) => (
            <div
              // eslint-disable-next-line react/no-array-index-key
              key={i}
              data-testid="tour-ring"
              className={cx(classes.ring, isPoint(spot) && classes.marker)}
              style={ringStyle(spot)}
            />
          ))
        : null}
      {step?.type === 'drag' && from && to ? (
        <div
          className={classes.span}
          style={{
            left: Math.min(from.x, to.x) + MARKER / 2,
            top: from.y - 1,
            width: Math.max(0, Math.abs(to.x - from.x) - MARKER),
          }}
        />
      ) : null}
      <Paper
        elevation={8}
        role="status"
        data-testid="tour-card"
        data-tour-step={step ? index : 'done'}
        className={classes.card}
        style={low ? { top: 16 } : { bottom: 16 }}
      >
        <Typography variant="caption" color="textSecondary">
          {step
            ? `${tour.goal} · step ${index + 1} of ${steps.length}`
            : tour.goal}
        </Typography>
        <Typography>
          {step ? sayAt(tour, index) : (tour.done ?? 'That is the whole route')}
        </Typography>
        {step ? (
          <Typography variant="subtitle2" data-testid="tour-instruction">
            {instructionFor(step)}
          </Typography>
        ) : null}
        <div className={classes.buttons}>
          {step ? (
            <>
              <Button
                size="small"
                disabled={index === 0}
                onClick={() => {
                  setIndex(index - 1)
                }}
              >
                Back
              </Button>
              <Button
                size="small"
                onClick={() => {
                  setIndex(index + 1)
                }}
              >
                Skip
              </Button>
            </>
          ) : null}
          <Button size="small" onClick={onClose}>
            {step ? 'End tour' : 'Close'}
          </Button>
        </div>
      </Paper>
    </div>,
    document.body,
  )
})

export default TourPlayer
