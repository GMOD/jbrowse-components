import PluginManager from '@jbrowse/core/PluginManager'
import { createJBrowseTheme } from '@jbrowse/core/ui/theme'
import { SimpleFeature } from '@jbrowse/core/util'
import { types } from '@jbrowse/mobx-state-tree'
import { ThemeProvider } from '@mui/material/styles'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'

import stateModelFactory from '../model.ts'
import { labelWidthPx } from '../rulerLabels.ts'
import CircularView from './CircularView.tsx'

import type { CircularViewModel } from '../model.ts'

// where the middle of the circle sits in client coordinates. jsdom reports an
// all-zero bounding rect, so this is the figure's own offset, and it moves as
// soon as anything zooms
function centerOf(view: CircularViewModel) {
  const [originX, originY] = view.figureOriginXY
  const [cx, cy] = view.centerXY
  return { x: originX + cx, y: originY + cy }
}

const chr1 = { assemblyName: 'test', refName: 'chr1', start: 0, end: 1_000_000 }

// the smallest tree the view renders in: getSession wants a parent carrying
// rpcManager + configuration, and the ruler asks the assembly for a refName
// color. No tracks, so the figure is the ideogram alone
function setup(regions = [chr1]) {
  const pluginManager = new PluginManager()
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const Session = types
    .model('Session', {
      view: stateModelFactory(pluginManager),
    })
    .volatile(() => ({
      rpcManager: {},
      configuration: {},
      assemblyManager: {
        get: () => ({
          initialized: true,
          getRefNameColor: () => undefined,
          isCircularRefName: () => false,
        }),
      },
    }))
  const { view } = Session.create({
    view: { type: 'CircularView' },
  }) as unknown as { view: CircularViewModel }
  view.setWidth(800)
  view.setHeight(400)
  view.setDisplayedRegions(regions)
  const { getByTestId } = render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <CircularView model={view} />
    </ThemeProvider>,
  )
  const root = getByTestId(view.id)
  return { view, root, svg: root.querySelector('svg')! }
}

// A press under the drag threshold deliberately never captures the pointer, so
// that the chords underneath still get their click. Released anywhere but on
// this <svg> — the controls above the figure, outside the window —
// no pointerup arrives, and the press used to stay latched: the next plain
// hover passed the threshold and spun the figure with no button held
test('a press released off the figure does not latch the rotation', () => {
  const { view, svg } = setup()
  const center = centerOf(view)
  const before = view.offsetRadians

  fireEvent.pointerDown(svg, {
    clientX: center.x + 50,
    clientY: center.y,
    buttons: 1,
  })
  // the release happened somewhere this <svg> never hears about; all it sees is
  // a later hover
  fireEvent.pointerMove(svg, {
    clientX: center.x,
    clientY: center.y + 50,
    buttons: 0,
  })
  expect(view.offsetRadians).toBe(before)

  // and the stale press is gone, rather than waiting to fire on the next move
  fireEvent.pointerMove(svg, {
    clientX: center.x - 50,
    clientY: center.y,
    buttons: 1,
  })
  expect(view.offsetRadians).toBe(before)
})

test('a held drag rotates the figure by the angle it travelled', () => {
  const { view, svg } = setup()
  const center = centerOf(view)
  const before = view.offsetRadians

  fireEvent.pointerDown(svg, {
    pointerId: 1,
    clientX: center.x + 50,
    clientY: center.y,
    buttons: 1,
  })
  fireEvent.pointerMove(svg, {
    pointerId: 1,
    clientX: center.x,
    clientY: center.y + 50,
    buttons: 1,
  })
  expect(view.offsetRadians - before).toBeCloseTo(Math.PI / 2)
})

// The wheel handler accumulates and writes the model once per animation frame,
// so nothing lands until the frame runs. A queue the test owns, drained after
// the whole burst, is the only way to see both halves: what the model ends up
// at, and how many frames it took to get there.
function wheelAt(
  view: CircularViewModel,
  root: Element,
  events: {
    deltaX: number
    deltaY: number
    deltaMode?: number
    ctrlKey?: boolean
  }[],
) {
  const frames: FrameRequestCallback[] = []
  const raf = jest
    .spyOn(window, 'requestAnimationFrame')
    .mockImplementation(cb => frames.push(cb))
  const center = centerOf(view)
  for (const event of events) {
    fireEvent.wheel(root, { ...event, clientX: center.x, clientY: center.y })
  }
  raf.mockRestore()
  for (const frame of frames) {
    frame(0)
  }
  return frames.length
}

