import { AppReadyMarker } from '@jbrowse/product-core'
import { render, waitFor } from '@testing-library/react'
import { autorun } from 'mobx'

import configSnapshot from '../../test_data/grape_peach_synteny/config.json' with { type: 'json' }
import {
  grapePeachGetFile,
  utilizeFetchMockForTest,
} from './generateReadBuffer.ts'
import { getPluginManager, setup } from './util.tsx'

setup()

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation()
  jest.spyOn(console, 'error').mockImplementation()
})

jest.mock('../makeWorkerInstance', () => () => {})

utilizeFetchMockForTest(grapePeachGetFile)

// `[data-app-phase="ready"]` is the whole readiness contract, and the synteny
// view is the one that could satisfy it while a ribbon was still fetching: its
// tracks hang off `levels`, not off `view.tracks`, so a walk of the view's own
// track list found nothing that could be loading. The level is published as a
// `trackContainer` for that reason, and its displays publish `displayPhase`.
//
// Against the REAL marker over a REAL session, because each half of the seam is
// green on its own with the other half missing: app-core's unit test proves the
// walk reads `trackContainers`, and the plugin proves a level is one — neither
// notices if the display never grew a phase.
test('the app marker counts a synteny level a walk of view.tracks cannot reach', async () => {
  const { rootModel } = await getPluginManager(configSnapshot)
  rootModel.setDefaultSession()
  const session = rootModel.session!
  const view = (await session.launchView('LinearSyntenyView', {
    views: [
      { loc: 'Pp01:28,845,211..28,845,272', assembly: 'peach' },
      { loc: 'chr1:316,306..316,364', assembly: 'grape' },
    ],
    tracks: [['subset']],
  })) as {
    setWidth: (n: number) => void
    levels: {
      markCanvasDrawn: () => void
      linearSyntenyDisplays: { displayPhase: string }[]
    }[]
    tracks?: unknown[]
    trackContainers: { tracks: unknown[] }[]
    beginAutoDiagonalize: (arg: boolean) => void
    finishAutoDiagonalize: () => void
  }
  view.setWidth(800)

  const marker = render(<AppReadyMarker session={session} />).getByTestId(
    'app-ready-marker',
  )
  const appPhase = async (expected: string) => {
    await waitFor(() => {
      expect(marker.dataset.appPhase).toBe(expected)
    })
  }

  await waitFor(
    () => {
      expect(view.levels[0]?.linearSyntenyDisplays.length).toBe(1)
    },
    { timeout: 30000 },
  )
  const display = view.levels[0]!.linearSyntenyDisplays[0]!

  // the shape of the hole: the view has no track list of its own, so the ribbon
  // is reachable only through the container it publishes
  expect(view.tracks).toBeUndefined()
  expect(view.trackContainers[0]!.tracks).toHaveLength(1)

  // jsdom mounts no canvas, so the level's `painted` never flips on its own —
  // and it belongs in the phase, because a fetch that has landed over a canvas
  // React has not committed is the blank-frame race the marker exists to close.
  // The settle-gate tests stand a level up the same way.
  view.levels[0]!.markCanvasDrawn()

  await waitFor(
    () => {
      expect(display.displayPhase).toBe('ready')
    },
    { timeout: 30000 },
  )
  await appPhase('ready')

  // A reorder this init asked for that has not landed means what is on screen is
  // the pre-reorder hairball. The ribbon says so through its phase, and the
  // marker has to hear it — reached through the level, which is the hop that did
  // not exist before.
  view.beginAutoDiagonalize(true)
  expect(display.displayPhase).toBe('loading')
  await appPhase('loading')

  view.finishAutoDiagonalize()
  await appPhase('ready')
}, 60000)

