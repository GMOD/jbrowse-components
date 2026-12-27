import { act, fireEvent, render, screen } from '@testing-library/react'
import { userEvent } from '@testing-library/user-event'

import Tooltip from './Tooltip.tsx'

function Subject({ title = 'Hide legend' }: { title?: string } = {}) {
  return (
    <Tooltip title={title}>
      <button type="button" aria-label="Hide legend">
        ×
      </button>
    </Tooltip>
  )
}

function hover(el: HTMLElement) {
  fireEvent.pointerEnter(el, { pointerType: 'mouse' })
}

// A no-op once a test's own `jest.useRealTimers()` already ran; the net is for
// the test that throws before reaching it, which would otherwise leave fake
// timers armed for whatever runs next in this file.
afterEach(() => {
  jest.useRealTimers()
})

// The delay is the whole reason this is not a `title` attribute's one-second
// wait, so it is worth an assertion of its own rather than being fast-forwarded
// past everywhere.
test('a hover raises the bubble only after the enter delay', () => {
  jest.useFakeTimers()
  render(<Subject />)
  const button = screen.getByRole('button')

  hover(button)
  act(() => {
    jest.advanceTimersByTime(200)
  })
  expect(screen.queryByRole('tooltip')).toBeNull()

  act(() => {
    jest.advanceTimersByTime(400)
  })
  expect(screen.getByRole('tooltip').textContent).toBe('Hide legend')
  jest.useRealTimers()
})

test('leaving before the delay elapses raises nothing', () => {
  jest.useFakeTimers()
  render(<Subject />)
  const button = screen.getByRole('button')

  hover(button)
  fireEvent.pointerLeave(button)
  act(() => {
    jest.advanceTimersByTime(2000)
  })
  expect(screen.queryByRole('tooltip')).toBeNull()
  jest.useRealTimers()
})

test('keyboard focus skips the delay, and blur takes it down', () => {
  render(<Subject />)
  const button = screen.getByRole('button')

  fireEvent.focus(button)
  expect(screen.getByRole('tooltip')).toBeTruthy()

  fireEvent.blur(button)
  expect(screen.queryByRole('tooltip')).toBeNull()
})

// Escape is the dismissal a pointer leaving cannot cover: a tooltip raised by
// focus stays up until the focus moves, and a bubble over the thing being read
// is in the way.
test('escape dismisses a tooltip raised by focus', () => {
  render(<Subject />)
  fireEvent.focus(screen.getByRole('button'))
  expect(screen.getByRole('tooltip')).toBeTruthy()

  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('tooltip')).toBeNull()
})

// The press answers "what is this?", so a label still hanging over the control
// that just did something reads as stuck.
test('pressing the trigger takes the bubble down', () => {
  render(<Subject />)
  const button = screen.getByRole('button')

  fireEvent.focus(button)
  expect(screen.getByRole('tooltip')).toBeTruthy()

  fireEvent.pointerDown(button)
  fireEvent.mouseDown(button)
  fireEvent.click(button)
  expect(screen.queryByRole('tooltip')).toBeNull()
})

// A browser fires the press's focus after its pointerdown, so a focus that
// raised the bubble regardless would put it straight back up.
test('the focus a click causes raises nothing', async () => {
  const user = userEvent.setup()
  render(<Subject />)
  const button = screen.getByRole('button')

  await user.click(button)
  expect(document.activeElement).toBe(button)
  expect(button.getAttribute('aria-describedby')).toBeNull()
  expect(screen.queryByRole('tooltip')).toBeNull()
}, 60000)

test('tabbing to the trigger after a click still raises the bubble', async () => {
  const user = userEvent.setup()
  render(
    <>
      <button type="button">before</button>
      <Subject />
    </>,
  )
  const button = screen.getByRole('button', { name: 'Hide legend' })

  await user.click(button)
  await user.tab({ shift: true })
  await user.tab()
  expect(document.activeElement).toBe(button)
  expect(screen.getByRole('tooltip')).toBeTruthy()
}, 60000)

// A touch "hover" is the press that is also about to be a click. Touch users
// get the `aria-label` the control carries, not a bubble over the thing their
// finger is on.
test('a touch pointer raises nothing', () => {
  jest.useFakeTimers()
  render(<Subject />)
  fireEvent.pointerEnter(screen.getByRole('button'), { pointerType: 'touch' })
  act(() => {
    jest.advanceTimersByTime(2000)
  })
  expect(screen.queryByRole('tooltip')).toBeNull()
  jest.useRealTimers()
})

test('an empty title raises nothing', () => {
  jest.useFakeTimers()
  render(<Subject title="" />)
  hover(screen.getByRole('button'))
  act(() => {
    jest.advanceTimersByTime(2000)
  })
  expect(screen.queryByRole('tooltip')).toBeNull()
  jest.useRealTimers()
})

// `aria-describedby` and never `aria-label`: the control's own name has to
// stand on its own, because the node this points at exists only during a hover.
test('the trigger describes itself by the bubble, and keeps its own name', () => {
  render(<Subject />)
  const button = screen.getByRole('button')
  expect(button.getAttribute('aria-describedby')).toBeNull()

  fireEvent.focus(button)
  const tip = screen.getByRole('tooltip')
  expect(button.getAttribute('aria-describedby')).toBe(tip.id)
  expect(button.getAttribute('aria-label')).toBe('Hide legend')
})

// cloneElement over a wrapper element, so the trigger's own handlers have to
// survive rather than be replaced — these controls are absolutely positioned
// inside a legend, where an extra `<span>` moves them.
test("the child's own handlers still fire", () => {
  const onClick = jest.fn()
  const onFocus = jest.fn()
  render(
    <Tooltip title="Hide legend">
      <button
        type="button"
        aria-label="Hide legend"
        onClick={onClick}
        onFocus={onFocus}
      >
        ×
      </button>
    </Tooltip>,
  )
  const button = screen.getByRole('button')
  fireEvent.focus(button)
  fireEvent.click(button)
  expect(onFocus).toHaveBeenCalled()
  expect(onClick).toHaveBeenCalled()
})
