// Films the tours in video-specs.ts against the local jbrowse-web build.
//
//   node scripts/generate-video.ts                    every spec, headless
//   node scripts/generate-video.ts --filter layout    the ones whose name matches
//   node scripts/generate-video.ts --headed           on the real GPU
//   node scripts/generate-video.ts --list             what there is to film
//
// `node`, NOT `npx tsx` — the same reason generate-screenshots.ts says so: tsx's
// keepNames breaks the functions this hands to page.evaluate.
//
// WHAT IT PRODUCES, per spec, under website/static/media:
//   <name>.mp4   h264, what the docs <Video> plays
//   <name>.jpg   the poster frame, so the embed is a picture before it is a play
//                button
//   <name>.vtt   the `say` lines, timed onto the clip (video-captions.ts), so
//                the route a tour takes is text as well as motion
//
// No webm, and it was measured rather than assumed: VP9 is usually the smaller
// codec for screen content, and at matched quality on these tours it came out
// LARGER than h264 both times (392 KB against 272 KB, 278 against 250). h264 in
// mp4 plays in every browser that plays anything, so a second encode was a
// bigger file, a longer run and another blob in the store for nothing.
//
// The bytes are gitignored and live in the media store (scripts/media-store.ts),
// the same arrangement the figures use and for the same reason: a screencast is
// an undeltifiable blob that git would keep forever.
//
// WHAT THE RUN SAYS AT THE END is video-report.ts: the frame each tour was
// filmed in against the height the app actually reached, the displays that had
// not painted by the last frame, and the steps the camera sat through while
// nothing moved. Nothing diffs a clip, so a run is the only place any of that is
// visible. A frame that cuts the app off, a frame with more page background than
// the caption strip needs, and a payoff with views stacked in one column fail
// the tour (video-frame-rules.ts).
//
// TWO THINGS THIS DOES THAT A SCREENSHOT RUN DOES NOT, both because a film is
// watched rather than glanced at:
//
//   IT DRAWS A CURSOR (scripts/video-overlay.ts). Headless Chrome renders no OS
//   pointer into a screencast, so without one the menus open themselves.
//
//   IT TAKES THE CAMERA OFF FOR THE LONG WAITS (`cut` on a step). A subgraph cut
//   is seconds of spinner, and a film of a spinner is not a film of anything.
//   The clip is stitched back together at encode time, so the pacing is a
//   property of the spec rather than of the machine it was filmed on.
//
// KEEP THE TOURS ON LIGHT TRACKS. A per-read pileup under headless swiftshader
// blocks the main thread for seconds per animated frame, which starves the
// click's own round trip until it throws "Target closed" — measured, and the
// reason the first prototype could not finish a capture. It is a software
// rasterization artifact rather than a rendering bug (the same tour is smooth on
// a real GPU), so heavy content can still be filmed with --headed.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'

import { PENDING_DISPLAYS, delay } from '@jbrowse/browser-test-utils'

import { actionTargetPoint, dragPoints, runAction } from './actions.ts'
import { withHarness } from './dev-harness.ts'
import { matchesFilterTokens, parseFilterTokens } from './filter-tokens.ts'
import {
  recordGraphFigureVersion,
  sessionDrawsGraphPlugin,
  tourKey,
  watchGraphPluginRelease,
} from './graph-figure-versions.ts'
import { startJpegScreencast } from './jpeg-screencast.ts'
import { debugDump } from './screenshot-asserts.ts'
import {
  describeNetwork,
  isContextLoss,
  isFatalConsole,
  trackNetwork,
  trustCapturePlugins,
} from './screenshot-page.ts'
import { pinRenderer, waitForReady } from './screenshot-ready.ts'
import { captionTrack, writeVtt } from './video-captions.ts'
import {
  frameProblems,
  stackedViews,
  viewSamples,
  dialogScrolls,
} from './video-frame-rules.ts'
import {
  injectOverlay,
  clickPulse,
  dragCursor,
  keyPress,
  moveCursor,
  parkCursor,
  clearCaptionForTail,
  setCaption,
} from './video-overlay.ts'
import {
  printVideoSummary,
  recordFilmed,
  unpaintedDisplays,
} from './video-report.ts'
import {
  VIDEO_OUTPUT_WIDTH,
  validateVideoSpecs,
  videoFrame,
} from './video-spec-rules.ts'
import { externalClips, pastedTrackConfigs, videoSpecs } from './video-specs.ts'

import type { Cue } from './video-captions.ts'
import type { ViewBox } from './video-frame-rules.ts'
import type { VideoSpec, VideoStep } from './video-specs.ts'
import type { Page } from 'puppeteer'

const { values } = (() => {
  try {
    return parseArgs({
      args: process.argv.slice(2),
      options: {
        help: { type: 'boolean', short: 'h', default: false },
        filter: { type: 'string', multiple: true },
        headed: { type: 'boolean', default: false },
        list: { type: 'boolean', default: false },
        // keep the per-segment mkv captures next to the output, for working out
        // why a stitched clip looks wrong
        'keep-segments': { type: 'boolean', default: false },
        // the capture server's port, for a machine already running one
        port: { type: 'string' },
        // film against the jbrowse-web build already on disk, for a batch
        // re-filmed in several runs off one commit
        'no-build': { type: 'boolean', default: false },
      },
    })
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e))
    process.exit(1)
  }
})()

function log(msg: string) {
  process.stderr.write(
    `[video ${new Date().toISOString().slice(11, 23)}] ${msg}\n`,
  )
}