// The other way a level never paints, and the one that happens in the app rather
// than only in jsdom: `ViewContainer` mounts a view's body only while it is on
// screen, so a view below the fold has no canvas at all. `painted` then cannot
// flip, and the marker parked the whole app at `loading` on a view the user
// could not see — every capture and e2e gate waiting on it burning its timeout.
// The test above fakes the paint with `markCanvasDrawn`; this one asserts the
// case where no paint is ever coming.
test('the app marker does not wait on a view whose body was never mounted', async () => {
  const { rootModel } = await getPluginManager(configSnapshot)
  rootModel.setDefaultSession()
  const session = rootModel.session!
  const view = (await session.launchView('LinearSyntenyView', {
    views: [
      { loc: 'Pp01:28,845,211..28,845,272', assembly: 'peach' },
      { loc: 'chr1:316,306..316,364', assembly: 'grape' },
    ],
    tracks: [['subset']],
  })) as {
    setWidth: (n: number) => void
    setBodyMounted: (flag: boolean) => void
    levels: { linearSyntenyDisplays: { displayPhase: string }[] }[]
  }
  view.setWidth(800)

  const marker = render(<AppReadyMarker session={session} />).getByTestId(
    'app-ready-marker',
  )

  await waitFor(
    () => {
      expect(view.levels[0]?.linearSyntenyDisplays.length).toBe(1)
    },
    { timeout: 30000 },
  )
  const display = view.levels[0]!.linearSyntenyDisplays[0]!

  // no markCanvasDrawn: the container never rendered a body, so nothing will
  // ever call it
  view.setBodyMounted(false)

  await waitFor(
    () => {
      expect(display.displayPhase).toBe('ready')
    },
    { timeout: 30000 },
  )
  await waitFor(() => {
    expect(marker.dataset.appPhase).toBe('ready')
  })

  // and scrolling it into view puts the wait back, rather than leaving it
  // excused for the rest of the session
  view.setBodyMounted(true)
  await waitFor(() => {
    expect(display.displayPhase).toBe('loading')
  })
}, 60000)

// The dotplot half. Its tracks ARE on the view, so the marker already walked to
// them — what it found there was a display with no `displayPhase`, which reads
// as finished. Same conjunction, reached by the ordinary arm.
test('the app marker counts a dotplot display', async () => {
  const { rootModel } = await getPluginManager(configSnapshot)
  rootModel.setDefaultSession()
  const session = rootModel.session!
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'peach' }, { assembly: 'grape' }],
    tracks: ['subset'],
  })) as {
    setWidth: (n: number) => void
    markCanvasDrawn: () => void
    dotplotDisplays: { displayPhase: string }[]
    beginAutoDiagonalize: (arg: boolean) => void
    finishAutoDiagonalize: () => void
  }
  view.setWidth(800)

  const marker = render(<AppReadyMarker session={session} />).getByTestId(
    'app-ready-marker',
  )
  const appPhase = async (expected: string) => {
    await waitFor(() => {
      expect(marker.dataset.appPhase).toBe(expected)
    })
  }

  await waitFor(
    () => {
      expect(view.dotplotDisplays.length).toBe(1)
    },
    { timeout: 30000 },
  )
  const display = view.dotplotDisplays[0]!
  // jsdom mounts no canvas; see the note in the synteny test above
  view.markCanvasDrawn()

  await waitFor(
    () => {
      expect(display.displayPhase).toBe('ready')
    },
    { timeout: 30000 },
  )
  await appPhase('ready')

  view.beginAutoDiagonalize(true)
  expect(display.displayPhase).toBe('loading')
  await appPhase('loading')

  view.finishAutoDiagonalize()
  await appPhase('ready')
}, 60000)