// a trackpad's horizontal swipe carries a little vertical noise and vice versa,
// so running both arms of the wheel handler meant every rotation gesture also
// crept the zoom
test('a wheel gesture either rotates or zooms, not both', () => {
  const { view, root } = setup()

  const beforeRadians = view.offsetRadians
  const beforeBpPerPx = view.bpPerPx
  wheelAt(view, root, [{ deltaX: 100, deltaY: 1 }])
  expect(view.offsetRadians).not.toBe(beforeRadians)
  expect(view.bpPerPx).toBe(beforeBpPerPx)

  const afterRotate = view.offsetRadians
  wheelAt(view, root, [{ deltaX: 1, deltaY: 100 }])
  expect(view.offsetRadians).toBe(afterRotate)
  expect(view.bpPerPx).not.toBe(beforeBpPerPx)
})

// a rotation moves neither the ring's zoom nor its offset, which are what its
// display clears its own hover on
test('a wheel rotation takes the pointer off the ring under it', () => {
  const { view, root, svg } = setup()
  const strip = document.createElement('div')
  const canvas = document.createElement('canvas')
  strip.append(canvas)
  view.ringHost.stripElements.set('ring', strip)
  jest
    .spyOn(view.ringHost, 'ringHit')
    .mockReturnValue({ ring: { display: { id: 'ring' } }, x: 0, y: 0 } as never)
  const heard: string[] = []
  for (const type of ['mousemove', 'mouseout']) {
    canvas.addEventListener(type, () => heard.push(type))
  }
  const c = centerOf(view)
  fireEvent.pointerMove(svg, { clientX: c.x + 10, clientY: c.y, buttons: 0 })
  expect(heard).toEqual(['mousemove'])

  wheelAt(view, root, [{ deltaX: 100, deltaY: 0 }])
  expect(heard).toEqual(['mousemove', 'mouseout'])
})

// `deltaY` is only pixels when `deltaMode` says so. Firefox reports whole LINES
// for a mouse wheel (mode 1, deltaY ±3) where Chrome reports pixels (mode 0,
// deltaY ±100), so the raw number zoomed a Firefox notch 0.3% against Chrome's
// 10% — a wheel that visibly did nothing.
test.each([
  ['zoom', { deltaX: 0, deltaY: 3, deltaMode: 1 }, 'bpPerPx'],
  ['rotation', { deltaX: 3, deltaY: 0, deltaMode: 1 }, 'offsetRadians'],
] as const)('a line-mode wheel %s is a whole notch', (_name, event, key) => {
  const { view, root } = setup()
  const before = view[key]
  wheelAt(view, root, [event])
  // 3 lines is 120px, so within a hair of Chrome's 100px notch rather than
  // within a hair of nothing
  expect(Math.abs(view[key] / before - 1)).toBeGreaterThan(0.05)
})

// One model write per frame, not per event: a trackpad burst is dozens of
// events between paints, and each write re-lays every slice and redraws every
// chord. Summed deltas zoom by exactly what applying each in turn would have,
// since exp is multiplicative.
test('a burst of wheel events collapses into one zoom', () => {
  const { view: burst, root: burstRoot } = setup()
  const { view: single, root: singleRoot } = setup()

  const frames = wheelAt(burst, burstRoot, [
    { deltaX: 0, deltaY: 40 },
    { deltaX: 0, deltaY: 40 },
    { deltaX: 0, deltaY: 40 },
  ])
  wheelAt(single, singleRoot, [{ deltaX: 0, deltaY: 120 }])

  expect(frames).toBe(1)
  expect(burst.bpPerPx).toBeCloseTo(single.bpPerPx)
})

// a trackpad pinch arrives as ctrl+wheel, a few px an event
test('a pinch zooms, and never rotates', () => {
  const { view, root } = setup()
  const { bpPerPx, offsetRadians } = view
  for (let i = 0; i < 10; i++) {
    wheelAt(view, root, [{ deltaX: 5, deltaY: -4, ctrlKey: true }])
  }
  expect(bpPerPx / view.bpPerPx).toBeGreaterThan(4)
  expect(view.offsetRadians).toBe(offsetRadians)
})

