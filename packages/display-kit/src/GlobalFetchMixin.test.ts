import { types } from '@jbrowse/mobx-state-tree'

import GlobalFetchMixin from './GlobalFetchMixin.ts'

import type { IAnyModelType, Instance } from '@jbrowse/mobx-state-tree'

// `isViewModel` (core/util/types) duck-types on width + setWidth, which is all
// `getContainingView` needs to reach this from the display it holds — and the
// foundation's `lgv` is not optional any more: `viewportEmpty` asks the view
// whether any content block is on screen, so the phase, the export gate and
// `painted` all read through it.
function hostView(Display: IAnyModelType, snapshot: Record<string, unknown>) {
  return types
    .model('TestView', { display: Display })
    .volatile(() => ({
      width: 800,
      initialized: true,
      hasVisibleContent: true,
      bodyMounted: true,
      // what the phase reads: the raw flag folded together with every view this
      // one is nested inside (BaseViewModel)
      effectiveBodyMounted: true,
    }))
    .actions(self => ({
      setWidth(n: number) {
        self.width = n
      },
      setHasVisibleContent(v: boolean) {
        self.hasVisibleContent = v
      },
    }))
    .create({ display: snapshot })
}

// A minimal global display that exposes the dataCurrent hook, mirroring how
// LinearHicDisplay reports "the contact matrix has been fetched". The fetch
// trigger is a debounced autorun, so at SVG-export time `isLoading` is still
// false with no data yet — svgReady must gate on dataCurrent, not on
// "not currently fetching", or the export captures an empty render.
function testModel() {
  const Display = types
    .compose(
      'TestGlobalDisplay',
      GlobalFetchMixin(),
      types.model({ type: types.literal('TestGlobalDisplay') }),
    )
    .volatile(() => ({ loaded: false }))
    .views(self => ({
      get dataCurrent() {
        return self.loaded
      },
    }))
    .actions(self => ({
      setLoaded(f: boolean) {
        self.loaded = f
      },
    }))
  // annotated, because `hostView` erases the display type to hold one non-generic
  // view model — the same reason the shared harness annotates `displays[0]`: an
  // inferred `any` would make a getter the model does not have compile
  const model: Instance<typeof Display> = hostView(Display, {
    type: 'TestGlobalDisplay',
  }).display
  return model
}

test('svgReady is false before the initial fetch commits data', () => {
  const model = testModel()
  // No data, no error, not too large: an off-screen export must wait.
  expect(model.dataCurrent).toBe(false)
  expect(model.isLoading).toBe(false)
  expect(model.svgReady).toBe(false)
})

test('svgReady becomes true once data is loaded', () => {
  const model = testModel()
  model.setLoaded(true)
  expect(model.svgReady).toBe(true)
})

test('svgReady is true in the terminal error state with no data', () => {
  const model = testModel()
  model.setError(new Error('boom'))
  expect(model.dataCurrent).toBe(false)
  expect(model.svgReady).toBe(true)
})

test('displayPhase is loading on initial open before the first paint', () => {
  const model = testModel()
  // The fetch trigger is a debounced autorun, so isLoading is still false here,
  // yet nothing has painted (canvasDrawn false). The scrim must show now, not
  // only once runFetch flips isLoading a debounce interval later.
  expect(model.isLoading).toBe(false)
  expect(model.canvasDrawn).toBe(false)
  expect(model.displayPhase).toBe('loading')
})

test('displayPhase leaves loading once the first frame paints', () => {
  const model = testModel()
  model.markCanvasDrawn()
  expect(model.displayPhase).toBe('ready')
})

// The global half of the wiring into the shared `computeActivityPhase`: a
// cancel reads `canceled` whether or not anything has painted, and Retry puts
// the pre-paint wait back.
test('displayPhase is canceled after a user cancel, and Retry clears it', () => {
  const model = testModel()
  model.cancelFetchByUser()
  expect(model.isLoading).toBe(false)
  expect(model.displayPhase).toBe('canceled')

  model.markCanvasDrawn()
  expect(model.displayPhase).toBe('canceled')

  model.setError(new Error('boom'))
  expect(model.displayPhase).toBe('error')
  model.reload()
  expect(model.fetchCanceled).toBe(false)
  expect(model.displayPhase).toBe('ready')
})

test('the viewport lapse clears a user cancel and leaves an error up', () => {
  const model = testModel()
  model.cancelFetchByUser()
  model.setError(new Error('boom'))
  expect(model.fetchHeld).toBe(true)
  model.lapseHeldFetch()
  expect(model.fetchCanceled).toBe(false)
  expect(model.fetchHeld).toBe(false)
  expect(model.error).toBeInstanceOf(Error)
})

test('displayPhase is not loading pre-paint when rendersCanvas is false', () => {
  const Display = types
    .compose(
      'TestNoCanvasDisplay',
      GlobalFetchMixin(),
      types.model({ type: types.literal('TestNoCanvasDisplay') }),
    )
    .views(() => ({
      get rendersCanvas() {
        return false
      },
    }))
  const model: Instance<typeof Display> = hostView(Display, {
    type: 'TestNoCanvasDisplay',
  }).display
  // A display showing a static non-canvas placeholder never paints a canvas, so
  // the pre-paint scrim must not sit permanently over it.
  expect(model.canvasDrawn).toBe(false)
  expect(model.displayPhase).toBe('ready')
})

