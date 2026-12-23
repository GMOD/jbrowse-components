import { StrictMode } from 'react'

import { act, renderHook } from '@testing-library/react'

import { onDeviceLost } from './gpuDevice.ts'
import { RECOVERY_WINDOW_MS } from './recoveryBudget.ts'
import {
  CONTEXT_LOST_REPORT_GRACE_MS,
  createGpuDeviceLostError,
  isGpuContextLostError,
  OFFSCREEN_RELEASE_BAND,
  useRenderingBackend,
} from './useRenderingBackend.ts'

jest.mock('./gpuDevice.ts', () => ({
  onDeviceLost: jest.fn(() => jest.fn()),
}))

let consoleErrorSpy: jest.SpyInstance

beforeEach(() => {
  jest.useFakeTimers()
  jest.mocked(onDeviceLost).mockClear()
  consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  jest.useRealTimers()
  consoleErrorSpy.mockRestore()
})

function simulateDeviceLost() {
  const listener = jest.mocked(onDeviceLost).mock.calls.at(-1)?.[0]
  listener?.()
}

function createMockFactory(shouldReject = false) {
  return (_canvas: HTMLCanvasElement) => {
    if (shouldReject) {
      return Promise.reject(new Error('GPU crash'))
    }
    return Promise.resolve({ dispose: jest.fn(), setErrorHandler: jest.fn() })
  }
}

function createMockModel() {
  return {
    startRenderingBackend: jest.fn(),
    stopRenderingBackend: jest.fn(),
    renderNow: jest.fn(),
    renderError: undefined as unknown,
    setRenderError: jest.fn(),
    setOffScreen: jest.fn(),
  }
}

// setRenderError actually mutates renderError so the recovery effect (which
// reads model.renderError) observes it across rerenders, mirroring the observer
// re-render that drives it in the app.
function createReactiveModel() {
  const model = {
    startRenderingBackend: jest.fn(),
    stopRenderingBackend: jest.fn(),
    renderNow: jest.fn(),
    renderError: undefined as unknown,
    setRenderError: jest.fn((e: unknown) => {
      model.renderError = e
    }),
    setOffScreen: jest.fn(),
  }
  return model
}