// The move handler waves through anything with a button held, so a press it
// never should have latched spins the figure — here under the context menu the
// same click opens.
test('a right-button drag does not rotate the figure', () => {
  const { view, svg } = setup()
  const center = centerOf(view)
  const before = view.offsetRadians

  fireEvent.pointerDown(svg, {
    clientX: center.x + 50,
    clientY: center.y,
    button: 2,
    buttons: 2,
  })
  fireEvent.pointerMove(svg, {
    clientX: center.x,
    clientY: center.y + 50,
    buttons: 2,
  })
  expect(view.offsetRadians).toBe(before)
})

// The resting chords are canvas pixels, so the svg routes a pointer off every
// ring to the chord the view's displays answer for there: a move is the hover
// the highlight and tooltip read, a click reaches the display, and a leave
// clears it
test('a pointer off every ring reaches the chord under it', () => {
  const { view, svg } = setup()
  const clicked: string[] = []
  const feature = new SimpleFeature({
    uniqueId: 'f1',
    refName: 'chr1',
    start: 1,
    end: 2,
  })
  const display = {
    id: 'd',
    displayPhase: 'ready' as const,
    chordCell: undefined,
    hitAt: () => undefined,
    clickFeature: (f: { id: () => string }) => {
      clicked.push(f.id())
    },
    shapeLabel: () => 'the chord under the pointer',
  }
  // a hit only to the right of the centre, in the screen frame
  jest
    .spyOn(view, 'chordAt')
    .mockImplementation((dx, dy) =>
      dx > 0 && Math.abs(dy) < 5 ? { display, feature } : undefined,
    )
  const c = centerOf(view)
  fireEvent.pointerMove(svg, { clientX: c.x + 10, clientY: c.y, buttons: 0 })
  expect(view.hoveredChord?.feature.id()).toBe('f1')
  expect(document.body.textContent).toContain('the chord under the pointer')

  fireEvent.pointerMove(svg, { clientX: c.x - 10, clientY: c.y, buttons: 0 })
  expect(view.hoveredChord).toBeUndefined()

  fireEvent.click(svg, { clientX: c.x + 10, clientY: c.y })
  expect(clicked).toEqual(['f1'])

  fireEvent.pointerMove(svg, { clientX: c.x + 10, clientY: c.y, buttons: 0 })
  fireEvent.pointerLeave(svg)
  expect(view.hoveredChord).toBeUndefined()
})

// the band is 8 px deep, so its ticks and label answer for it too
test('a click of either button on a chromosome or its label opens its menu', () => {
  const { view, svg } = setup([chr1, { ...chr1, refName: 'chr2' }])
  const [, chr2] = view.staticSlices
  const angle = (chr2!.startRadians + chr2!.endRadians) / 2 + view.offsetRadians
  const c = centerOf(view)
  const at = (r: number) => ({
    clientX: c.x + r * Math.cos(angle),
    clientY: c.y + r * Math.sin(angle),
  })
  const band = at(view.radiusPx + 6)
  const label = at(view.radiusPx + 35)

  // false when the browser's own menu is refused
  expect(fireEvent.contextMenu(svg, label)).toBe(false)
  expect(screen.getByText('Show only chr2')).toBeTruthy()
  fireEvent.click(screen.getByText('Hide chr2'))
  expect(view.displayedRegions.map(r => r.refName)).toEqual(['chr1'])

  view.showAllRegions()
  fireEvent.click(svg, band)
  expect(screen.getByText('Show only chr2')).toBeTruthy()
})

test('a click off every chromosome opens no menu', () => {
  const { view, svg } = setup([chr1, { ...chr1, refName: 'chr2' }])
  const c = centerOf(view)
  expect(fireEvent.contextMenu(svg, { clientX: c.x, clientY: c.y })).toBe(true)
  expect(screen.queryByRole('menu')).toBeNull()
})

test('a right-click partway through a drag opens no menu', () => {
  const { view, svg } = setup([chr1, { ...chr1, refName: 'chr2' }])
  const c = centerOf(view)
  const [slice] = view.staticSlices
  const angle =
    (slice!.startRadians + slice!.endRadians) / 2 + view.offsetRadians
  const r = view.radiusPx + 6
  const at = {
    clientX: c.x + r * Math.cos(angle),
    clientY: c.y + r * Math.sin(angle),
    pointerId: 1,
  }
  fireEvent.pointerDown(svg, { ...at, button: 0, buttons: 1 })
  fireEvent.pointerMove(svg, { ...at, clientX: at.clientX - 20, buttons: 1 })
  fireEvent.contextMenu(svg, at)
  expect(screen.queryByRole('menu')).toBeNull()
})

