import { readFileSync } from 'node:fs'
import { join } from 'node:path'

// "Has JBrowse finished rendering" is answered in three places, and they cannot
// share code. `@jbrowse/capture` hands its in-page functions to
// `page.evaluate`, which stringifies them, so each "can only call what it
// declares inside itself" — its own source says so three times — and it is a
// published CLI whose single runtime dependency is puppeteer, so it cannot
// import an app package without inverting the one lib→product edge
// `workspaceLayering.test.ts` allows, which is why consolidating the three
// implementations was declined.
//
// What they CAN share is the contract: two attribute selectors, published by
// AppReadyMarker and LoadingOverlay and read by both. Those are plain strings
// in three files, and a rename in one of them splits the readers silently —
// each keeps waiting on a selector that is simply never going to match, which
// reads as "still loading" rather than as a broken build.
//
// So this pins the strings, not the logic. The differences BELOW the contract
// are deliberate and are not checked here: capture's pending census is the
// DOM, jb's is the session model. Neither is a bug in the other.
//
// What this CANNOT see, being a grep over source text, is a predicate quietly
// losing a term — and that is the drift that actually shipped. AppReadyMarker
// and whenViewSettled both decide "has this view finished" from the model, and
// only one of them had `pendingLaunch`, so the app read `ready` while a session
// spec was still attaching its tracks. Every check below stayed green through
// it. `packages/app-core/src/ui/App/readinessTerms.test.tsx` holds those two
// together behaviourally; capture needs no such pin because it consumes the
// published attribute rather than recomputing the verdict.

const root = join(__dirname, '..')
const read = (rel: string) => readFileSync(join(root, rel), 'utf8')

const APP_READY = '[data-app-phase="ready"]'
const LOADING_OVERLAY = '[data-testid="loading-overlay"]'

describe('the readiness contract', () => {
  it('is published by AppReadyMarker, which claims it', () => {
    const marker = read('packages/core/src/ui/AppReadyMarker.tsx')
    expect(marker).toContain('data-app-phase')
    // the comment that says this component owns the contract, so a future
    // reader is not left guessing which of the three is canonical
    expect(marker).toContain(APP_READY)
  })

  it('is read by jb.waitReady with the same selectors', () => {
    const jb = read('packages/app-core/src/JbApi/jbApi.ts')
    expect(jb).toContain(APP_READY)
    expect(jb).toContain(LOADING_OVERLAY)
  })

  it('is read by @jbrowse/capture and the browser tests with the same selectors', () => {
    expect(read('products/jbrowse-capture/src/waits.ts')).toContain(
      `APP_READY = '${APP_READY}'`,
    )
    expect(read('packages/browser-test-utils/src/phaseWaits.ts')).toContain(
      `LOADING_OVERLAY = '${LOADING_OVERLAY}'`,
    )
  })

  // The census beside the phase: AppReadyMarker publishes what is open as
  // attributes so capture's session gate reads one element instead of walking
  // window.JBrowseSession. Same doctrine as the phase selector — the strings
  // are the contract, and a rename in one file splits the readers silently,
  // presenting as a gate that never passes rather than as a broken build.
  it('the census attributes are published and read under the same names', () => {
    const marker = read('packages/core/src/ui/AppReadyMarker.tsx')
    const gate = read('products/jbrowse-capture/src/sessionGate.ts')
    for (const [attr, key] of [
      ['data-app-views', 'appViews'],
      ['data-app-view-types', 'appViewTypes'],
      ['data-app-assemblies', 'appAssemblies'],
      ['data-app-tracks', 'appTracks'],
    ]) {
      expect(marker).toContain(attr)
      expect(gate).toContain(`dataset.${key}`)
    }
    expect(gate).toContain(`querySelector<HTMLElement>('[data-app-tracks]')`)
  })

  // Without it a config that 404s reads as a page still loading, and capture
  // waits out its whole timeout before blaming the build.
  it('the load failure is published and read under the same name', () => {
    expect(read('products/jbrowse-web/src/components/Renderer.tsx')).toContain(
      'data-app-error=',
    )
    expect(read('products/jbrowse-capture/src/sessionGate.ts')).toContain(
      "'[data-app-error]'",
    )
  })

  // Each is an absence capture waits out or a message it fails on; renamed on
  // one side, the hold passes over a busy page or an error goes unreported
  it('the settle blockers and on-screen messages are published under the names capture reads', () => {
    const waits = read('products/jbrowse-capture/src/waits.ts')
    const gate = read('products/jbrowse-capture/src/sessionGate.ts')
    for (const [published, attr, reader, selector] of [
      [
        'packages/core/src/ui/LoadingEllipses.tsx',
        'data-busy=',
        waits,
        '[data-busy="true"]',
      ],
      [
        'packages/display-kit/src/DisplayChromeBase.tsx',
        'data-display-animating=',
        waits,
        '[data-display-animating="true"]',
      ],
      [
        'packages/display-kit/src/DisplayChromeBase.tsx',
        'data-display-phase=',
        waits,
        '[data-display-phase="loading"]',
      ],
      [
        'packages/display-kit/src/DisplayChromeBase.tsx',
        'data-display-drawn=',
        gate,
        '[data-display-drawn="false"]',
      ],
      [
        'packages/core/src/ui/SnackbarContents.tsx',
        'data-testid={`snackbar-${level}`}',
        gate,
        '[data-testid="snackbar-error"]',
      ],
      [
        'packages/core/src/ui/RedErrorMessageBox.tsx',
        'data-testid="error-message-box"',
        gate,
        '[data-testid="error-message-box"]',
      ],
    ] as const) {
      expect(read(published)).toContain(attr)
      expect(reader).toContain(selector)
    }
  })

  // capture's fullPage measures the session by these two, the way jb's
  // `overflow` does; renamed on one side, the viewport stops growing and the
  // capture cuts off the views below the window
  it('the layout testids fullPage measures are rendered under those names', () => {
    const overflow = read('products/jbrowse-capture/src/sessionOverflow.ts')
    expect(read('packages/app-core/src/ui/App/ViewContainer.tsx')).toContain(
      'data-testid={`view-container-${',
    )
    expect(read('packages/app-core/src/ui/App/ViewStack.tsx')).toContain(
      'data-testid="view-stack-overscroll"',
    )
    expect(overflow).toContain('[data-testid^="view-container-"]')
    expect(overflow).toContain('[data-testid="view-stack-overscroll"]')
  })
})
