import { render } from '@testing-library/react'

import AppReadyMarker from './AppReadyMarker.tsx'

import type { AbstractSessionModel } from '../util/types/index.ts'

// The marker reads the census CONTRACT — each view's declared
// `ownViews`/`ownTracks` — so what these tests pin is the reduction: the phase
// over the flags and display phases, and the census attributes. The walk over
// the contract has its own tests against real composed models
// (core/util/openViews.test.ts), and
// jbrowse-web's AppReadyMarkerComparative.test.tsx renders the two together.
interface FakeView {
  type?: string
  showLoading?: boolean
  initialized?: boolean
  pendingLaunch?: unknown
  showImportForm?: boolean
  error?: unknown
  assemblyNames?: string[]
  tracks?: {
    trackId?: string
    displays?: { displayPhase?: string; gateRemeasurePending?: boolean }[]
  }[]
  views?: FakeView[]
}

function view(v: FakeView): Record<string, unknown> {
  return {
    ...v,
    ownTracks: (v.tracks ?? []).map(t => ({
      configuration: { trackId: t.trackId },
      displays: t.displays ?? [],
    })),
    ownViews: (v.views ?? []).map(view),
  }
}

const session = (views: FakeView[]) =>
  ({ views: views.map(view) }) as unknown as AbstractSessionModel

const markerOf = (views: FakeView[]) =>
  render(<AppReadyMarker session={session(views)} />).getByTestId(
    'app-ready-marker',
  )
const phaseOf = (views: FakeView[]) => markerOf(views).dataset.appPhase

// The one selector anything driving JBrowse from outside waits for. It has to
// be POSITIVE — rendered when the app is done — because every other readiness
// signal is an absence, and an absence is equally true of an app that has not
// started.
test('an empty session is ready', () => {
  expect(phaseOf([])).toBe('ready')
})

test('a view resolving its assembly is loading', () => {
  expect(phaseOf([{ showLoading: true }])).toBe('loading')
})

test.each([
  [false, 'ready'],
  [true, 'loading'],
])(
  'a too-large banner with a re-measure pending: %s is %s',
  (gateRemeasurePending, phase) => {
    expect(
      phaseOf([
        {
          tracks: [
            { displays: [{ displayPhase: 'tooLarge', gateRemeasurePending }] },
          ],
        },
      ]),
    ).toBe(phase)
  },
)

test('an uninitialized view is loading', () => {
  expect(phaseOf([{ initialized: false }])).toBe('loading')
})

// its tab has never been opened, so nothing has measured it
test('a hidden view and its tracks do not hold the app at loading', () => {
  const views = [
    view({ initialized: true }),
    view({
      initialized: false,
      tracks: [{ displays: [{ displayPhase: 'loading' }] }],
    }),
  ].map((v, i) => ({ ...v, id: `v${i}` }))
  const phase = (isViewHidden: (id: string) => boolean) =>
    render(
      <AppReadyMarker
        session={{ views, isViewHidden } as unknown as AbstractSessionModel}
      />,
    ).container.querySelector<HTMLElement>('[data-app-phase]')!.dataset.appPhase

  expect(phase(id => id === 'v1')).toBe('ready')
  expect(phase(() => false)).toBe('loading')
})

// A view whose assembly was never found stays uninitialized forever and paints
// the error; finished, like a display's terminal phase, or the app never reads
// ready again while it is open.
test('a view that failed to initialize is ready, not loading', () => {
  expect(
    phaseOf([{ initialized: false, error: 'Assembly volvix not found' }]),
  ).toBe('ready')
})

test('a view that errored while loading is ready, not loading', () => {
  expect(
    phaseOf([{ showLoading: true, error: 'Assembly volvix not found' }]),
  ).toBe('ready')
})

// The state a spec-loaded view sits in for as long as attaching its tracks
// takes: positioned (initialized, displayedRegions landed, so showLoading has
// gone false on purpose — the reader should see the view, not a spinner) while
// the same apply pass still has the spec's tracks to launch. The marker read
// `ready` there, so `jb.loadSessionSpec` answered settled over a session
// missing everything it had been asked for, and every capture waiting on the
// selector shot the empty view. Which of the two it looked like depended on
// whether the launches finished inside the one-second ready hold.
test('a view still applying its launch blob is loading', () => {
  expect(
    phaseOf([
      { initialized: true, showLoading: false, pendingLaunch: { tracks: [] } },
    ]),
  ).toBe('loading')
})

