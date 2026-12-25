import { useState } from 'react'

import { types } from '@jbrowse/mobx-state-tree'
import { act, fireEvent, render } from '@testing-library/react'

import { useLaneSlide } from './useLaneSlide.ts'

import type { LaneSlideModel } from './useLaneSlide.ts'

afterEach(() => {
  jest.useRealTimers()
  jest.restoreAllMocks()
})

const SlideModel = types
  .model({})
  .volatile(() => ({
    laneDragPx: new Map<string, number>() as ReadonlyMap<string, number>,
    ended: [] as string[],
    movedPx: 0,
  }))
  .views(() => ({
    slidableLaneAt(_y: number): string | undefined {
      return 'peach'
    },
  }))
  .actions(self => ({
    setLaneDragPx(assemblyName: string, dxPx: number) {
      self.laneDragPx = new Map([[assemblyName, dxPx]])
    },
    endLaneDrag(assemblyName: string) {
      self.ended.push(assemblyName)
      self.movedPx += self.laneDragPx.get(assemblyName) ?? 0
      self.laneDragPx = new Map()
    },
  }))

function Harness({ model }: { model: LaneSlideModel }) {
  const [panel, setPanel] = useState<HTMLDivElement | null>(null)
  const slide = useLaneSlide(model, panel)
  return (
    <div data-testid="panel" ref={setPanel} onPointerDown={slide}>
      <canvas data-testid="canvas" />
      <span data-testid="label">peach</span>
    </div>
  )
}

function pointer(type: string, init: PointerEventInit) {
  act(() => {
    window.dispatchEvent(new PointerEvent(type, init))
  })
}

test("a second finger neither moves a lane's slide nor ends it", () => {
  jest.spyOn(window, 'requestAnimationFrame').mockImplementation(cb => {
    cb(0)
    return 1
  })
  const model = SlideModel.create()
  const { getByTestId } = render(<Harness model={model} />)
  act(() => {
    fireEvent.pointerDown(getByTestId('canvas'), {
      button: 0,
      isPrimary: true,
      pointerId: 1,
      clientX: 100,
    })
  })
  pointer('pointermove', { pointerId: 2, clientX: 400 })
  pointer('pointermove', { pointerId: 1, clientX: 130 })
  expect(model.laneDragPx.get('peach')).toBe(30)
  pointer('pointerup', { pointerId: 2, clientX: 400 })
  expect(model.ended).toEqual([])
  pointer('pointerup', { pointerId: 1, clientX: 130 })
  expect(model.ended).toEqual(['peach'])
  expect(model.movedPx).toBe(30)
})

test('a press by a second finger starts no slide', () => {
  const model = SlideModel.create()
  const { getByTestId } = render(<Harness model={model} />)
  act(() => {
    fireEvent.pointerDown(getByTestId('canvas'), {
      button: 0,
      isPrimary: false,
      pointerId: 2,
      clientX: 100,
    })
  })
  pointer('pointermove', { pointerId: 2, clientX: 160 })
  pointer('pointerup', { pointerId: 2, clientX: 160 })
  expect(model.laneDragPx.size).toBe(0)
  expect(model.ended).toEqual([])
})

test('a press on a lane label over the canvas starts no slide', () => {
  const model = SlideModel.create()
  const { getByTestId } = render(<Harness model={model} />)
  act(() => {
    fireEvent.pointerDown(getByTestId('label'), {
      button: 0,
      pointerId: 1,
      clientX: 100,
    })
  })
  pointer('pointerup', { pointerId: 1, clientX: 160 })
  expect(model.ended).toEqual([])
})

function sideScroll(canvas: HTMLElement, deltaX: number) {
  act(() => {
    fireEvent.wheel(canvas, { deltaX, deltaY: 0 })
  })
}

test('a lane dragged right after a side-scroll moves by the two together, each once', () => {
  jest.useFakeTimers()
  const model = SlideModel.create()
  const { getByTestId } = render(<Harness model={model} />)
  const canvas = getByTestId('canvas')
  sideScroll(canvas, -40)
  act(() => {
    fireEvent.pointerDown(canvas, {
      button: 0,
      isPrimary: true,
      pointerId: 1,
      clientX: 100,
    })
  })
  pointer('pointermove', { pointerId: 1, clientX: 160 })
  act(() => {
    jest.advanceTimersByTime(1000)
  })
  pointer('pointerup', { pointerId: 1, clientX: 160 })
  expect(model.movedPx).toBe(100)
})

test('a side-scroll while a lane is held by a drag moves nothing twice', () => {
  jest.useFakeTimers()
  const model = SlideModel.create()
  const { getByTestId } = render(<Harness model={model} />)
  const canvas = getByTestId('canvas')
  act(() => {
    fireEvent.pointerDown(canvas, {
      button: 0,
      isPrimary: true,
      pointerId: 1,
      clientX: 100,
    })
  })
  pointer('pointermove', { pointerId: 1, clientX: 160 })
  act(() => {
    jest.advanceTimersByTime(100)
  })
  sideScroll(canvas, -40)
  act(() => {
    jest.advanceTimersByTime(1000)
  })
  pointer('pointerup', { pointerId: 1, clientX: 160 })
  expect(model.movedPx).toBe(60)
})