describe('useRenderingBackend', () => {
  test('initializes backend and starts it on success', async () => {
    const factory = createMockFactory()
    const canvas = document.createElement('canvas')
    const model = createMockModel()

    const { result } = renderHook(() => useRenderingBackend(factory, model))

    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    // clears any stale error then starts the backend
    expect(model.setRenderError).toHaveBeenCalledWith(undefined)
    expect(model.startRenderingBackend).toHaveBeenCalledTimes(1)
    expect(model.startRenderingBackend.mock.calls[0]![0]).toBeDefined()
  })

  test('reports error via setRenderError when factory rejects', async () => {
    const factory = createMockFactory(true)
    const canvas = document.createElement('canvas')
    const model = createMockModel()

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    expect(model.startRenderingBackend).not.toHaveBeenCalled()
    expect(model.setRenderError).toHaveBeenCalledWith(expect.any(Error))
  })

  test('retry clears error via setRenderError', async () => {
    const factory = createMockFactory(true)
    const canvas = document.createElement('canvas')
    const model = createMockModel()

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    expect(model.setRenderError).toHaveBeenLastCalledWith(expect.any(Error))

    act(() => {
      result.current.retry()
    })

    expect(model.setRenderError).toHaveBeenLastCalledWith(undefined)
  })

  test('does nothing when canvas ref is null', async () => {
    const factory = createMockFactory()
    const model = createMockModel()

    renderHook(() => useRenderingBackend(factory, model))
    await act(async () => {})

    expect(model.startRenderingBackend).not.toHaveBeenCalled()
    expect(model.setRenderError).not.toHaveBeenCalled()
  })

  test('disposes old backend and re-initializes on WebGL context restore', async () => {
    const canvas = document.createElement('canvas')
    const dispose = jest.fn()
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose, setErrorHandler: jest.fn() })
    const model = createMockModel()

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(1)
    expect(model.startRenderingBackend).toHaveBeenCalledTimes(1)

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    act(() => {
      canvas.dispatchEvent(new Event('webglcontextrestored'))
    })
    await act(async () => {})

    expect(dispose).toHaveBeenCalledTimes(1)
    expect(model.stopRenderingBackend).toHaveBeenCalledTimes(1)
    expect(factory).toHaveBeenCalledTimes(2)
    expect(model.startRenderingBackend).toHaveBeenCalledTimes(2)
  })

  test('prevents default on webglcontextlost to allow restore', async () => {
    const canvas = document.createElement('canvas')
    const factory = createMockFactory()
    const model = createMockModel()
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    const event = new Event('webglcontextlost', { cancelable: true })
    canvas.dispatchEvent(event)

    expect(event.defaultPrevented).toBe(true)
  })

  test('disposes old backend and re-initializes on WebGPU device loss', async () => {
    const canvas = document.createElement('canvas')
    const dispose = jest.fn()
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose, setErrorHandler: jest.fn() })
    const model = createMockModel()

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(1)

    act(() => {
      simulateDeviceLost()
    })
    await act(async () => {})

    expect(dispose).toHaveBeenCalledTimes(1)
    expect(factory).toHaveBeenCalledTimes(2)
    expect(model.startRenderingBackend).toHaveBeenCalledTimes(2)
  })

  test('stops re-initializing after a bounded number of device losses', async () => {
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose: jest.fn(), setErrorHandler: jest.fn() })
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(1)

    // A device that keeps dying. Nothing reports this path, so uncapped it is a
    // display re-initializing against a dead device for as long as the tab is
    // open — the failure the budget exists to stop.
    for (let i = 0; i < 5; i++) {
      act(() => {
        simulateDeviceLost()
      })
      await act(async () => {})
    }

    // 1 initial + at most MAX_RECOVERIES (2) rebuilds.
    expect(factory).toHaveBeenCalledTimes(3)
    // And it says so rather than sitting silently on a dead device.
    expect(isGpuContextLostError(model.renderError)).toBe(true)
  })

  test('a device loss recovers silently while it is within budget', async () => {
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose: jest.fn(), setErrorHandler: jest.fn() })
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    act(() => {
      simulateDeviceLost()
    })
    await act(async () => {})

    expect(factory).toHaveBeenCalledTimes(2)
    // No banner: gpuDevice already dropped the dead device and the re-init got
    // a fresh one, so there is nothing for the user to act on.
    expect(model.renderError).toBeUndefined()
  })

  test('losses a window apart are not one flap, and each gets its own budget', async () => {
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose: jest.fn(), setErrorHandler: jest.fn() })
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    // Spend the whole budget, twice, an hour apart. A lifetime counter passes
    // the first round and gives up on the second, leaving a long-lived tab
    // unable to auto-recover at all; the window is what tells the two apart.
    for (let round = 0; round < 2; round++) {
      for (let i = 0; i < 2; i++) {
        act(() => {
          simulateDeviceLost()
        })
        await act(async () => {})
      }
      expect(model.renderError).toBeUndefined()
      await wait(RECOVERY_WINDOW_MS * 60)
    }

    // 1 initial + 2 rebuilds per round, and no give-up banner in either.
    expect(factory).toHaveBeenCalledTimes(5)
    expect(model.renderError).toBeUndefined()
  })

  test('re-initializes when canvas element is replaced after regionTooLarge recovery', async () => {
    const canvas1 = document.createElement('canvas')
    const canvas2 = document.createElement('canvas')
    const dispose = jest.fn()
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose, setErrorHandler: jest.fn() })
    const model = createMockModel()

    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas1)
    })
    await act(async () => {})

    expect(factory).toHaveBeenCalledTimes(1)

    // Simulate regionTooLarge: component returns early, canvas unmounts
    act(() => {
      result.current.canvasRef(null)
    })
    await act(async () => {})

    // Simulate recovery: new canvas element mounts
    act(() => {
      result.current.canvasRef(canvas2)
    })
    await act(async () => {})

    expect(factory).toHaveBeenCalledTimes(2)
    expect(dispose).toHaveBeenCalledTimes(1)
    expect(model.startRenderingBackend).toHaveBeenCalledTimes(2)
  })

  // Advancing inside `act` is what flushes the passive effect that schedules
  // the backoff — advancing outside it does not, which is why this file used to
  // claim fake timers could not drive the recovery path at all. They also fake
  // `performance.now()`, so the budget's window is drivable too.
  //
  // `rerender()` stands in for the observer re-render that re-runs the hook when
  // `renderError` changes in the app.
  const wait = (ms: number) =>
    act(async () => {
      jest.advanceTimersByTime(ms)
    })

  test('auto-recovers from context loss a bounded number of times, then stops', async () => {
    // factory always rejects = GPU capacity never frees, the worst case
    const factory = jest.fn().mockRejectedValue(new Error('context lost'))
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')
    const { result, rerender } = renderHook(() =>
      useRenderingBackend(factory, model),
    )
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(1)
    expect(model.renderError).toBeInstanceOf(Error)

    // a real context-loss event arms auto-recovery
    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })

    // Each cycle: rerender (observer would, on the renderError change) →
    // schedule the next backoff → wait it out → the re-init rejects again.
    // backoff is 1s then 2s; after the cap no further attempt is scheduled.
    rerender()
    await wait(1400)
    rerender()
    await wait(2400)

    // 1 initial + at most MAX_RECOVERIES (2) auto-retries.
    expect(factory).toHaveBeenCalledTimes(3)

    // And it STOPS. Waiting one more backoff cannot tell "gave up" from "the
    // next backoff has not elapsed yet" — the pair that used to stand here read
    // 3 with the give-up branch deleted outright. Outrunning every remaining
    // backoff is what makes the cap the only thing this can be measuring.
    for (let i = 0; i < 10; i++) {
      rerender()
      await wait(30_000)
    }
    expect(factory).toHaveBeenCalledTimes(3)
  })

  // Mount with a canvas and lose its context, up to the banner, whose render
  // takes the canvas off the page.
  async function mountAndLose(
    factory: ReturnType<typeof createMockFactory>,
    model: ReturnType<typeof createReactiveModel>,
  ) {
    const canvas = document.createElement('canvas')
    const hook = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      hook.result.current.canvasRef(canvas)
    })
    await act(async () => {})
    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    await wait(CONTEXT_LOST_REPORT_GRACE_MS)
    expect(isGpuContextLostError(model.renderError)).toBe(true)
    return { ...hook, canvas }
  }

  test('a loss reported before an unmount recovers on the next mount', async () => {
    const factory = createMockFactory()
    const model = createReactiveModel()
    const { unmount } = await mountAndLose(factory, model)
    unmount()

    renderHook(() => useRenderingBackend(factory, model))
    await wait(2000)
    expect(model.renderError).toBeUndefined()
  })

  test('mounts too brief for the backoff to fire spend no attempt', async () => {
    const factory = createMockFactory()
    const model = createReactiveModel()
    const { unmount } = await mountAndLose(factory, model)
    unmount()
    for (let i = 0; i < 5; i++) {
      const brief = renderHook(() => useRenderingBackend(factory, model))
      await wait(300)
      brief.unmount()
    }

    renderHook(() => useRenderingBackend(factory, model), {
      wrapper: StrictMode,
    })
    await wait(1000)
    expect(model.renderError).toBeUndefined()
  })

  test('a canvas that initializes after a give-up answers the next loss', async () => {
    const model = createReactiveModel()
    const mount = async () => {
      const factory = jest.fn(createMockFactory())
      const hook = renderHook(() => useRenderingBackend(factory, model))
      act(() => {
        hook.result.current.canvasRef(document.createElement('canvas'))
      })
      await act(async () => {})
      return { factory, hook }
    }
    const { hook } = await mount()
    for (let i = 0; i < 3; i++) {
      await act(async () => {
        simulateDeviceLost()
      })
    }
    expect(isGpuContextLostError(model.renderError)).toBe(true)
    hook.unmount()

    const { factory } = await mount()
    expect(model.renderError).toBeUndefined()
    await act(async () => {
      simulateDeviceLost()
    })
    expect(factory).toHaveBeenCalledTimes(2)
  })

  test('a display that gave up stays given up across mounts', async () => {
    const factory = jest.fn(createMockFactory())
    const model = createReactiveModel()
    const { canvas, rerender, unmount } = await mountAndLose(factory, model)
    for (let i = 0; i < 2; i++) {
      rerender()
      await wait(2000)
      expect(model.renderError).toBeUndefined()
      act(() => {
        canvas.dispatchEvent(
          new Event('webglcontextlost', { cancelable: true }),
        )
      })
      await wait(CONTEXT_LOST_REPORT_GRACE_MS)
    }
    rerender()
    expect(factory).toHaveBeenCalledTimes(3)
    unmount()

    renderHook(() => useRenderingBackend(factory, model))
    await wait(120_000)
    expect(isGpuContextLostError(model.renderError)).toBe(true)
    expect(factory).toHaveBeenCalledTimes(3)
  })

  test('a canvas kept through the error rebuilds once on the next mount', async () => {
    const model = createReactiveModel()
    const { unmount } = await mountAndLose(createMockFactory(), model)
    unmount()

    const factory = jest.fn(createMockFactory())
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(document.createElement('canvas'))
    })
    await act(async () => {})
    expect(model.renderError).toBeUndefined()

    const unrelated = new Error('out of memory')
    model.setRenderError(unrelated)
    await wait(30_000)
    expect(factory).toHaveBeenCalledTimes(1)
    expect(model.renderError).toBe(unrelated)
  })

  test('a lost device held from before a mount waits for Retry', async () => {
    const model = createReactiveModel()
    const error = createGpuDeviceLostError()
    model.setRenderError(error)
    renderHook(() => useRenderingBackend(createMockFactory(), model))

    await wait(30_000)
    expect(model.renderError).toBe(error)
  })

  test('does not auto-recover a non-context render error', async () => {
    const factory = jest.fn().mockRejectedValue(new Error('bad config'))
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')
    const { result, rerender } = renderHook(() =>
      useRenderingBackend(factory, model),
    )
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(1)

    // no webglcontextlost dispatched → recovery must stay disarmed
    rerender()
    await wait(1400)
    rerender()
    await wait(2400)

    expect(factory).toHaveBeenCalledTimes(1)
  })

  test('reports a context loss the browser never restores as renderError', async () => {
    const factory = createMockFactory()
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    expect(model.renderError).toBeUndefined()

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })

    // Nothing user-visible until the grace window for `webglcontextrestored`
    // has passed — and asserted just under it, not just after the dispatch.
    // Any deferral at all satisfies the latter, so the window read 0 with no
    // test noticing.
    await wait(CONTEXT_LOST_REPORT_GRACE_MS - 1)
    expect(model.renderError).toBeUndefined()

    await wait(2)
    expect(isGpuContextLostError(model.renderError)).toBe(true)
  })

  test('stays silent when the browser restores the context in the grace window', async () => {
    const factory = createMockFactory()
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    act(() => {
      canvas.dispatchEvent(new Event('webglcontextrestored'))
    })
    await wait(600)

    expect(model.renderError).toBeUndefined()
  })

  test('does not report a context loss after the canvas unmounts', async () => {
    const factory = createMockFactory()
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    act(() => {
      result.current.canvasRef(null)
    })
    await wait(600)

    expect(model.renderError).toBeUndefined()
  })

  test('a disposed backend cannot report a render error', async () => {
    const setErrorHandler = jest.fn<void, [(error: Error) => void]>()
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose: jest.fn(), setErrorHandler })
    const model = createReactiveModel()
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(document.createElement('canvas'))
    })
    await act(async () => {})
    const report = setErrorHandler.mock.calls[0]![0]

    act(() => {
      result.current.canvasRef(null)
    })
    report(new Error('out of memory, reported after dispose'))

    expect(model.renderError).toBeUndefined()
  })

  test('does not report a context loss across a pagehide teardown', async () => {
    const factory = createMockFactory()
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
      window.dispatchEvent(new Event('pagehide'))
    })
    await wait(600)

    // bfcache thaws the timer after pageshow rebuilt the backend, so a report
    // here would banner a working canvas
    expect(model.renderError).toBeUndefined()
  })

  test('canvasKey changes per re-init so a consumer can remount the element', async () => {
    const factory = createMockFactory()
    const model = createReactiveModel()
    const canvas = document.createElement('canvas')
    const { result } = renderHook(() => useRenderingBackend(factory, model))
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    const initial = result.current.canvasKey

    // a browser-driven restore rebuilds, and must do so on a new element
    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
      canvas.dispatchEvent(new Event('webglcontextrestored'))
    })
    await act(async () => {})
    const afterRestore = result.current.canvasKey
    expect(afterRestore).not.toBe(initial)

    act(() => {
      result.current.retry()
    })
    await act(async () => {})
    expect(result.current.canvasKey).not.toBe(afterRestore)
  })

  test('a new model on the same component gets a fresh canvas element', async () => {
    // A container that renders its children by position hands this hook a new
    // model whenever its list is rebuilt — `LinearSyntenyView.setViews`
    // empties and re-reconciles `levels`, so every synteny band's model is
    // replaced under a canvas that survives. Re-initializing on that element is
    // a `dispose()` racing a `create()` on one WebGPU context, and whichever
    // landed last decided whether the band could draw again.
    const canvas = document.createElement('canvas')
    const factory = createMockFactory()
    const first = createMockModel()
    const second = createMockModel()

    const { result, rerender } = renderHook(
      ({ model }) => useRenderingBackend(factory, model),
      { initialProps: { model: first } },
    )
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})
    const keyBefore = result.current.canvasKey

    rerender({ model: second })
    await act(async () => {})

    expect(result.current.canvasKey).not.toBe(keyBefore)
  })

  test("a new model does not inherit the previous display's given-up recovery", async () => {
    // gaveUp is latched per display. Carried across a model swap it would leave
    // the new one unable to auto-recover from its first context loss, silently —
    // the listener returns early and nothing rebuilds.
    const factory = jest
      .fn()
      .mockResolvedValue({ dispose: jest.fn(), setErrorHandler: jest.fn() })
    const first = createReactiveModel()
    const second = createReactiveModel()
    const canvas = document.createElement('canvas')

    const { result, rerender } = renderHook(
      ({ model }) => useRenderingBackend(factory, model),
      { initialProps: { model: first } },
    )
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    // Spend the whole budget on the first model: 1 initial init + 2 rebuilds,
    // then the give-up banner.
    for (let i = 0; i < 5; i++) {
      act(() => {
        simulateDeviceLost()
      })
      await act(async () => {})
    }
    expect(factory).toHaveBeenCalledTimes(3)
    expect(isGpuContextLostError(first.renderError)).toBe(true)

    // The swap itself re-initializes, on the fresh element the app's keyed
    // canvas gives it.
    rerender({ model: second })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(4)

    // And the new display's first loss is recovered rather than refused.
    act(() => {
      simulateDeviceLost()
    })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(5)
    expect(second.renderError).toBeUndefined()
  })

  test('a recovery backoff armed for the old model does not outlive the swap', async () => {
    // `retry()` and the browser's own restore both cancel the pending timers
    // before they reset the recovery state. A model swap is the third site that
    // resets it and it was skipping the cancel, so a backoff armed for the
    // display that left fired for the one that replaced it — bumping
    // `contextVersion` and rebuilding a device, pipeline set and swap chain for
    // a display with nothing wrong with it.
    const factory = jest.fn().mockRejectedValue(new Error('context lost'))
    const first = createReactiveModel()
    const second = createReactiveModel()
    const canvas = document.createElement('canvas')

    const { result, rerender } = renderHook(
      ({ model }) => useRenderingBackend(factory, model),
      { initialProps: { model: first } },
    )
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    // arms the 1s backoff for `first`, and leaves it pending
    rerender({ model: first })
    await wait(400)

    // 1 initial init + the swap's own re-init, and nothing else is owed
    rerender({ model: second })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(2)

    // outrun every backoff the old display could have had left
    await wait(30_000)
    expect(factory).toHaveBeenCalledTimes(2)
  })

  test('the arriving model still gets the recovery the old one left pending', async () => {
    // The other half of cancelling on swap. Leaving the stale timer to
    // early-return on fire clears the bump but not the one-pending-timer guard
    // it occupies until then, so a display that loses its context inside the
    // departing backoff's window is refused the attempt, and nothing re-renders
    // to offer it again — MAX_RECOVERIES of 2 spent as 1, silently, leaving only
    // the manual Retry.
    const factory = jest.fn().mockRejectedValue(new Error('context lost'))
    const first = createReactiveModel()
    const second = createReactiveModel()
    const canvas = document.createElement('canvas')

    const { result, rerender } = renderHook(
      ({ model }) => useRenderingBackend(factory, model),
      { initialProps: { model: first } },
    )
    act(() => {
      result.current.canvasRef(canvas)
    })
    await act(async () => {})

    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    rerender({ model: first })
    await wait(100)

    // swapped while `first`'s 1s backoff is still pending
    rerender({ model: second })
    await act(async () => {})
    expect(factory).toHaveBeenCalledTimes(2)

    // and `second` loses its own context inside that window
    act(() => {
      canvas.dispatchEvent(new Event('webglcontextlost', { cancelable: true }))
    })
    await wait(CONTEXT_LOST_REPORT_GRACE_MS)
    rerender({ model: second })
    await wait(RECOVERY_WINDOW_MS)
    rerender({ model: second })
    await wait(RECOVERY_WINDOW_MS)

    // 1 initial init + the swap's re-init + both of `second`'s own attempts
    expect(factory).toHaveBeenCalledTimes(4)
  })

  // The off-screen signal. jsdom ships no IntersectionObserver, so the hook is
  // inert everywhere else in this suite and these install a fake to drive it.
  describe('off-screen release', () => {
    interface FakeObserver {
      root: Element | null
      rootMargin: string
      target: Element | undefined
      fire: (
        isIntersecting: boolean,
        portWidth?: number,
        height?: number,
      ) => void
      observed: number
      disconnected: boolean
    }
    let observers: FakeObserver[] = []

    beforeEach(() => {
      observers = []
      Object.defineProperty(globalThis, 'IntersectionObserver', {
        configurable: true,
        writable: true,
        value: class {
          constructor(
            cb: (
              entries: {
                isIntersecting: boolean
                rootBounds: { width: number }
                boundingClientRect: { height: number }
              }[],
            ) => void,
            init?: { root?: Element | null; rootMargin?: string },
          ) {
            const o: FakeObserver = {
              root: init?.root ?? null,
              rootMargin: init?.rootMargin ?? '',
              target: undefined,
              fire: (v, width = 1000, height = 600) => {
                cb([
                  {
                    isIntersecting: v,
                    rootBounds: { width },
                    boundingClientRect: { height },
                  },
                ])
              },
              observed: 0,
              disconnected: false,
            }
            observers.push(o)
            Object.assign(this, {
              observe: (el: Element) => {
                o.target = el
                o.observed++
              },
              disconnect: () => {
                o.disconnected = true
              },
              unobserve: () => {},
            })
          }
        },
      })
    })

    afterEach(() => {
      Reflect.deleteProperty(globalThis, 'IntersectionObserver')
    })

    async function mountWatchedCanvas(canvas: HTMLCanvasElement) {
      const model = createMockModel()
      const { result, unmount } = renderHook(() =>
        useRenderingBackend(createMockFactory(), model),
      )
      act(() => {
        result.current.canvasRef(canvas)
      })
      await act(async () => {})
      return { model, unmount, observer: observers.at(-1)! }
    }

    test('reports the canvas leaving and re-entering, with a band', async () => {
      const canvas = document.createElement('canvas')
      const { model, observer } = await mountWatchedCanvas(canvas)

      expect(observer.target).toBe(canvas)
      expect(observer.rootMargin).toBe(`${OFFSCREEN_RELEASE_BAND} 0px`)

      act(() => {
        observer.fire(false)
      })
      expect(model.setOffScreen).toHaveBeenLastCalledWith(true)

      act(() => {
        observer.fire(true)
      })
      expect(model.setOffScreen).toHaveBeenLastCalledWith(false)
    })

    test('keeps its targets while a screenshot collapses the viewport', async () => {
      const { model, observer } = await mountWatchedCanvas(
        document.createElement('canvas'),
      )
      act(() => {
        observer.fire(false, 1)
      })
      expect(model.setOffScreen).not.toHaveBeenCalledWith(true)
      expect(observer.observed).toBe(2)

      // a host gone `display: none` is really off screen
      act(() => {
        observer.fire(false, 0, 0)
      })
      expect(model.setOffScreen).toHaveBeenLastCalledWith(true)
    })

    test('roots at the scrolling ancestor, where the band is not inert', async () => {
      const port = document.createElement('div')
      port.style.overflowY = 'auto'
      const inner = document.createElement('div')
      const canvas = document.createElement('canvas')
      inner.append(canvas)
      port.append(inner)
      document.body.append(port)

      const { observer } = await mountWatchedCanvas(canvas)

      expect(observer.root).toBe(port)
      port.remove()
    })

    test('stops watching and clears the flag on unmount', async () => {
      const canvas = document.createElement('canvas')
      const { model, unmount, observer } = await mountWatchedCanvas(canvas)
      act(() => {
        observer.fire(false)
      })

      unmount()

      expect(observer.disconnected).toBe(true)
      expect(model.setOffScreen).toHaveBeenLastCalledWith(false)
    })
  })

  test('cleans up device lost listener on unmount', () => {
    const cleanup = jest.fn()
    jest.mocked(onDeviceLost).mockReturnValueOnce(cleanup)

    const factory = createMockFactory()
    const model = createMockModel()
    const { unmount } = renderHook(() => useRenderingBackend(factory, model))
    unmount()

    expect(cleanup).toHaveBeenCalledTimes(1)
  })
})
