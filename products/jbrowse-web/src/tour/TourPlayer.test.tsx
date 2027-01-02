import { useState } from 'react'

import { createJBrowseTheme } from '@jbrowse/core/ui'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, screen } from '@testing-library/react'

import TourPlayer from './TourPlayer.tsx'
import { instructionFor } from './spots.ts'
import { parseTour } from './tour.ts'

const POLL = 200

function place(el: Element, left: number, top: number) {
  el.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: left, y: top, width: 100, height: 30 })
}

function tick() {
  act(() => {
    jest.advanceTimersByTime(POLL)
  })
}

function press(el: Element, at: { clientX: number; clientY: number }) {
  fireEvent.mouseDown(el, at)
  fireEvent.mouseUp(el, at)
  fireEvent.click(el, at)
}

const instruction = () => screen.getByTestId('tour-instruction').textContent

const theme = createJBrowseTheme()
const onClose = jest.fn()

function Page() {
  return (
    <ThemeProvider theme={theme}>
      <App />
      <TourPlayer tour={tour} onClose={onClose} />
    </ThemeProvider>
  )
}

function App() {
  const [menuOpen, setMenuOpen] = useState(false)
  const open = () => {
    setMenuOpen(true)
  }
  return (
    <div>
      <button
        data-testid="menu"
        aria-label="View menu"
        ref={placeAt(10, 10)}
        onClick={open}
      >
        ...
      </button>
      <button data-testid="shortcut" onClick={open}>
        shortcut
      </button>
      {menuOpen ? <span ref={placeAt(10, 60)}>Highlights</span> : null}
      <input data-testid="label" ref={placeAt(10, 120)} />
    </div>
  )
}

const placeAt = (left: number, top: number) => (el: Element | null) => {
  if (el) {
    place(el, left, top)
  }
}

const tour = parseTour(
  JSON.stringify({
    goal: 'Name a highlight',
    steps: [
      { type: 'click', selector: '[data-testid="menu"]', say: 'Open it' },
      { type: 'click', text: 'Highlights' },
      {
        type: 'type',
        selector: '[data-testid="label"]',
        value: 'PTEN',
        say: 'Name it',
      },
      { type: 'press', key: 'Enter' },
    ],
    done: 'Named',
  }),
)!

beforeEach(() => {
  jest.useFakeTimers()
})
afterEach(() => {
  jest.useRealTimers()
})

test('a tour rings each target and moves on as the reader takes the step', () => {
  render(<Page />)
  tick()
  expect(instruction()).toBe('Click “View menu”')
  expect(screen.getByTestId('tour-card').textContent).toContain('Open it')
  expect(screen.getByTestId('tour-ring').style.top).toBe('6px')

  // a click elsewhere is not the step
  press(screen.getByTestId('label'), { clientX: 50, clientY: 130 })
  expect(instruction()).toBe('Click “View menu”')

  press(screen.getByTestId('menu'), { clientX: 50, clientY: 20 })
  expect(instruction()).toBe('Click “Highlights”')
  // a line belongs to the step that carries it, so it cannot lag behind
  expect(screen.getByTestId('tour-card').textContent).not.toContain('Open it')
  tick()
  // the card quotes the label, and the ring is on the menu item, not the card
  expect(screen.getByTestId('tour-ring').style.top).toBe('56px')
  press(screen.getByText('Highlights'), { clientX: 50, clientY: 70 })

  expect(instruction()).toBe('Type “PTEN” into the ringed field')
  fireEvent.input(screen.getByTestId('label'), { target: { value: 'PT' } })
  expect(instruction()).toBe('Type “PTEN” into the ringed field')
  fireEvent.input(screen.getByTestId('label'), { target: { value: 'pten' } })

  expect(instruction()).toBe('Press Enter')
  fireEvent.keyDown(document.body, { key: 'Enter' })
  expect(screen.getByTestId('tour-card').textContent).toContain('Named')

  fireEvent.click(screen.getByText('Close'))
  expect(onClose).toHaveBeenCalled()
})

test('going straight to the next target takes both steps', () => {
  render(<Page />)
  tick()
  fireEvent.click(screen.getByTestId('shortcut'))
  tick()
  expect(instruction()).toBe('Click “View menu”')
  press(screen.getByText('Highlights'), { clientX: 50, clientY: 70 })
  expect(instruction()).toBe('Type “PTEN” into the ringed field')
})

test('a selector the browser rejects rings nothing and breaks nothing', () => {
  const broken = parseTour(
    JSON.stringify({
      goal: 'x',
      steps: [{ type: 'click', selector: 'button::-p-text(Go)' }],
    }),
  )!
  render(
    <ThemeProvider theme={theme}>
      <TourPlayer tour={broken} onClose={onClose} />
    </ThemeProvider>,
  )
  tick()
  expect(instruction()).toBe('Click the ringed control')
  expect(screen.queryByTestId('tour-ring')).toBeNull()
})

test('a drag and a click on a locus say where', () => {
  const steps = [
    {
      type: 'drag',
      fromAnchor: { loc: 'chr10:100', band: '.strip' },
      toAnchor: { loc: 'chr10:200', band: '.strip' },
    },
    { type: 'drag', fromAnchor: { text: 'lncRNA' }, toAnchor: {} },
    { type: 'click', anchor: { trackId: 'genes', loc: 'chr10:150' } },
  ]
  expect(
    parseTour(JSON.stringify({ goal: 'x', steps }))?.steps.map(instructionFor),
  ).toEqual([
    'Drag along the ringed strip from chr10:100 to chr10:200',
    'Drag from “lncRNA” to the second',
    'Click at chr10:150',
  ])
})

test('a tour with a step this build cannot read is not played', () => {
  expect(
    parseTour(JSON.stringify({ goal: 'x', steps: [{ type: 'teleport' }] })),
  ).toBeUndefined()
  expect(parseTour('not json')).toBeUndefined()
})

test('Copy works on a plain http page, which has no navigator.clipboard', async () => {
  jest.useRealTimers()
  const execCommand = jest.fn(() => true)
  Object.defineProperty(document, 'execCommand', {
    value: execCommand,
    configurable: true,
  })
  const long = parseTour(
    JSON.stringify({
      goal: 'x',
      steps: [{ type: 'type', selector: 'input', value: 'line 1\nline 2' }],
    }),
  )!
  render(
    <ThemeProvider theme={theme}>
      <TourPlayer tour={long} onClose={onClose} />
    </ThemeProvider>,
  )
  fireEvent.click(screen.getByText('Copy'))
  await screen.findByText('Copied to clipboard!')
  expect(execCommand).toHaveBeenCalledWith('copy')
})

test('the tour hides while a login dialog is open, hears nothing, and goes on at its step', () => {
  render(<Page />)
  tick()
  const before = instruction()
  const dialog = document.createElement('div')
  dialog.dataset.loginDestination = ''
  document.body.append(dialog)
  // before the next poll hides the card, too
  press(screen.getByTestId('menu'), { clientX: 50, clientY: 20 })
  expect(instruction()).toBe(before)
  tick()
  expect(screen.queryByTestId('tour-card')).toBeNull()
  expect(screen.queryByTestId('tour-ring')).toBeNull()
  dialog.remove()
  tick()
  expect(instruction()).toBe(before)
  press(screen.getByTestId('menu'), { clientX: 50, clientY: 20 })
  expect(instruction()).not.toBe(before)
})