function buildJbrowseWeb() {
  log('Building jbrowse-web')
  try {
    execFileSync('pnpm', ['--filter', '@jbrowse/web', 'build'], {
      stdio: 'inherit',
    })
  } catch {
    log('ERROR: pnpm build failed — could not build jbrowse-web')
    process.exit(1)
  }
}

process.on('unhandledRejection', (reason: unknown) => {
  log(`UNHANDLED REJECTION: ${reason instanceof Error ? reason.stack : reason}`)
})

const outDir = path.resolve(import.meta.dirname, '..', 'static', 'media')

// Away from the screenshots' 3334 and a dev server on 3000, so a film can be
// taken while either is running. Overridable because this repo is worked in by
// several agents at once and a taken port is a run that dies before it loads
// anything.
const PORT = Number(values.port ?? process.env.VIDEO_PORT ?? 3335)
const FPS = 30
// ONE, and it is not a choice. A screencast hands frames back at the viewport's
// CSS size (puppeteer's `page.screencast`, the first camera, even forced
// deviceScaleFactor to 0 to get there), so asking for 2 buys nothing. The
// frame is the delivery resolution, so a tour is framed for legibility by
// choosing a viewport, not by supersampling one.
const DEVICE_SCALE = 1
// A ceiling rather than a target: the encode never upscales, so this only bites
// on a spec filmed wider than a docs column can use — which validateVideoSpecs
// refuses, so that the finished clip's size is always the viewport the spec
// asked for and remark-video can reserve the embed's box from it.
const OUTPUT_WIDTH = VIDEO_OUTPUT_WIDTH
// What a step holds for once it has finished, unless it says otherwise. Long
// enough to see a menu open, short enough that a six-step tour is not a minute.
const HOLD_MS = 900
// Filmed after the click that starts a `cut` step's work, before the camera goes
// off. Without it the click and its result are the same frame, and a reader sees
// a menu item teleport into a graph.
const PRE_CUT_MS = 1200
const TAIL_MS = 2500
// How long a caption stays up before the next one may replace it: a beat to
// notice it, then a word at a time. A line comes down only once it has been on
// camera this long, so a phase whose clicks run quickly cannot wipe its own
// explanation before it has been read.
const READING_BASE_MS = 1000
const READING_MS_PER_WORD = 320
// A typed value is filmed at a typist's pace, so a gene name reads as a name
// being entered. Past PASTE_OVER_CHARS it is a URL or a config, which a reader
// pastes, and the film pastes it too.
const TYPING_MS_PER_CHAR = 110
const PASTE_OVER_CHARS = 32

// Past this, a step the camera stayed on is a stretch of spinner in the finished
// clip. Reported rather than cut automatically: which waits are worth watching
// is the spec's call, and a slow render the tour is ABOUT would be the one thing
// an automatic cut removed.
const SLOW_STEP_MS = 6000

function readingMs(line: string) {
  const words = line.split(/\s+/).filter(Boolean).length
  return words ? READING_BASE_MS + READING_MS_PER_WORD * words : 0
}

const pasted = (step: VideoStep) =>
  step.type === 'type' && step.value.length > PASTE_OVER_CHARS

// A `type` step as it is filmed. Off camera — a `cut` step, or the boot of a
// tour that follows a tab — the keystrokes are wall clock nobody watches, so
// only the on-camera ones are paced.
function filmedAction(step: VideoStep) {
  if (step.type !== 'type' || step.cut || step.typeDelayMs !== undefined) {
    return step
  }
  return pasted(step)
    ? { ...step, paste: true }
    : { ...step, typeDelayMs: TYPING_MS_PER_CHAR }
}

const holdMs = (step: VideoStep) =>
  step.hold ?? (UNHELD.has(step.type) ? 0 : HOLD_MS)

// What a viewer should never have to puzzle over, each of which a tour reaches
// by zooming past a display's density gate, launching a track the session
// lacks, or loading a file that fails. The run still reports success in every
// case, because the app is doing what it should with what it was given.
// selector, what to call it, and whether its own text names it rather than the
// alert or container around it
type OnCameraCheck = [string, string, boolean?]

const CONFUSING_ON_CAMERA: OnCameraCheck[] = [
  ['[data-display-phase="tooLarge"]', 'a "Too many features" banner'],
  ['[data-testid="snackbar-error"]', 'an error toast'],
  ['[data-testid="snackbar-warning"]', 'a warning toast'],
  ['[data-testid="reload_button"]', 'a track error'],
]

// Fine mid-tour and wrong over the payoff, which is held over the result. A
// radio row leaves its cascade standing, and a click that lands on a feature
// opens its details, and the run passes both. Every menu and open select is a
// MUI Menu, whose root exists only while it is open. Both are portalled to the
// body, so their own text is what names them.
const leftOpenAtPayoff = (spec: VideoSpec): OnCameraCheck[] => [
  ['.MuiMenu-root', 'a menu left open', true],
  ...(spec.endsInDrawer
    ? []
    : [
        [
          '[data-testid="drawer-widget"]',
          'a drawer, on a tour that does not set endsInDrawer',
          true,
        ] satisfies OnCameraCheck,
      ]),
]

