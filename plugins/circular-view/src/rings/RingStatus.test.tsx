import { measureText } from '@jbrowse/core/util'
import { act, fireEvent, render } from '@testing-library/react'

import { RingStatus } from './RingStatus.tsx'

import type { RingDisplay } from './ringHost.ts'

function renderStatus(status: Record<string, unknown>, innerPx = 200) {
  const display = {
    id: 'genes',
    height: 50,
    configuredHeight: 50,
    canvasDrawn: false,
    paintCount: 0,
    painted: false,
    renderNow() {},
    setHostHeight() {},
    RenderingComponent: () => null,
    ...status,
  } as RingDisplay
  const model = {
    id: 'view',
    offsetRadians: 0,
    ringHost: { rings: [{ display, innerPx, outerPx: innerPx + 50 }] },
    trackNameOf: (id: string) => (id === 'genes' ? 'Genes' : ''),
  }
  return render(
    <svg>
      <RingStatus model={model} />
    </svg>,
  )
}

test('a gated ring says so, and a click on it force loads', () => {
  const forceLoad = jest.fn()
  const { getByTestId } = renderStatus({
    displayPhase: 'tooLarge',
    regionTooLargeReason: 'Too many features',
    forceLoad,
  })
  const status = getByTestId('ring-status')
  expect(status.textContent).toContain(
    'Genes: Too many features (click to force load)',
  )
  fireEvent.click(status.querySelector('text')!)
  expect(forceLoad).toHaveBeenCalledTimes(1)
})

test('a ring gated on density advises fewer chromosomes, which refits the circle to fewer bp per px', () => {
  const { getByTestId } = renderStatus({
    displayPhase: 'tooLarge',
    regionTooLargeReason: 'Too many features to display',
    tooLargeStatus: { axis: 'density' },
    forceLoad: jest.fn(),
  })
  const title = getByTestId('ring-status').querySelector('title')!.textContent
  expect(title).toContain('Show fewer chromosomes to see this track')
  expect(title).not.toContain('Zoom in')
})

test('a ring gated on bytes offers only force load, since its budget is per chromosome', () => {
  const { getByTestId } = renderStatus({
    displayPhase: 'tooLarge',
    regionTooLargeReason: 'Requested too much data (40 MB)',
    tooLargeStatus: { axis: 'bytes' },
    forceLoad: jest.fn(),
  })
  expect(getByTestId('ring-status').querySelector('title')!.textContent).toBe(
    'Genes: Requested too much data (40 MB). Force load this track for the rest of the session (may be slow)',
  )
})

test('a failed ring shows its error and retries on a click', () => {
  const reload = jest.fn()
  const { getByTestId } = renderStatus({
    displayPhase: 'error',
    error: new Error('404 Not Found'),
    reload,
  })
  const status = getByTestId('ring-status')
  expect(status.textContent).toContain('404 Not Found')
  fireEvent.click(status.querySelector('text')!)
  expect(reload).toHaveBeenCalledTimes(1)
})

// a long error ran most of the way round, upside down, and dropped the retry
test('a small ring cuts its error short and keeps the way to retry', () => {
  const { getByTestId } = renderStatus(
    {
      displayPhase: 'error',
      error: new Error(
        'HTTP 404 fetching nope.bw bytes 0-65535 (no such file; check the URL)',
      ),
      reload: jest.fn(),
    },
    100,
  )
  const line = getByTestId('ring-status').querySelector('textPath')!
  expect(line.textContent).toMatch(/^Genes: Error: .*… \(click to retry\)$/)
  expect(measureText(line.textContent, 11)).toBeLessThanOrEqual(2 * 125)
})

// the button's words took the whole line
test("a ring too small for both says its track's name", () => {
  const { getByTestId } = renderStatus(
    {
      displayPhase: 'tooLarge',
      regionTooLargeReason: 'Too many features',
      forceLoad: jest.fn(),
    },
    20,
  )
  expect(
    getByTestId('ring-status').querySelector('textPath')!.textContent,
  ).toMatch(/^Genes: /)
})

test("a zoomed ring's line runs along the part of it on screen, at its top if that shows", () => {
  const display = {
    id: 'genes',
    displayPhase: 'tooLarge',
    regionTooLargeReason: 'Too many features',
  } as unknown as RingDisplay
  // between the ends of the line's path, from the circle's middle
  const middleOf = (innerPx: number, centerX: number) => {
    const { container } = render(
      <svg>
        <RingStatus
          model={{
            id: 'view',
            offsetRadians: 0,
            ringHost: { rings: [{ display, innerPx, outerPx: innerPx + 50 }] },
            trackNameOf: () => 'Genes',
            zoomBox: {
              canvasWidth: 400,
              canvasHeight: 300,
              centerX,
              centerY: 150,
              offsetRadians: 0,
            },
          }}
        />
      </svg>,
    )
    const d = container.querySelector('path')!.getAttribute('d')!
    const at = d.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number)
    return { x: (at[0]! + at.at(-2)!) / 2, y: (at[1]! + at.at(-1)!) / 2 }
  }
  const right = middleOf(900, -700)
  expect(right.x - 700).toBeGreaterThan(0)
  expect(Math.abs(right.y)).toBeLessThan(150)
  // the whole ring in the box
  expect(middleOf(70, 200).y).toBeLessThan(0)
})

test('a ring showing its data draws no status', () => {
  const { queryByTestId } = renderStatus({ displayPhase: 'ready' })
  expect(queryByTestId('ring-status')).toBeNull()
})

test('a loading ring names its phase and progress once the load is not instant', () => {
  jest.useFakeTimers()
  try {
    const { queryByTestId, getByTestId } = renderStatus({
      displayPhase: 'loading',
      statusMessage: 'Downloading features',
      statusProgress: 0.42,
    })
    expect(queryByTestId('ring-status')).toBeNull()
    act(() => {
      jest.advanceTimersByTime(250)
    })
    expect(getByTestId('ring-status').textContent).toContain(
      'Downloading features 42%',
    )
  } finally {
    jest.useRealTimers()
  }
})

test('a loading ring with no status yet says Loading', () => {
  jest.useFakeTimers()
  try {
    const { getByTestId } = renderStatus({ displayPhase: 'loading' })
    act(() => {
      jest.advanceTimersByTime(250)
    })
    expect(getByTestId('ring-status').textContent).toContain('Loading')
  } finally {
    jest.useRealTimers()
  }
})

// a textPath puts its baseline on the path, and dominant-baseline does not
// move it in Skia or Qt, so the path itself runs inside the band's middle by
// the middle shift and the line straddles the middle
test('the status line straddles the middle of its band', () => {
  const { getByTestId } = renderStatus({
    displayPhase: 'tooLarge',
    regionTooLargeReason: 'Too many features',
  })
  const status = getByTestId('ring-status')
  expect(status.querySelector('text')?.hasAttribute('dominant-baseline')).toBe(
    false,
  )
  const d = status.querySelector('path')?.getAttribute('d') ?? ''
  expect(Number(/A ([\d.]+) /.exec(d)?.[1])).toBeCloseTo(225 - 11 * 0.28, 6)
})

test('a ring whose error a retry cannot clear offers none', () => {
  const reload = jest.fn()
  const { getByTestId } = renderStatus({
    displayPhase: 'error',
    error: Object.assign(new Error('Zoom in to see this'), {
      regionTooLarge: true,
    }),
    reload,
  })
  const status = getByTestId('ring-status')
  expect(status.textContent).not.toContain('click to retry')
  fireEvent.click(status.querySelector('text')!)
  expect(reload).not.toHaveBeenCalled()
})