// `rendersCanvas: false` drops the pre-paint term ALONE, which is not enough for
// a placeholder: the fetch terms still apply, and `fetchCanceled` is deliberately
// durable. That is `fetchInert`'s job — and this family used to hard-code
// it `false`, so LD (the display that needed it) could express only the half it
// could reach and the "Loading canceled / Retry" chip could park permanently over
// "Enable LD triangle". The hook now lives on FetchMixin, which all three display
// foundations compose.
test('fetchInert silences the scrim over a placeholder, cancel included', () => {
  const Suppressed = types
    .compose(
      'TestSuppressedDisplay',
      GlobalFetchMixin(),
      types.model({ type: types.literal('TestSuppressedDisplay') }),
    )
    .views(() => ({
      get rendersCanvas() {
        return false
      },
      get fetchInert() {
        return true
      },
    }))
  const model: Instance<typeof Suppressed> = hostView(Suppressed, {
    type: 'TestSuppressedDisplay',
  }).display

  model.cancelFetchByUser()
  expect(model.fetchCanceled).toBe(true)
  expect(model.displayPhase).toBe('ready')
})

// Same reader-outside-the-display argument as `rendersCanvas`, for the state
// where a display would paint and its fetch failed first. See `paintInert`.
test('painted reports finished once a pre-paint fetch has errored', () => {
  const model = testModel()
  expect(model.painted).toBe(false)

  model.setError(new Error('boom'))
  expect(model.canvasDrawn).toBe(false)
  expect(model.painted).toBe(true)
})

// A viewport holding no content block — every displayed region elided under
// `showAllRegions` on a scaffold-level assembly. `prepare` declines there, so
// nothing is fetched,
// nothing is committed and nothing is painted: without the term this display
// sat under the scrim and never resolved `svgReady`, which is an unbounded
// `when` in `awaitSvgReady` and hangs the whole view's SVG export.
describe('an empty viewport is a resting state, so it is terminal', () => {
  const Display = types
    .compose(
      'TestEmptyViewportDisplay',
      GlobalFetchMixin(),
      types.model({ type: types.literal('TestEmptyViewportDisplay') }),
    )
    .views(() => ({
      get dataCurrent() {
        return false
      },
    }))

  function offContent() {
    const view = hostView(Display, { type: 'TestEmptyViewportDisplay' })
    view.setHasVisibleContent(false)
    const model: Instance<typeof Display> = view.display
    return model
  }

  test('displayPhase is ready, not a permanent scrim', () => {
    const model = offContent()
    expect(model.viewportEmpty).toBe(true)
    expect(model.canvasDrawn).toBe(false)
    expect(model.displayPhase).toBe('ready')
  })

  test('svgReady resolves with no data', () => {
    expect(offContent().svgReady).toBe(true)
  })

  test('painted reports finished', () => {
    expect(offContent().painted).toBe(true)
  })

  test('an error still outranks it', () => {
    const model = offContent()
    model.setError(new Error('boom'))
    expect(model.displayPhase).toBe('error')
  })
})

// The adapter is an axis of the signature beside the view and the settings: a
// track re-pointed in the config editor is a different fetch, and until 2026-09
// this family's key could not see it — the display kept the old file's matrix
// until a block boundary or a setting moved.
test('currentFetchKey moves with the adapter config', () => {
  const Display = types
    .compose(
      'TestAdapterKeyedDisplay',
      GlobalFetchMixin(),
      types.model({ type: types.literal('TestAdapterKeyedDisplay') }),
    )
    .volatile(() => ({
      adapterConfig: { type: 'A' } as Record<string, unknown>,
    }))
    .views(() => ({
      get viewSignature() {
        return 'blocks'
      },
    }))
    .actions(self => ({
      setAdapterConfig(config: Record<string, unknown>) {
        self.adapterConfig = config
      },
    }))
  const model: Instance<typeof Display> = hostView(Display, {
    type: 'TestAdapterKeyedDisplay',
  }).display
  const before = model.currentFetchKey
  expect(before).toBeDefined()

  model.setAdapterConfig({ type: 'B' })
  expect(model.currentFetchKey).not.toEqual(before)
})

// A settings change draws the old payload until the debounced refetch lands.
// The held key's settings are compared and not its view, which LD's follows
// every pan frame.
test('a settings change reads loading and unpainted until its refetch commits', () => {
  const Display = types
    .compose(
      'TestSettingsDisplay',
      GlobalFetchMixin(),
      types.model({ type: types.literal('TestSettingsDisplay') }),
    )
    .volatile(() => ({ norm: 'KR', blocks: 'a' }))
    .views(self => ({
      get viewSignature() {
        return self.blocks
      },
      rpcProps() {
        return { norm: self.norm }
      },
    }))
    .actions(self => ({
      setNorm(norm: string) {
        self.norm = norm
      },
      setBlocks(blocks: string) {
        self.blocks = blocks
      },
    }))
  const model: Instance<typeof Display> = hostView(Display, {
    type: 'TestSettingsDisplay',
  }).display
  const land = () => {
    model.commitFetchResult(() => {}, model.currentFetchKey!)
  }
  land()
  model.markCanvasDrawn()
  expect(model.displayPhase).toBe('ready')
  expect(model.painted).toBe(true)

  model.setBlocks('b')
  expect(model.displayPhase).toBe('ready')
  expect(model.painted).toBe(true)

  model.setNorm('NONE')
  expect(model.isLoading).toBe(false)
  expect(model.displayPhase).toBe('loading')
  expect(model.painted).toBe(false)
  model.setNorm('KR')
  expect(model.displayPhase).toBe('ready')

  model.setNorm('NONE')
  model.cancelFetchByUser()
  expect(model.displayPhase).toBe('canceled')
  expect(model.painted).toBe(true)
  model.reload()
  land()
  expect(model.displayPhase).toBe('ready')
  expect(model.painted).toBe(true)
})