// Named with the words on screen, since "a track error" alone sends the author
// looking for which track. Shown means what waitHiddenByNodePolling in
// actions.ts means by not hidden: styled visible, and not clipped away by an
// `overflow: hidden` ancestor, which a view does to every block past its edge.
async function confusingOnCamera(
  page: Page,
  checks: OnCameraCheck[] = CONFUSING_ON_CAMERA,
) {
  return page.evaluate((checks: OnCameraCheck[]) => {
    const shown = (node: Element) => {
      // ReplacedDisplay publishes `tooLarge` on a `display: contents` wrapper,
      // which has no box, and portals the banner over the track, so the
      // track's box is what is on camera
      let el: Element | null = node
      while (el && getComputedStyle(el).display === 'contents') {
        el = el.parentElement
      }
      if (!el) {
        return false
      }
      const style = getComputedStyle(el)
      const rect = el.getBoundingClientRect()
      if (
        style.display === 'none' ||
        style.visibility === 'hidden' ||
        Number(style.opacity) === 0 ||
        rect.width === 0 ||
        rect.height === 0 ||
        rect.bottom <= 0 ||
        rect.right <= 0 ||
        rect.top >= window.innerHeight ||
        rect.left >= window.innerWidth
      ) {
        return false
      }
      for (let up = el.parentElement; up; up = up.parentElement) {
        const upStyle = getComputedStyle(up)
        if (Number(upStyle.opacity) === 0) {
          return false
        }
        if (
          [upStyle.overflowX, upStyle.overflowY].some(
            v => v === 'hidden' || v === 'clip',
          )
        ) {
          const box = up.getBoundingClientRect()
          if (
            rect.right <= box.left ||
            rect.left >= box.right ||
            rect.bottom <= box.top ||
            rect.top >= box.bottom
          ) {
            return false
          }
        }
      }
      return true
    }
    return checks.flatMap(([selector, what, ownText]) => {
      const seen = [...document.querySelectorAll(selector)].find(shown)
      if (!seen) {
        return []
      }
      const box = ownText
        ? seen
        : (seen.closest('[role="alert"], [role="status"]') ??
          seen.parentElement)
      // innerText, since a data grid in a drawer carries a <style> of its own
      const words =
        (box instanceof HTMLElement ? box.innerText : box?.textContent)
          ?.replaceAll(/\s+/g, ' ')
          .trim() || seen.outerHTML
      return [`${what} (${words.slice(0, 160)})`]
    })
  }, checks)
}

// The session's views as boxes, for the one-view-at-a-time check. Every
// rendered container counts, on screen or scrolled past the edge, since a stack
// scrolled to its lower view is still a stack.
// What marks a view still loading: a display not yet painted or loading, or a
// LoadingEllipses (the view's own loading screen included), as
// @jbrowse/capture's settle wait reads them.
const VIEW_LOADING = `${PENDING_DISPLAYS}, [data-display-phase="loading"], [data-busy="true"]`

function viewBoxes(page: Page) {
  return page.evaluate(
    pending =>
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '[data-testid^="view-container-"]',
        ),
        el => {
          const { left, right, top, bottom } = el.getBoundingClientRect()
          return {
            id: el.dataset.testid!.slice('view-container-'.length),
            left,
            right,
            top,
            bottom,
            loading: el.querySelector(pending) !== null,
          } satisfies ViewBox
        },
      ),
    VIEW_LOADING,
  )
}

// A step, in whatever it gave the report to point at. `say` first because it is
// the line the reader saw while the step was on screen.
function describeStep(step: VideoStep) {
  if (step.say) {
    return step.say
  }
  if (step.type === 'delay') {
    return `delay ${step.ms}ms`
  }
  return (
    ('selector' in step && step.selector) ||
    ('text' in step && step.text) ||
    step.type
  )
}

// The actions with somewhere on screen to be, which are the ones the drawn
// cursor travels to. A wait or a keypress has no target and must not move it:
// the pointer belongs where the last click left it.
const POINTED = new Set([
  'click',
  'rightclick',
  'hover',
  'type',
  'scroll',
  'zoom',
])
// ...and the ones that are already a wait, so a hold after them would be dead
// footage rather than a beat.
const UNHELD = new Set(['delay', 'waitForText', 'waitForSelector'])

// ---------------------------------------------------------------------------
// the camera
// ---------------------------------------------------------------------------

// A clip is filmed as one mkv per on-camera stretch, stitched at encode time.
// The screencast (jpeg-screencast.ts) writes through ffmpeg's stdin, so the file is only complete
// once stop() has closed that pipe — which is why every stop is awaited and
// bounded rather than left to the process exiting.
// The page is read per segment rather than captured once: a tour that follows a
// launcher into a new tab films two pages, and a screencast is bound to the
// one it was started on.
function camera(currentPage: () => Page, stem: string) {
  const segments: string[] = []
  let recorder: Awaited<ReturnType<typeof startJpegScreencast>> | undefined
  // ms the camera has been on, across every segment so far. The clip's own
  // clock: a cut costs the run wall time and the clip nothing, so this is what
  // a caption cue has to be timed against (video-captions.ts).
  let filmedMs = 0
  let openedAt = 0
  return {
    get recording() {
      return recorder !== undefined
    },
    get filmed() {
      return filmedMs + (recorder ? Date.now() - openedAt : 0)
    },
    segments,
    async start() {
      const file = `${stem}.seg${segments.length}.mkv`
      segments.push(file)
      recorder = await startJpegScreencast(currentPage(), file, FPS)
      openedAt = Date.now()
    },
    async stop() {
      const active = recorder
      recorder = undefined
      if (!active) {
        return
      }
      filmedMs += Date.now() - openedAt
      const outcome = await Promise.race([
        active
          .stop()
          .then(() => 'ok')
          .catch(
            (err: unknown) =>
              `stop rejected: ${err instanceof Error ? err.message : err}`,
          ),
        delay(15000).then(() => 'TIMEOUT after 15s'),
      ])
      if (outcome !== 'ok') {
        log(`  recorder.stop() -> ${outcome}`)
      }
    },
  }
}

