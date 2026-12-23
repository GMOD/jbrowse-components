import { useRef } from 'react'

import { cleanup, render } from '@testing-library/react'
import { observable, runInAction } from 'mobx'

import { useFitTracks } from './useFitTracks.ts'

import type { FitDisplay } from './fitTracks.ts'
import type { WorkspaceSessionType } from './types.ts'
import type { AbstractViewModel } from '@jbrowse/core/util'

const CHROME_PX = 100
const originalResizeObserver = globalThis.ResizeObserver

beforeEach(() => {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
})

afterEach(() => {
  cleanup()
  jest.restoreAllMocks()
  globalThis.ResizeObserver = originalResizeObserver
})

function display(own: number) {
  return observable(
    {
      own,
      fit: undefined as number | undefined,
      heightHeld: false,
      get unfittedHeight(): number {
        return this.own
      },
      get height(): number {
        return Math.min(this.own, this.fit ?? Infinity)
      },
      setFitHeight(height: number | undefined) {
        this.fit = height
      },
    },
    {},
    { autoBind: true },
  )
}

function renderFit(displays: FitDisplay[], { portPx }: { portPx: number }) {
  const prefs = observable({ on: true })
  const views = [
    { id: 'v', ownTracks: displays.map(activeDisplay => ({ activeDisplay })) },
  ] as unknown as AbstractViewModel[]
  const session = {
    getPreference: () => prefs.on,
  } as unknown as WorkspaceSessionType
  jest.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(portPx)
  jest.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(
    () =>
      ({
        height: CHROME_PX + displays.reduce((a, d) => a + d.height, 0),
      }) as DOMRect,
  )
  function Stack() {
    const ref = useRef<HTMLDivElement>(null)
    useFitTracks(ref, views, session)
    return (
      <div style={{ overflowY: 'auto' }}>
        <div ref={ref} />
      </div>
    )
  }
  render(<Stack />)
  return prefs
}

test('tracks past the port draw shorter, and follow the preference', () => {
  const ds = [display(300), display(300)]
  const prefs = renderFit(ds, { portPx: 500 })
  expect(ds.map(d => d.height)).toEqual([200, 200])
  runInAction(() => {
    prefs.on = false
  })
  expect(ds.map(d => d.height)).toEqual([300, 300])
})

test('a track asking for more height later shares the same room', () => {
  const ds = [display(200), display(200)]
  renderFit(ds, { portPx: 500 })
  expect(ds.map(d => d.height)).toEqual([200, 200])
  runInAction(() => {
    ds[1]!.own = 600
  })
  expect(ds.reduce((a, d) => a + d.height, 0)).toBe(400)
})

test('a port with no layout fits nothing', () => {
  const ds = [display(300)]
  renderFit(ds, { portPx: 0 })
  expect(ds[0]!.height).toBe(300)
})