// The trap this design had to avoid: an import form has drawn no canvas, so
// `settled` is false and stays false. A view-level `settled === false` term in
// the marker would park the whole app at `loading` forever on every import-form
// figure, of which the figure corpus has several. Asking the DISPLAYS instead
// means an import form contributes nothing, because it has none.
//
// The marker still reads `loading` on this session, off the `initialized ===
// false` term it has always had for a view with no assembly. That is a separate
// question from this change and is left alone.
test('a comparative import form contributes no loading display', async () => {
  const { rootModel } = await getPluginManager(configSnapshot)
  rootModel.setDefaultSession()
  const session = rootModel.session!
  const dotplot = (await session.launchView('DotplotView', {})) as {
    setWidth: (n: number) => void
    showImportForm: boolean
    settled: boolean
    displayPhase: string
    dotplotDisplays: unknown[]
  }
  const synteny = (await session.launchView('LinearSyntenyView', {})) as {
    setWidth: (n: number) => void
    showImportForm: boolean
    trackContainers: { tracks: unknown[] }[]
  }
  dotplot.setWidth(800)
  synteny.setWidth(800)

  expect(dotplot.showImportForm).toBe(true)
  expect(synteny.showImportForm).toBe(true)
  // the flag a naive view-level term would have read, and it never flips
  expect(dotplot.settled).toBe(false)
  // ...while the question the marker actually asks has no unfinished answer
  expect(dotplot.dotplotDisplays).toHaveLength(0)
  expect(dotplot.displayPhase).toBe('ready')
  expect(synteny.trackContainers).toHaveLength(0)
}, 60000)

// A user cancel is finished work: the marker reads ready over it at once, while
// the ribbon and the band it draws on say `canceled` — and keep saying it
// through a view change, which in this family is the fetch input rather than a
// reason to lapse. Only Retry brings the load back.
test('a canceled synteny ribbon is finished for the marker until Retry', async () => {
  const { rootModel } = await getPluginManager(configSnapshot)
  rootModel.setDefaultSession()
  const session = rootModel.session!
  const view = (await session.launchView('LinearSyntenyView', {
    views: [
      { loc: 'Pp01:28,845,211..28,845,272', assembly: 'peach' },
      { loc: 'chr1:316,306..316,364', assembly: 'grape' },
    ],
    tracks: [['subset']],
  })) as {
    setWidth: (n: number) => void
    views: { offsetPx: number; scrollTo: (px: number) => void }[]
    levels: {
      markCanvasDrawn: () => void
      displayPhase: string
      linearSyntenyDisplays: {
        displayPhase: string
        fetchCanceled: boolean
        currentFetchKey: unknown
        cancelFetchByUser: () => void
        reload: () => void
      }[]
    }[]
  }
  view.setWidth(800)

  const marker = render(<AppReadyMarker session={session} />).getByTestId(
    'app-ready-marker',
  )
  await waitFor(
    () => {
      expect(view.levels[0]?.linearSyntenyDisplays.length).toBe(1)
    },
    { timeout: 30000 },
  )
  const level = view.levels[0]!
  const display = level.linearSyntenyDisplays[0]!
  level.markCanvasDrawn()
  await waitFor(
    () => {
      expect(display.displayPhase).toBe('ready')
      expect(marker.dataset.appPhase).toBe('ready')
    },
    { timeout: 30000 },
  )

  const seen: string[] = []
  const dispose = autorun(() => {
    const phase = display.displayPhase
    if (seen.at(-1) !== phase) {
      seen.push(phase)
    }
  })

  display.cancelFetchByUser()
  expect(display.displayPhase).toBe('canceled')
  expect(level.displayPhase).toBe('canceled')
  expect(marker.dataset.appPhase).toBe('ready')

  const key = display.currentFetchKey
  view.views[0]!.scrollTo(view.views[0]!.offsetPx + 4000)
  // the fetch window follows the row's settled position
  await waitFor(() => {
    expect(display.currentFetchKey).not.toEqual(key)
  })
  await new Promise(resolve => setTimeout(resolve, 1500))
  expect(display.fetchCanceled).toBe(true)
  expect(display.displayPhase).toBe('canceled')
  expect(marker.dataset.appPhase).toBe('ready')

  display.reload()
  await waitFor(
    () => {
      expect(display.displayPhase).toBe('ready')
    },
    { timeout: 30000 },
  )
  expect(seen).toEqual(['ready', 'canceled', 'loading', 'ready'])
  await waitFor(() => {
    expect(marker.dataset.appPhase).toBe('ready')
  })
  dispose()
}, 60000)