// ---------------------------------------------------------------------------
// the motion
// ---------------------------------------------------------------------------

async function filmStep(
  page: Page,
  step: VideoStep,
  show: (line: string) => Promise<void>,
) {
  if (step.say !== undefined) {
    await show(step.say)
  }
  if (step.type === 'drag') {
    // filmed rather than delegated: runAction's stepped move finishes instantly,
    // so a drawn cursor gliding after it would trail the rubberband it is
    // supposed to be drawing. Both ends come from the same resolver the drag
    // itself uses, so an anchored rubberband is drawn where it is dragged.
    const { from, to } = await dragPoints(page, step)
    await dragCursor(page, from, to, {
      ms: step.dragMs,
      glideMs: step.glideMs,
    })
  } else {
    if (POINTED.has(step.type)) {
      const point = await actionTargetPoint(page, step)
      if (point) {
        await moveCursor(page, point.x, point.y, step.glideMs)
        if (step.type === 'click' || step.type === 'rightclick') {
          await clickPulse(page, point.x, point.y)
        }
      }
    }
    if (step.type === 'press') {
      await keyPress(page, step.key)
    }
    const action = filmedAction(step)
    if (action.type === 'type' && action.paste) {
      await keyPress(page, 'Ctrl V')
    }
    await runAction(page, action)
  }
  await delay(holdMs(step))
}

// The tab a step opened, once it exists. Armed BEFORE the click that opens it,
// since the target can arrive before the click's own promise settles.
function pendingTab(page: Page) {
  return new Promise<Page>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('opensTab: no new tab appeared within 30s'))
    }, 30000)
    page.once('popup', target => {
      clearTimeout(timer)
      if (target) {
        resolve(target)
      } else {
        reject(new Error('opensTab: the new tab arrived as null'))
      }
    })
  })
}

