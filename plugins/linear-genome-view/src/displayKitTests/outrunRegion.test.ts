import { createPerRegionTestEnvironment } from './testEnv.ts'

import type { LinearGenomeViewModel } from '../LinearGenomeView/model.ts'
import type { PerRegionTestDisplay } from './testEnv.ts'
import type { RegionFetchContext } from '@jbrowse/display-kit/regionCommit'

beforeEach(() => {
  jest.useFakeTimers()
})

afterEach(() => {
  jest.useRealTimers()
})

// A display holding its opening view, whose next fetch takes three seconds
async function loaded(
  opts?: Parameters<typeof createPerRegionTestEnvironment>[0],
) {
  const env = createPerRegionTestEnvironment(opts)
  const { display, view } = env.createDisplay() as {
    display: PerRegionTestDisplay
    view: LinearGenomeViewModel
  }
  await jest.advanceTimersByTimeAsync(2000)
  expect(display.fetchLog).toHaveLength(1)
  env.control.fetchDelayMs = 3000
  env.control.payloadTag = 'elsewhere'
  return { display, view, control: env.control }
}

// The view goes elsewhere for a second and comes back before that fetch lands
async function thereAndBack(
  display: PerRegionTestDisplay,
  leave: () => void,
  comeBack: () => void,
) {
  leave()
  await jest.advanceTimersByTimeAsync(1000)
  expect(display.fetchLog).toHaveLength(2)
  comeBack()
  expect(display.dataCurrent).toBe(true)
  await jest.advanceTimersByTimeAsync(2500)
  expect(display.isLoading).toBe(false)
}

async function expectHeld(display: PerRegionTestDisplay) {
  expect(display.viewportWithinLoadedData).toBe(true)
  expect(display.loadedData.get(0)).toBe('data')
  await jest.advanceTimersByTimeAsync(5000)
  expect(display.fetchLog).toHaveLength(2)
}

test('a pan there and back keeps what the view holds', async () => {
  const { display, view } = await loaded()
  const home = view.offsetPx
  await thereAndBack(
    display,
    () => {
      view.scrollTo(home + view.width * 4)
    },
    () => {
      view.scrollTo(home)
    },
  )
  await expectHeld(display)
})

test('a zoom there and back keeps what the view holds', async () => {
  const { display, view } = await loaded()
  const { bpPerPx, offsetPx } = view
  await thereAndBack(
    display,
    () => {
      view.zoomTo(bpPerPx * 8)
      display.setFetchKey('out')
    },
    () => {
      view.zoomTo(bpPerPx)
      view.scrollTo(offsetPx)
      display.setFetchKey('')
    },
  )
  await expectHeld(display)
})

test.each([1, 8])(
  'the overlay goes once the view is back, from %s times the zoom',
  async zoom => {
    const { display, view } = await loaded()
    display.markCanvasDrawn()
    const { bpPerPx, offsetPx } = view
    const away = () => {
      view.zoomTo(bpPerPx * zoom)
      view.scrollTo(view.offsetPx + view.width * 4)
    }
    const back = () => {
      view.zoomTo(bpPerPx)
      view.scrollTo(offsetPx)
    }
    away()
    await jest.advanceTimersByTimeAsync(1000)
    expect(display.displayPhase).toBe('loading')
    back()
    expect(display.isLoading).toBe(true)
    expect(display.displayPhase).toBe('ready')

    // held, and for another zoom's arguments
    display.setFetchKey('moved')
    expect(display.displayPhase).toBe('loading')
    display.setFetchKey('')
    expect(display.displayPhase).toBe('ready')

    away()
    expect(display.displayPhase).toBe('loading')
  },
)

test('the overlay stays while the fetch is for what is on screen', async () => {
  const { display, control } = await loaded()
  display.markCanvasDrawn()
  display.setFetchKey('moved')
  await jest.advanceTimersByTimeAsync(1000)
  expect(display.displayPhase).toBe('loading')
  await jest.advanceTimersByTimeAsync(control.fetchDelayMs)
  expect(display.displayPhase).toBe('ready')
  expect(display.loadedData.get(0)).toBe('elsewhere')
})

test('a failure the view came back from raises no error over what it holds', async () => {
  const { display, view, control } = await loaded()
  const home = view.offsetPx
  control.failNextFetch = true
  await thereAndBack(
    display,
    () => {
      view.scrollTo(home + view.width * 4)
    },
    () => {
      view.scrollTo(home)
    },
  )
  expect(display.error).toBeUndefined()
  await expectHeld(display)
})

test('a refusal the view came back from raises no banner over what it holds', async () => {
  const { display, view, control } = await loaded({ measuresBytes: true })
  const home = view.offsetPx
  control.estimateBytes = 1e12
  await thereAndBack(
    display,
    () => {
      view.scrollTo(home + view.width * 4)
    },
    () => {
      view.scrollTo(home)
    },
  )
  expect(display.regionTooLarge).toBe(false)
  await expectHeld(display)
})

test('a fetch the view has partly passed still lands where nothing is held', async () => {
  const { display, view } = await loaded()
  const home = view.offsetPx
  view.scrollTo(home + view.width * 4)
  await jest.advanceTimersByTimeAsync(1000)
  view.scrollTo(home + view.width * 5)
  await jest.advanceTimersByTimeAsync(2500)
  expect(display.loadedData.get(0)).toBe('elsewhere')
})

// A fetch of `region` issued while the view is elsewhere, landing once it is back
async function fetchedAway(
  region: { start: number; end: number },
  land: (ctx: RegionFetchContext) => void,
) {
  const { display, view } = await loaded()
  const { assemblyName, refName } = display.loadedRegions.get(0)!
  const home = view.offsetPx
  view.scrollTo(home + view.width * 4)
  const fetching = display.fetchRegions(
    [0, 1].map(displayedRegionIndex => ({
      displayedRegionIndex,
      region: { assemblyName, refName, ...region },
    })),
    async ctx => {
      await new Promise(resolve => setTimeout(resolve, 5))
      land(ctx)
    },
  )
  view.scrollTo(home)
  await jest.advanceTimersByTimeAsync(50)
  await fetching
  return display
}

test('an answer that also covers the screen lands', async () => {
  const display = await fetchedAway({ start: 0, end: 100_000 }, ctx => {
    ctx.commitRegion(0, 'wider')
  })
  expect(display.loadedData.get(0)).toBe('wider')
})

test('a region that landed first leaves the failure of the rest dropped', async () => {
  const display = await fetchedAway({ start: 90_000, end: 95_000 }, ctx => {
    ctx.commitRegion(1, 'landed')
    throw new Error('the other region failed')
  })
  expect(display.error).toBeUndefined()
  expect(display.loadedData.get(0)).toBe('data')
})
