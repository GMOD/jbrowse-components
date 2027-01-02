import { useEffect, useState } from 'react'

import { CopyToClipboardButton } from '@jbrowse/core/ui'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Button, Paper, Typography } from '@mui/material'
import { observer } from 'mobx-react'
import { createPortal } from 'react-dom'

import {
  TOUR_ROOT_ID,
  instructionFor,
  isLong,
  spotHolds,
  stepSpots,
} from './spots.ts'

import type { Spot } from './spots.ts'
import type { Tour, TourStep } from './tour.ts'

const POLL_MS = 150
const RING_PAD = 4
const MARKER = 22
const CARD_ROOM = 190
// over a menu, a dialog and a tooltip, each of which a step can be inside
const ABOVE_MUI = 1600
// where a login dialog says who gets the login (`CredentialDestination`)
const LOGIN_DIALOG = '[data-login-destination]'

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
    maxHeight: '30vh',
    display: 'flex',
    flexDirection: 'column',
    padding: theme.spacing(1.5, 2),
    pointerEvents: 'auto',
  },
  text: {
    overflow: 'auto',
    overflowWrap: 'anywhere',
  },
  value: {
    margin: theme.spacing(0.5, 0, 0),
    maxHeight: 96,
    overflow: 'auto',
    fontSize: 11,
  },
  buttons: {
    display: 'flex',
    flexShrink: 0,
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

const typedInto = (target: EventTarget | null) =>
  target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
    ? target.value.trim().toLowerCase()
    : undefined

const inTour = (target: EventTarget | null) =>
  target instanceof Element && !!target.closest(`#${TOUR_ROOT_ID}`)

const loginDialogOpen = () => !!document.querySelector(LOGIN_DIALOG)

// Capture phase: the app's own handlers may stop a click before it bubbles.
// Deaf while a login dialog is open, where a name or password typed would pass
// for a step.
function listen<K extends keyof DocumentEventMap>(
  name: K,
  onEvent: (event: DocumentEventMap[K]) => void,
) {
  const listener = (event: DocumentEventMap[K]) => {
    if (!loginDialogOpen()) {
      onEvent(event)
    }
  }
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
  const [loginOpen, setLoginOpen] = useState(false)
  const { steps } = tour
  const step = steps[index]

  useEffect(() => {
    const next = steps[index + 1]
    const advance = (by = 1) => {
      setIndex(index + by)
    }

    const poll = setInterval(() => {
      setLoginOpen(loginDialogOpen())
      const now = step ? stepSpots(step) : []
      setFound(prev =>
        prev.index === index && sameSpots(prev.spots, now)
          ? prev
          : { index, spots: now },
      )
    }, POLL_MS)

    const holds = (candidate: TourStep | undefined, event: MouseEvent) =>
      !!candidate &&
      candidate.type !== 'press' &&
      spotHolds(stepSpots(candidate)[0], event)
    // Judged at the press, not the click: a select opens under the pointer
    // before the button comes up, and the label then names a menu item.
    // A press on the next step's target counts for both, since the reader took
    // this one another way: a submenu that opened on hover, a shortcut.
    let pressed: { type: TourStep['type']; by: number } | undefined
    let pressedOnStrip = false
    const onDown = (event: MouseEvent) => {
      const strip = step?.type === 'drag' ? stepSpots(step)[0] : undefined
      pressedOnStrip = !!strip && Math.abs(event.clientY - strip.y) < 24
      pressed =
        !step || inTour(event.target)
          ? undefined
          : holds(step, event)
            ? { type: step.type, by: 1 }
            : next && holds(next, event)
              ? { type: next.type, by: 2 }
              : undefined
    }
    const onUp = () => {
      if (pressedOnStrip) {
        advance()
      }
    }
    const onButton = (wanted: TourStep['type']) => () => {
      if (pressed?.type === wanted) {
        advance(pressed.by)
      }
    }
    const onMove = (event: MouseEvent) => {
      if (step?.type === 'hover' && holds(step, event)) {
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

    const disposers = [
      listen('click', onButton('click')),
      listen('contextmenu', onButton('rightclick')),
      listen('mousemove', onMove),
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
  const rings = [
    { end: 'from', spot: from },
    { end: 'to', spot: to },
  ].flatMap(({ end, spot }) => (spot ? [{ end, spot }] : []))
  const low = spots.some(
    spot => spot.top + spot.height > window.innerHeight - CARD_ROOM,
  )
  // A link's tour says nothing over a login dialog, and goes on once it closes
  return loginOpen
    ? null
    : createPortal(
        <div id={TOUR_ROOT_ID} className={classes.root}>
          {step
            ? rings.map(({ end, spot }) => (
                <div
                  key={end}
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
            <div key={index} className={classes.text}>
              <Typography variant="caption" color="textSecondary">
                {step
                  ? `${tour.goal} · step ${index + 1} of ${steps.length}`
                  : tour.goal}
              </Typography>
              {step && !step.say ? null : (
                <Typography>
                  {step ? step.say : (tour.done ?? 'That is the whole route')}
                </Typography>
              )}
              {step ? (
                <Typography variant="subtitle2" data-testid="tour-instruction">
                  {instructionFor(step)}
                </Typography>
              ) : null}
              {step?.type === 'type' && isLong(step.value) ? (
                <pre className={classes.value}>{step.value}</pre>
              ) : null}
            </div>
            <div className={classes.buttons}>
              {step?.type === 'type' && isLong(step.value) ? (
                <CopyToClipboardButton size="small" value={step.value}>
                  Copy
                </CopyToClipboardButton>
              ) : null}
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