async function film(page: Page, spec: VideoSpec, stem: string) {
  const { width, height } = videoFrame(spec)
  // The page being filmed, which an `opensTab` step replaces.
  let stage = page
  const cam = camera(() => stage, stem)
  // What the app actually fills, at the start and at the end. A tour grows the
  // app (a launch adds a whole view), so one viewport has to serve both states
  // and neither number is guessable from the spec: too short clips the graph the
  // tour was filmed for, too tall is a frame of page background. Both fail the
  // tour once it is filmed (video-frame-rules.ts).
  //
  // Off the view containers, never `documentElement.scrollHeight`: the app fills
  // the window and absorbs its own overflow in inner scroll containers, so the
  // document never reports being taller than the viewport even when the graph is
  // visibly cut in half. Same measurement, and the same reason, as the
  // screenshot run's below-the-fold report.
  //
  const contentHeight = () =>
    stage.evaluate(() =>
      Math.round(
        Math.max(
          0,
          ...Array.from(
            document.querySelectorAll('[data-testid^="view-container-"]'),
            el => el.getBoundingClientRect().bottom + window.scrollY,
          ),
        ),
      ),
    )
  // How far an open drawer's content runs, which is a DIFFERENT number and is
  // reported as one. Unlike a view, a drawer is meant to scroll, so a panel
  // taller than the frame is the panel working. What it must not do is read as
  // slack: a tour whose whole subject is a drawer (a bookmark table, a
  // feature-details sequence panel) has views a third the height of its frame,
  // and measuring only those advised cutting the frame down onto the panel.
  //
  // Not the paper's box or its scrollHeight: the paper is pinned top 0 /
  // bottom 0 in a full-height column (Drawer.tsx), so both read the window
  // whatever it holds. What it holds ends at its lowest leaf, cut at the edge
  // of any scroll box inside it (a track list scrolls in its own), or at the
  // widget's own root where that stops short of the paper's edge, which keeps
  // the root's bottom padding.
  const drawerHeight = () =>
    stage.evaluate(() => {
      let lowest = 0
      for (const paper of document.querySelectorAll(
        '[data-testid="drawer-widget"]',
      )) {
        const edge = paper.getBoundingClientRect().bottom - 1
        const clips = new Map<Element, number>()
        const clipOf = (el: Element | null): number => {
          if (!el || el === paper) {
            return Infinity
          }
          let clip = clips.get(el)
          if (clip === undefined) {
            clip = Math.min(
              getComputedStyle(el).overflowY === 'visible'
                ? Infinity
                : el.getBoundingClientRect().bottom,
              clipOf(el.parentElement),
            )
            clips.set(el, clip)
          }
          return clip
        }
        const reach = (bottom: number) => {
          lowest = Math.max(lowest, bottom + paper.scrollTop)
        }
        for (const root of paper.children) {
          const { bottom } = root.getBoundingClientRect()
          if (bottom < edge) {
            reach(bottom)
          }
        }
        for (const el of paper.querySelectorAll('*')) {
          // a leaf, or an element with words of its own between its children
          if (
            el.childElementCount > 0 &&
            !Array.from(el.childNodes).some(
              node =>
                node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
            )
          ) {
            continue
          }
          const rect = el.getBoundingClientRect()
          if (rect.width > 0 && rect.height > 0) {
            reach(Math.min(rect.bottom, clipOf(el.parentElement)))
          }
        }
      }
      return Math.round(lowest)
    })
  // How low an open dialog's, menu's or popover's paper reaches, and whether
  // the lowest is a dialog's. MUI keeps a paper inside the window, so this is
  // room the frame is using: a tour sized to its dialog is not blank under a
  // short app.
  //
  // And how far a dialog runs past its own paper, which MUI caps at the window
  // less its margins: a frame too short for the dialog. Off the paper alone,
  // since a list or a DialogContent that scrolls inside a paper that fits is
  // the dialog as designed.
  const overlayHeight = () =>
    stage.evaluate(() => {
      let lowest = { bottom: 0, isDialog: false }
      let scrolls = 0
      for (const el of document.querySelectorAll(
        '.MuiDialog-paper, .MuiPopover-paper, .MuiMenu-paper',
      )) {
        const rect = el.getBoundingClientRect()
        const bottom = Math.round(rect.bottom)
        const isDialog = el.classList.contains('MuiDialog-paper')
        if (rect.height > 0 && bottom > lowest.bottom) {
          lowest = { bottom, isDialog }
        }
        if (isDialog && rect.height > 0) {
          // raw: video-frame-rules.ts decides what counts (dialogScrolls)
          scrolls = Math.max(scrolls, el.scrollHeight - el.clientHeight)
        }
      }
      return { ...lowest, scrolls }
    })
  let overlay = { bottom: 0, isDialog: false }
  // the most a dialog scrolled inside its paper, reported once at the end
  let dialogScroll = 0
  const sampleOverlay = async () => {
    const { scrolls, ...lowest } = await overlayHeight()
    if (lowest.bottom > overlay.bottom) {
      overlay = lowest
    }
    dialogScroll = Math.max(dialogScroll, scrolls)
  }
  const openedAt = await contentHeight()
  // Sampled after every step, not only at the ends: a tour that switches layouts
  // and switches back is at its tallest in the middle, and a first/last reading
  // reports the frame as roomy while the state the tour was filmed for is cut
  // off the bottom.
  //
  // A launched view arriving under or beside the one it came from is kept
  // apart as `arriving`, the beat a launch tour films before it closes the old
  // view or shortens the new one (viewSamples); a stack at the payoff fails on
  // its own.
  const views = viewSamples(height)
  // What the viewer should not have seen, as [step, what], with no step for
  // the opening frame. Collected rather than thrown at once, so the clip is
  // still encoded to look at.
  const confusing: [string | undefined, string][] = []
  const sampleViews = async (step?: VideoStep) => {
    for (const what of views.add(
      await viewBoxes(stage),
      await contentHeight(),
      cam.filmed,
    )) {
      confusing.push([step ? describeStep(step) : undefined, what])
    }
  }
  await sampleViews()
  let drawer = await drawerHeight()
  await sampleOverlay()
  // Steps the camera stayed on for while the app was busy, which is what a
  // reader watches as a spinner. Named by what the step says or looks for, so
  // the report points at a line of the spec rather than at an index.
  const slowSteps: [string, number][] = []
  const captions = captionTrack()
  const filmedMs = () => cam.filmed
  // The line on screen, when it went up on the on-camera clock and how long it
  // needs. Replacing it waits out the remainder, on camera, so the frame it
  // explains is still there while it is read.
  let line = { text: '', at: 0, needs: 0 }
  // this step's share of that wait, which is reading rather than spinner
  let reading = 0
  const show = async (text: string) => {
    const unread = line.needs - (cam.filmed - line.at)
    if (unread > 0 && cam.recording) {
      await delay(unread)
      reading += unread
    }
    await setCaption(stage, text)
    captions.say(text, filmedMs())
    line = { text, at: cam.filmed, needs: readingMs(text) }
  }
  // Where the pointer waits while the goal is read. Top centre is a linear
  // view's overview strip, which writes the locus under the pointer into the
  // view's title bar and syncs a hover band into a graph track below it; the
  // wordmark is a bare <g> with no handler.
  const park = async () => {
    const mark = await stage.$('[aria-label="JBrowse"]')
    const box = await mark?.boundingBox()
    await (box
      ? moveCursor(stage, box.x + box.width / 2, box.y + box.height / 2)
      : moveCursor(stage, width / 2, 90))
  }
  // The payoff is held wherever the last click left the pointer, which is
  // usually over the data it changed, drawing a crosshair or a tooltip there.
  // A payoff that follows a hover is the hover's, so the pointer stays.
  const payoff = spec.steps.findLastIndex(step => step.say !== undefined)
  await injectOverlay(stage)
  await park()
  await delay(500)
  try {
    await cam.start()
    await show(spec.goal)
    for (const [i, step] of spec.steps.entries()) {
      if (i === payoff && spec.steps[i - 1]?.type !== 'hover') {
        await park()
      }
      // ON-CAMERA ms, not wall clock. A step that takes the camera off — a
      // `cut`, an `opensTab` — spends most of its wall time off it, and
      // measuring that reported the tab handoff as six seconds of spinner the
      // reader never sees.
      const startedAt = cam.filmed
      reading = 0
      if (step.cut) {
        if (cam.recording) {
          // the click that started this wait is still the last thing on screen;
          // hold it long enough to read before the cut
          await delay(PRE_CUT_MS)
          await cam.stop()
        }
      } else if (!cam.recording) {
        await cam.start()
      }
      // Armed before the click, since chrome can hand the target over before
      // the click's own promise settles.
      const tab = step.opensTab ? pendingTab(stage) : undefined
      await filmStep(stage, step, show)
      if (tab) {
        // The new tab loads off camera, the way a `cut` step's wait does: what
        // it opens with is a blank tab and then an app booting, and the reader
        // has already seen the click that asked for it.
        await delay(PRE_CUT_MS)
        await cam.stop()
        stage = await tab
        await stage.setViewport({
          width,
          height,
          deviceScaleFactor: DEVICE_SCALE,
        })
        await stage.bringToFront()
        await injectOverlay(stage)
        await setCaption(stage, line.text)
        await park()
      }
      // what the spec chose to hold, and the caption's reading time, are not
      // the app keeping anyone waiting
      const chosen =
        reading + holdMs(step) + (step.type === 'delay' ? step.ms : 0)
      const waited = cam.filmed - startedAt - chosen
      if (!step.cut && waited > SLOW_STEP_MS) {
        slowSteps.push([describeStep(step), waited])
      }
      for (const what of await confusingOnCamera(stage)) {
        confusing.push([describeStep(step), what])
      }
      if (i === payoff) {
        for (const what of await confusingOnCamera(
          stage,
          leftOpenAtPayoff(spec),
        )) {
          confusing.push([describeStep(step), what])
        }
        // One view at rest; side-by-side panes are one view to a column. The
        // payoff is the poster's frame, so a launch tour closes the view it
        // came from before its last line.
        if (stackedViews(await viewBoxes(stage)).length > 0) {
          confusing.push([describeStep(step), 'views stacked in one column'])
        }
      }
      await sampleViews(step)
      drawer = Math.max(drawer, await drawerHeight())
      await sampleOverlay()
    }
    if (!cam.recording) {
      await cam.start()
    }
    const unread = line.needs - (cam.filmed - line.at)
    if (unread > 0) {
      await delay(unread)
    }
    await clearCaptionForTail(stage)
    captions.say('', filmedMs())
    await parkCursor(stage, height)
    await delay(spec.tailMs ?? TAIL_MS)
    const endedAt = await contentHeight()
    log(
      `  content ${openedAt}px at the first frame, ${endedAt}px at the last, ` +
        `${views.tallest}px at its tallest${
          drawer > 0 ? `, drawer content ${drawer}px` : ''
        }${
          overlay.bottom > 0
            ? `, ${overlay.isDialog ? 'a dialog' : 'a menu or popover'} to ${overlay.bottom}px`
            : ''
        }${
          dialogScrolls({ dialogScroll })
            ? `, the dialog scrolling ${dialogScroll}px inside its paper`
            : ''
        }${
          views.arriving > 0
            ? `, ${views.arriving}px before a launched view settled`
            : ''
        }, in a ${height}px frame`,
    )
    return {
      segments: cam.segments,
      // The tail is filmed after the last line comes down, so the on-camera
      // total is read here rather than at the last cue: it is the denominator
      // the cues are scaled onto the clip with.
      cues: captions.end(filmedMs()),
      filmedMs: cam.filmed,
      content: {
        first: openedAt,
        last: endedAt,
        tallest: views.tallest,
        drawer,
        overlay: overlay.bottom,
        overlayIsDialog: overlay.isDialog,
        arriving: views.arriving,
        dialogScroll,
      },
      // Read here rather than after the encode: the tail is the last thing on
      // camera and the frame the poster comes from, and by the time ffmpeg has
      // run the page is closed.
      unpainted: await unpaintedDisplays(stage),
      slowSteps,
      confusing,
    }
  } catch (err) {
    // The frame the tour died on, which for a step that could not find its
    // target is the whole diagnosis: a menu that opened somewhere else, an item
    // this plugin build spells differently, a modal over the app.
    await debugDump(stage, spec.name)
    throw err
  } finally {
    await cam.stop()
  }
}