test('a view whose launch blob has been consumed is ready', () => {
  expect(phaseOf([{ initialized: true, showLoading: false }])).toBe('ready')
})

// A launch that failed sets the view's error, and an error is terminal
// everywhere else in here.
test('a view whose launch failed is ready, not loading', () => {
  expect(
    phaseOf([{ pendingLaunch: { tracks: [] }, error: 'launch failed' }]),
  ).toBe('ready')
})

// A comparative view clicked into existence lands on its import form with no
// rows, and its `initialized` means "every row exists and is ready" — so it is
// uninitialized for as long as the form is up, which is until a person fills
// it in. The app read `loading` behind every import-form figure.
test('a view on its import form is ready, not loading', () => {
  expect(phaseOf([{ initialized: false, showImportForm: true }])).toBe('ready')
})

// The form is down again the moment a launch starts, so the window
// `pendingLaunch` closes stays closed.
test('a view launching out of its import form is loading', () => {
  expect(
    phaseOf([
      {
        initialized: false,
        showImportForm: false,
        pendingLaunch: { tracks: [] },
      },
    ]),
  ).toBe('loading')
})

test('a display mid-fetch is loading', () => {
  expect(
    phaseOf([{ tracks: [{ displays: [{ displayPhase: 'loading' }] }] }]),
  ).toBe('loading')
})

test('every display finished is ready', () => {
  expect(
    phaseOf([
      {
        tracks: [
          { displays: [{ displayPhase: 'ready' }] },
          { displays: [{ displayPhase: 'ready' }] },
        ],
      },
    ]),
  ).toBe('ready')
})

// A terminal phase is finished, not pending — a display showing "too large to
// render" is never going to draw, and waiting for it would hang.
test.each(['tooLarge', 'error', 'renderError', 'canceled'])(
  'a display in the terminal phase %s is ready',
  displayPhase => {
    expect(phaseOf([{ tracks: [{ displays: [{ displayPhase }] }] }])).toBe(
      'ready',
    )
  },
)

// One loading display among finished ones still holds the whole app loading:
// the marker is the conjunction, which is what makes it one selector instead of
// a census.
test('one loading display among many holds the app loading', () => {
  expect(
    phaseOf([
      {
        tracks: [
          { displays: [{ displayPhase: 'ready' }] },
          { displays: [{ displayPhase: 'loading' }] },
        ],
      },
    ]),
  ).toBe('loading')
})

// A container view's rows arrive through its `ownViews`, so a loading display
// on a nested view holds the app — the marker never walks the nesting itself.
test('a display on a nested view is reached', () => {
  expect(
    phaseOf([
      { views: [{ tracks: [{ displays: [{ displayPhase: 'loading' }] }] }] },
    ]),
  ).toBe('loading')
})

// The census: what is open, published beside whether it is done, so an outside
// reader asks one element "is the track I requested actually open" instead of
// walking the session model with its own copy of the view nesting.
test('the marker publishes the open-track and assembly census', () => {
  const marker = markerOf([
    {
      assemblyNames: ['hg38'],
      tracks: [{ trackId: 'genes' }],
      views: [{ assemblyNames: ['hg38'], tracks: [{ trackId: 'reads' }] }],
    },
  ])
  expect(marker.dataset.appViews).toBe('1')
  expect(JSON.parse(marker.dataset.appAssemblies!)).toEqual(['hg38'])
  expect(JSON.parse(marker.dataset.appTracks!)).toEqual(['genes', 'reads'])
})

// Nested views count, as they do for assemblies and tracks: a synteny view's
// rows are LinearGenomeViews a reader can wait for.
test('the marker publishes each open view type once', () => {
  const marker = markerOf([
    { type: 'LinearSyntenyView', views: [{ type: 'LinearGenomeView' }] },
    { type: 'LinearGenomeView' },
    { type: 'ProteinView' },
  ])
  expect(JSON.parse(marker.dataset.appViewTypes!)).toEqual([
    'LinearSyntenyView',
    'LinearGenomeView',
    'ProteinView',
  ])
})

test('an empty session publishes an empty census, not missing attributes', () => {
  const marker = markerOf([])
  expect(marker.dataset.appViews).toBe('0')
  expect(JSON.parse(marker.dataset.appViewTypes!)).toEqual([])
  expect(JSON.parse(marker.dataset.appAssemblies!)).toEqual([])
  expect(JSON.parse(marker.dataset.appTracks!)).toEqual([])
})