// where a label of the figure lands in the view's box
function placeOf(view: CircularViewModel, text: Element) {
  const [x = 0, y = 0] = /translate\(([-\d.e]+),([-\d.e]+)\)/
    .exec(text.getAttribute('transform')!)!
    .slice(1)
    .map(Number)
  const [cx, cy] = view.circleCenterXY
  const cos = Math.cos(view.offsetRadians)
  const sin = Math.sin(view.offsetRadians)
  return [cx + x * cos - y * sin, cy + x * sin + y * cos] as const
}

// a name sat at the middle of its whole arc, off screen or cut in half
test('a zoomed circle names every chromosome with room for a name on screen', () => {
  const chr2 = { ...chr1, refName: 'chr2' }
  const { view, root } = setup([chr1, chr2])
  const named = (refName: string) =>
    [...root.querySelectorAll('text')].find(t => t.textContent === refName)
  act(() => {
    // the gap between the two, at the bottom of the circle
    view.zoomToPoint(view.bpPerPx / 12, 0, view.radiusPx)
  })
  for (const refName of ['chr1', 'chr2']) {
    const [x, y] = placeOf(view, named(refName)!)
    expect(x).toBeGreaterThan(0)
    expect(x).toBeLessThan(view.width)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(view.height)
  }
  act(() => {
    // well inside chr1, on the right
    view.resetView()
    view.zoomToPoint(view.bpPerPx / 12, view.radiusPx, 0)
  })
  expect(named('chr1')).toBeTruthy()
  expect(named('chr2')).toBeUndefined()
})

// one contig too small for its name along its arc turns every name outward
test('a name that radiates is whole on screen where its arc has the room', () => {
  const long = { ...chr1, refName: 'chromosome_one' }
  const small = { ...chr1, refName: 'small_contig', end: 40_000 }
  const { view, root } = setup([long, { ...chr1, refName: 'chr2' }, small])
  act(() => {
    // the right of the circle, inside the first chromosome, near the box's edge
    view.zoomToPoint(view.bpPerPx / 3, view.radiusPx, 0)
    view.zoomToPoint(view.bpPerPx, view.radiusPx, 0)
  })
  const text = [...root.querySelectorAll('text')].find(
    t => t.textContent === long.refName,
  )!
  const [cx, cy] = view.circleCenterXY
  const [x, y] = placeOf(view, text)
  const r = Math.hypot(x - cx, y - cy)
  const out = 1 + labelWidthPx(long.refName) / r
  for (const k of [1, out]) {
    const px = cx + (x - cx) * k
    const py = cy + (y - cy) * k
    expect(px).toBeGreaterThan(0)
    expect(px).toBeLessThan(view.width)
    expect(py).toBeGreaterThan(0)
    expect(py).toBeLessThan(view.height)
  }
})

test('a one-chromosome circle keeps its title on screen in a zoom', () => {
  const { view } = setup()
  act(() => {
    view.zoomToPoint(view.bpPerPx / 12, view.radiusPx, 0)
  })
  const at = /translate\(([-\d.e]+) ([-\d.e]+)\)/.exec(
    screen.getByTestId('circular-middle-title').getAttribute('transform')!,
  )!
  const x = view.circleCenterXY[0] + Number(at[1])
  expect(view.circleCenterXY[0]).toBeLessThan(0)
  expect(x).toBeGreaterThan(0)
  expect(x).toBeLessThan(view.width / 2)
})

test('a canvas that fails says so, and Retry gives it a fresh one', async () => {
  const { view } = setup()
  const { chordPass } = view
  // a backend that starts clears the error, so the failure comes after it
  await waitFor(() => {
    expect(chordPass.currentRenderingBackend).toBeTruthy()
  })
  const failed = screen.getByTestId('circular-chord-canvas')
  act(() => {
    chordPass.setRenderError(new Error('boom-render-error'))
  })
  expect(screen.getByText(/boom-render-error/)).toBeTruthy()
  fireEvent.click(screen.getByTestId('reload_button'))
  expect(screen.queryByText(/boom-render-error/)).toBeNull()
  expect(screen.getByTestId('circular-chord-canvas')).not.toBe(failed)
})