// ---------------------------------------------------------------------------
// encoding
// ---------------------------------------------------------------------------

// VIDEO_FFMPEG_HOST=ada runs the stitch and encode on that machine over ssh,
// at the same absolute paths (its home must match), and leaves only the live
// screencast to this one: a laptop on battery should not run x264's slow
// preset, and a 32-bit ffmpeg runs out of address space stitching a frame
// 1640 px tall ("x264 [error]: malloc ... failed").
const FFMPEG_HOST = process.env.VIDEO_FFMPEG_HOST

const shellQuote = (arg: string) => `'${arg.replaceAll("'", `'\\''`)}'`

function ffmpeg(args: string[]) {
  const argv = ['-y', '-loglevel', 'error', ...args]
  if (!FFMPEG_HOST) {
    execFileSync('ffmpeg', argv, { stdio: ['ignore', 'inherit', 'inherit'] })
    return
  }
  const inputs = args.filter((_, i) => args[i - 1] === '-i')
  const output = args.at(-1)!
  const dirs = [...new Set([...inputs, output].map(f => path.dirname(f)))]
  const run = (cmd: string, cmdArgs: string[]) => {
    execFileSync(cmd, cmdArgs, { stdio: ['ignore', 'inherit', 'inherit'] })
  }
  run('ssh', [FFMPEG_HOST, `mkdir -p ${dirs.map(shellQuote).join(' ')}`])
  for (const input of inputs) {
    run('rsync', ['-q', input, `${FFMPEG_HOST}:${input}`])
  }
  run('ssh', [
    FFMPEG_HOST,
    `ffmpeg ${argv.map(shellQuote).join(' ')} && rm -f ${inputs.map(shellQuote).join(' ')}`,
  ])
  run('rsync', [
    '-q',
    '--remove-source-files',
    `${FFMPEG_HOST}:${output}`,
    output,
  ])
}

function probeDuration(file: string) {
  const out = execFileSync('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=duration',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    file,
  ])
    .toString()
    .trim()
  const duration = Number.parseFloat(out)
  return Number.isFinite(duration) ? duration : undefined
}

function probeSize(file: string) {
  return execFileSync('ffprobe', [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height',
    '-of',
    'csv=p=0',
    file,
  ])
    .toString()
    .trim()
}

// One filter graph over every segment: concatenate, then scale DOWN to the
// delivery width if the capture was wider. `min(w,iw)` rather than a bare `w`,
// because a run whose frames came back at 1x must not be upscaled — that would
// claim a resolution the pixels do not have.
function concatFilter(segments: string[]) {
  const inputs = segments.map((_, i) => `[${i}:v]`).join('')
  return [
    ...segments.flatMap(s => ['-i', s]),
    '-filter_complex',
    `${inputs}concat=n=${segments.length}:v=1:a=0[cat];` +
      `[cat]scale='min(${OUTPUT_WIDTH},iw)':-2:flags=lanczos,fps=${FPS},format=yuv420p[out]`,
    '-map',
    '[out]',
  ]
}

function encode(segments: string[], stem: string) {
  const mp4 = `${stem}.mp4`
  ffmpeg([
    ...concatFilter(segments),
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '23',
    '-pix_fmt',
    'yuv420p',
    // the moov atom in front, so a browser can start playing before the whole
    // file has arrived
    '-movflags',
    '+faststart',
    mp4,
  ])
  // The mp4 is what carries a real duration (a segment piped out of the screencast
  // reports `duration=N/A` at the container level, which is normal and not a
  // truncation), so it is what proves the capture finished.
  const duration = probeDuration(mp4)
  if (!duration) {
    throw new Error(`${mp4} has no duration — the capture was truncated`)
  }
  return { mp4, duration }
}

// The still a reader sees before pressing play, and the image a card would use:
// the middle of the payoff line, which is held over the state the tour was
// filmed to reach. Not the last frame, which a hover payoff has already left
// once the tail parks the pointer.
function poster(
  mp4: string,
  stem: string,
  cues: readonly Cue[],
  scale: number,
  duration: number,
) {
  const jpg = `${stem}.jpg`
  const payoff = cues.at(-1)
  const last = Math.max(0, duration - 0.2)
  const at = payoff
    ? Math.min(last, ((payoff.startMs + payoff.endMs) / 2000) * scale)
    : last
  ffmpeg(['-ss', at.toFixed(2), '-i', mp4, '-frames:v', '1', '-q:v', '3', jpg])
  return jpg
}

// ---------------------------------------------------------------------------

// Records the graph plugin release a tour loaded, when the session as the tour
// left it draws with the plugin: several open their graph track on camera.
// check-graph-figures.ts holds the record to jbrowse.org's latest/.
async function recordTourGraphRelease(
  page: Page,
  name: string,
  pluginRelease: ReturnType<typeof watchGraphPluginRelease>,
) {
  const loaded = await pluginRelease()
  if (!loaded) {
    return
  }
  const session = await page.evaluate(() =>
    JSON.stringify(
      (window as unknown as { jb?: { session?: unknown } }).jb?.session ?? null,
    ),
  )
  if (sessionDrawsGraphPlugin(session)) {
    recordGraphFigureVersion(tourKey(name), loaded)
  }
}

async function main() {
  if (values.help) {
    console.log(
      'generate-video [--filter name] [--headed] [--list] [--keep-segments]',
    )
    return
  }
  const tokens = parseFilterTokens(values.filter)
  const selected = tokens.length
    ? videoSpecs.filter(s => matchesFilterTokens(s.name, tokens, false))
    : videoSpecs
  // Before anything is filmed: an odd viewport side fails the encode after the
  // capture, and a duplicate name overwrites a published clip. Over the tours
  // about to be filmed; check-video-specs.ts runs them over the whole list.
  const specProblems = validateVideoSpecs(
    selected,
    pastedTrackConfigs.map(pair => pair.video),
  )
  if (specProblems.length > 0) {
    console.error(
      `${specProblems.length} video spec problem(s):\n${specProblems
        .map(p => `  - ${p}`)
        .join('\n')}`,
    )
    process.exit(1)
  }
  if (values.list) {
    for (const spec of videoSpecs) {
      const { width, height } = videoFrame(spec)
      console.log(
        `${spec.name}  ${width}×${height}, ${spec.steps.length} steps\n    ${spec.description}`,
      )
    }
    for (const clip of externalClips) {
      console.log(
        `${clip.name}  ${clip.width}×${clip.height}, filmed elsewhere\n    ${clip.description}`,
      )
    }
    return
  }
  if (!selected.length) {
    // Naming one of those and being told nothing matched reads as a typo in the
    // name, which is the one thing it is not.
    const external = externalClips.filter(c =>
      matchesFilterTokens(c.name, tokens, false),
    )
    console.error(
      external.length
        ? `${external.map(c => c.name).join(', ')} is filmed outside this generator and cannot be re-filmed by it — see externalClips in video-specs.ts`
        : `no video spec matches ${values.filter?.join(', ')}`,
    )
    process.exit(1)
  }

  if (!values['no-build']) {
    buildJbrowseWeb()
  }

  const failures: string[] = []
  await withHarness(
    { port: PORT, headless: !values.headed, protocolTimeout: 300000 },
    async ({ browser }) => {
      for (const spec of selected) {
        const stem = path.join(outDir, spec.name)
        fs.mkdirSync(path.dirname(stem), { recursive: true })
        const page = await browser.newPage()
        // Surface a tab crash or an uncaught page error here rather than as the
        // "Target closed" the next command would report.
        page.on('error', err => {
          log(`PAGE CRASH: ${err.message}`)
        })
        // Either fails the tour once it is filmed, as a figure fails over them.
        let fatal: string | undefined
        page.on('pageerror', (err: unknown) => {
          const message = err instanceof Error ? err.message : String(err)
          log(`PAGE ERROR: ${message}`)
          fatal ??= `page error: ${message}`
        })
        page.on('console', msg => {
          if (isFatalConsole(msg.text()) || isContextLoss(msg.text())) {
            fatal ??= msg.text()
          }
        })
        // A tour reaches further out than a figure does — a launcher on another
        // site, a tabix index on a public host — and every one of its waits
        // fails the same way, as a selector that never turned up. What the
        // network was doing at that moment is the difference between a spec to
        // fix and a host that is down.
        const net = trackNetwork(page)
        // which graph plugin release the tour loaded, for graph-figures.json
        const pluginRelease = watchGraphPluginRelease(page)
        let segments: string[] = []
        try {
          await page.setViewport({
            ...videoFrame(spec),
            deviceScaleFactor: DEVICE_SCALE,
          })
          // The pangenome configs declare the GraphGenomeView plugin by url, and
          // its cross-origin warning is a modal over the whole app. Written
          // before any app script runs, so SessionLoader reads it at startup.
          await trustCapturePlugins(page)
          log(`${spec.name}: loading`)
          const url = spec.url.startsWith('http')
            ? spec.url
            : `http://localhost:${PORT}/${spec.url}`
          await page.goto(pinRenderer(url), {
            waitUntil: spec.url.startsWith('http')
              ? 'domcontentloaded'
              : 'networkidle0',
            timeout: Math.max(60000, spec.readyTimeout ?? 0),
          })
          // The whole readiness stack the stills use, so a tour opens on the
          // same settled app a figure is captured from. Everything it waits out
          // happens before the camera starts.
          await waitForReady(page, {
            mode: 'url',
            name: spec.name,
            url: spec.url,
            noSession: spec.noSession,
            readyText: spec.readyText,
            readySelector: spec.readySelector,
            readyTimeout: spec.readyTimeout,
            allowUnsettled: spec.allowUnsettled,
          })
          log(`${spec.name}: filming`)
          const filmed = await film(page, spec, stem)
          segments = filmed.segments
          const { mp4, duration } = encode(segments, stem)
          // The lines the tour said, onto the clip's own clock. Scaled by what
          // the encode actually produced over what the run counted on camera —
          // the two are the same measurement of different things, and a cue
          // past the end of the clip is a cue that never shows.
          const scale =
            filmed.filmedMs > 0 ? (duration * 1000) / filmed.filmedMs : 1
          const jpg = poster(mp4, stem, filmed.cues, scale, duration)
          writeVtt(`${stem}.vtt`, filmed.cues, scale)
          const mb = (f: string) =>
            `${(fs.statSync(f).size / 1e6).toFixed(2)} MB`
          log(
            `${spec.name}: ${duration.toFixed(1)}s ${probeSize(mp4)} ` +
              `mp4 ${mb(mp4)}, poster ${mb(jpg)}, ` +
              `${filmed.cues.length} caption(s)`,
          )
          recordFilmed({
            name: spec.name,
            frame: videoFrame(spec),
            content: filmed.content,
            unpainted: filmed.unpainted,
            slowSteps: filmed.slowSteps,
            confusing: filmed.confusing,
            seconds: duration,
            mp4Bytes: fs.statSync(mp4).size,
            posterBytes: fs.statSync(jpg).size,
          })
          const why = [
            ...(fatal === undefined ? [] : [fatal.slice(0, 300)]),
            ...filmed.confusing.map(([step, what]) =>
              step === undefined ? what : `filmed ${what} after "${step}"`,
            ),
            ...frameProblems(videoFrame(spec), filmed.content),
          ]
          if (why.length > 0) {
            failures.push(spec.name)
            log(`${spec.name}: FAILED, ${why.join('; ')}`)
          } else {
            await recordTourGraphRelease(page, spec.name, pluginRelease)
          }
        } catch (err: unknown) {
          failures.push(spec.name)
          log(`${spec.name}: FAILED${describeNetwork(net)}`)
          console.error(err)
        } finally {
          if (!values['keep-segments']) {
            for (const s of segments) {
              fs.rmSync(s, { force: true })
            }
          }
          await page.close()
        }
      }
    },
  )
  printVideoSummary(failures)
  if (failures.length) {
    console.error(
      `\n${failures.length} video(s) failed: ${failures.join(', ')}`,
    )
    process.exit(1)
  }
}

main().catch((err: unknown) => {
  console.error(err)
  process.exit(1)
})
