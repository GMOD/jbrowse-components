import { createElement } from 'react'

import { act, render, renderHook } from '@testing-library/react'

import { useViewVisibility } from './useViewVisibility.ts'

// the fields the hook reads off a real IntersectionObserverEntry
interface FakeEntry {
  isIntersecting: boolean
  boundingClientRect: { height: number }
  rootBounds: { width: number }
}
type IoCallback = (entries: FakeEntry[]) => void

function entry(
  isIntersecting: boolean,
  height = 0,
  viewportWidth = 1000,
): FakeEntry {
  return {
    isIntersecting,
    boundingClientRect: { height },
    rootBounds: { width: viewportWidth },
  }
}

let cb: IoCallback | undefined
let observed = 0

function installFakeObserver() {
  cb = undefined
  observed = 0
  class FakeIO {
    constructor(callback: IoCallback) {
      cb = callback
    }
    observe() {
      observed++
    }
    unobserve() {}
    disconnect() {}
  }
  // @ts-expect-error minimal stand-in for the observer
  globalThis.IntersectionObserver = FakeIO
}

describe('useViewVisibility', () => {
  const realIO = globalThis.IntersectionObserver

  afterEach(() => {
    globalThis.IntersectionObserver = realIO
  })

  it('falls back to always-visible when IntersectionObserver is unavailable', () => {
    // jsdom has no IntersectionObserver; the hook must mount the view anyway so
    // the test suite and SSR keep the pre-lazy-mount behavior.
    // @ts-expect-error deliberately removing the global for this case
    delete globalThis.IntersectionObserver
    const { result } = renderHook(() => useViewVisibility())
    expect(result.current.visible).toBe(true)
  })

  it('starts hidden then tracks the observer once the ref is mounted', () => {
    installFakeObserver()

    const seen: { visible: boolean; measuredHeight?: number }[] = []
    function Probe() {
      const { ref, visible, measuredHeight } = useViewVisibility()
      seen.push({ visible, measuredHeight })
      return createElement('div', { ref })
    }
    render(createElement(Probe))

    // mounted but the observer hasn't fired: hidden, and nothing measured yet,
    // which is what makes ViewContainer fall back to its own estimate
    expect(seen.at(-1)).toEqual({ visible: false, measuredHeight: undefined })

    act(() => {
      cb?.([entry(true)])
    })
    expect(seen.at(-1)?.visible).toBe(true)

    act(() => {
      cb?.([entry(false, 720)])
    })
    // the height the body had on the way out becomes the spacer's, so the
    // scroll position it used to occupy survives the unmount
    expect(seen.at(-1)).toEqual({ visible: false, measuredHeight: 720 })
  })

  it('reports nothing measured when the body has zero height on the way out', () => {
    installFakeObserver()

    const { result } = renderHook(() => useViewVisibility())
    act(() => {
      cb?.([entry(true)])
    })
    // a minimized view renders no body at all, so it measures 0, which must not
    // become its remembered height
    act(() => {
      cb?.([entry(false, 0)])
    })
    expect(result.current.measuredHeight).toBeUndefined()
  })

  describe('a report made with no viewport to be in', () => {
    function mountVisible() {
      installFakeObserver()
      let visible: boolean | undefined
      function Probe() {
        const view = useViewVisibility()
        visible = view.visible
        return createElement('div', { ref: view.ref })
      }
      render(createElement(Probe))
      act(() => {
        cb?.([entry(true)])
      })
      return () => visible
    }

    it('keeps the body through a screenshot, and asks again after it', () => {
      const visible = mountVisible()
      expect(observed).toBe(1)
      act(() => {
        cb?.([entry(false, 720, 1)])
      })
      expect(visible()).toBe(true)
      expect(observed).toBe(2)

      // the answer to asking again, where the view scrolled away meanwhile
      act(() => {
        cb?.([entry(false, 720)])
      })
      expect(visible()).toBe(false)
    })

    it('unmounts the body in a host that went display: none', () => {
      const visible = mountVisible()
      act(() => {
        cb?.([entry(false, 0, 0)])
      })
      expect(visible()).toBe(false)
    })
  })

  it('does not re-render when the observer reports the same visibility twice', () => {
    installFakeObserver()

    let renders = 0
    function Probe() {
      renders++
      const { ref } = useViewVisibility()
      return createElement('div', { ref })
    }
    render(createElement(Probe))
    const afterMount = renders

    act(() => {
      cb?.([entry(false)])
    })
    expect(renders).toBe(afterMount)
  })
})
