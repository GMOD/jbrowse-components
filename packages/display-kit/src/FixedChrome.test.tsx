import { TrackOverlaySlot } from '@jbrowse/display-ui'
import { fireEvent, render } from '@testing-library/react'

import { FixedChrome } from './FixedChrome.tsx'

// A display binds its wheel to its own panel, natively, to be able to cancel it.
function setup(slot: boolean) {
  const onWheel = jest.fn((event: WheelEvent) => {
    event.preventDefault()
  })
  const outer = jest.fn()
  const listen =
    (listener: (event: WheelEvent) => void) => (el: HTMLElement | null) => {
      el?.addEventListener('wheel', listener)
      return () => {
        el?.removeEventListener('wheel', listener)
      }
    }
  const display = (
    <div data-testid="panel" ref={listen(onWheel)}>
      <FixedChrome>
        <button type="button">Show all reads</button>
      </FixedChrome>
    </div>
  )
  const view = render(
    <div ref={listen(outer)}>
      {slot ? (
        <TrackOverlaySlot zIndex={1}>{display}</TrackOverlaySlot>
      ) : (
        display
      )}
    </div>,
  )
  return { ...view, onWheel, outer }
}

test.each([
  ['lifted into the overlay node', true],
  ['inline, with no overlay node', false],
])(
  'a wheel over a control %s scrolls the display it stands on, once',
  (_, slot) => {
    const { getByText, getByTestId, onWheel, outer } = setup(slot)
    const button = getByText('Show all reads')
    expect(getByTestId('panel').contains(button)).toBe(!slot)
    // false: the display cancelled it, so the page does not scroll too
    expect(fireEvent.wheel(button, { deltaY: 40 })).toBe(false)
    expect(onWheel).toHaveBeenCalledTimes(1)
    expect(onWheel.mock.calls[0]![0].deltaY).toBe(40)
    expect(outer).toHaveBeenCalledTimes(1)
  },
)
