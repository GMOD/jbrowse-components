// What a filming run noticed, and how it says so at the end.
//
// The screenshots' counterpart is screenshot-report.ts, and this is the same
// arrangement for the same reason: recording and printing are one module, so a
// `record…` call cannot be added with nowhere to surface.
//
// A tour goes wrong more quietly than a figure does. Nothing diffs a clip, so
// the frame that cut the graph in half, the display that never painted and the
// step that took twenty seconds all leave a file that plays. The run is the only
// place any of it is visible, and until this module the run said one line per
// tour and left the reader to notice. Now it fails a tour on the frame
// (video-frame-rules.ts) and on what it filmed that confuses, and reports the
// rest.
import { PENDING_DISPLAYS } from '@jbrowse/browser-test-utils'

import {
  BLANK_MAX_PX,
  CAPTION_CLEAR_PX,
  DIALOG_BLANK_MAX_PX,
  blankProblem,
  blankUnder,
  captionOverViews,
  cutOff,
  cutOffProblem,
  dialogScrollProblem,
  dialogScrolls,
  suggestedHeight,
  viewsHeight,
} from './video-frame-rules.ts'
import { VIDEO_MAX_HEIGHT } from './video-spec-rules.ts'

import type { ContentHeights } from './video-frame-rules.ts'
import type { Page } from 'puppeteer'

export interface FilmedTour {
  name: string
  frame: { width: number; height: number }
  content: ContentHeights
  seconds: number
  mp4Bytes: number
  posterBytes: number
  // displays still unpainted when the camera stopped
  unpainted: string[]
  // steps that took long enough to be worth a `cut`, as [say-or-selector, ms]
  slowSteps: [string, number][]
  // what was on camera that a viewer should not have to puzzle over, as
  // [say-or-selector, what], with no step for the opening frame
  confusing: [string | undefined, string][]
}

// Past this a tour is several routes, and a viewer loses the one they came for.
const LONG_TOUR_S = 45

const filmed: FilmedTour[] = []

export function recordFilmed(tour: FilmedTour) {
  filmed.push(tour)
}

// Which displays had still not reported a first paint when the camera stopped.
//
// The stills check this at the moment of capture (screenshot-report's
// recordUnpainted, and the reason is written out there); a tour's equivalent
// moment is its last frame, which is the state it was filmed to reach and the
// frame the poster comes from. A tour that ends on a display that never painted
// ships a clip whose payoff is a blank track, and every wait in the spec is
// silent about it, because waiting is best-effort in both harnesses.
export async function unpaintedDisplays(page: Page) {
  return page.evaluate(
    selector =>
      [
        ...new Set(
          [...document.querySelectorAll<HTMLElement>(selector)].map(
            el => el.dataset.testid ?? '(unnamed display)',
          ),
        ),
      ].sort(),
    PENDING_DISPLAYS,
  )
}

function printReport(title: string, lines: string[]) {
  const bar = '='.repeat(60)
  console.error(`\n${bar}`)
  console.error(title)
  console.error(bar)
  for (const line of lines) {
    console.error(line)
  }
  console.error(`\n${bar}`)
}

const mb = (bytes: number) => `${(bytes / 1e6).toFixed(2)} MB`

// The frame against what the app actually filled, per tour, which is the number
// a re-frame is decided on. website/scripts/videos/CLAUDE.md says to size a
// viewport from the run's own content report; this is that report, gathered
// rather than scattered through the log a tour at a time.
function printFrames() {
  printReport(
    `FRAMES (${filmed.length}) — the views' height at the first frame, the last and their tallest, what a drawer or an open dialog or menu reached, and the frame it was filmed in`,
    filmed.map(
      ({ name, frame, content, seconds, mp4Bytes }) =>
        `• ${name}: ${content.first}px → ${content.last}px, ${content.tallest}px tallest${
          content.drawer > 0 ? `, drawer ${content.drawer}px` : ''
        }${
          content.overlay > 0
            ? `, ${content.overlayIsDialog ? 'dialog' : 'menu or popover'} to ${content.overlay}px`
            : ''
        }${
          dialogScrolls(content)
            ? `, dialog scrolled ${content.dialogScroll}px in its paper`
            : ''
        }${
          content.arriving > 0
            ? `, ${content.arriving}px before a launched view settled`
            : ''
        }, in ${frame.width}×${frame.height} — ${seconds.toFixed(1)}s, ${mb(mp4Bytes)}`,
    ),
  )
}

export function printVideoSummary(failures: string[]) {
  if (filmed.length === 0) {
    return
  }
  printFrames()
  const clipped = filmed
    .filter(({ content, frame }) => cutOffProblem(frame, content))
    .sort((a, b) => cutOff(b.frame, b.content) - cutOff(a.frame, a.content))
  if (clipped.length > 0) {
    printReport(
      `CONTENT TALLER THAN THE FRAME (${clipped.length}) — these FAIL the run: the camera cut the app off at some point in the tour`,
      clipped.map(
        ({ name, content, frame }) =>
          `• ${name}: ${cutOffProblem(frame, content)}`,
      ),
    )
  }
  const squeezed = filmed
    .filter(({ content }) => dialogScrolls(content))
    .sort((a, b) => b.content.dialogScroll - a.content.dialogScroll)
  if (squeezed.length > 0) {
    printReport(
      `DIALOG TALLER THAN ITS PAPER (${squeezed.length}) — these FAIL the run: the frame squeezed a dialog until it scrolled, its footer out of sight`,
      squeezed.map(
        ({ name, content, frame }) =>
          `• ${name}: ${dialogScrollProblem(frame, content)}`,
      ),
    )
  }
  const slack = filmed
    .filter(({ content, frame }) => blankProblem(frame, content))
    .sort(
      (a, b) => blankUnder(b.frame, b.content) - blankUnder(a.frame, a.content),
    )
  if (slack.length > 0) {
    printReport(
      `PAGE BACKGROUND UNDER THE APP (${slack.length}) — these FAIL the run: the frame leaves more than ${BLANK_MAX_PX}px under the tallest view, drawer or menu the tour reached, or ${DIALOG_BLANK_MAX_PX}px under a centred dialog that filled it`,
      slack.map(
        ({ name, content, frame }) =>
          `• ${name}: ${blankProblem(frame, content)}`,
      ),
    )
  }
  const captioned = filmed
    .map(tour => ({ tour, room: captionOverViews(tour.frame, tour.content) }))
    .filter(({ room }) => room !== undefined)
  if (captioned.length > 0) {
    printReport(
      `CAPTION OVER THE APP'S LAST ROWS (${captioned.length}) — not a failure: under ${CAPTION_CLEAR_PX}px between the views at their tallest and the frame's foot, so the caption chip covers their last rows`,
      captioned.map(({ tour: { name, content }, room }) => {
        const height = suggestedHeight(viewsHeight(content))
        return `• ${name}: ${room}px under the views; ${
          height > VIDEO_MAX_HEIGHT
            ? `the views need ${height}px, past the ${VIDEO_MAX_HEIGHT}px cap, so shorten them`
            : `set viewportHeight to ${height}`
        }`
      }),
    )
  }
  const unpainted = filmed.filter(tour => tour.unpainted.length > 0)
  if (unpainted.length > 0) {
    printReport(
      `DISPLAYS NOT PAINTED AT THE LAST FRAME (${unpainted.length}) — the tour ends on a blank track, which is also the frame the poster comes from; raise the last wait's timeout`,
      unpainted.map(
        ({ name, unpainted: ids }) => `• ${name}: ${ids.join(', ')}`,
      ),
    )
  }
  const slow = filmed.filter(tour => tour.slowSteps.length > 0)
  if (slow.length > 0) {
    printReport(
      `STEPS FILMED WHILE NOTHING HAPPENED (${slow.length}) — seconds of spinner in the finished clip; put \`cut: true\` on the wait`,
      slow.flatMap(({ name, slowSteps }) =>
        slowSteps.map(
          ([label, ms]) => `• ${name}: ${(ms / 1000).toFixed(1)}s on ${label}`,
        ),
      ),
    )
  }
  const confusing = filmed.filter(tour => tour.confusing.length > 0)
  if (confusing.length > 0) {
    printReport(
      `CONFUSING STATES ON CAMERA (${confusing.length}) — these FAIL the run: open the tour narrower, hide the lane, fix the launch, close what the tour opened, or close the view a launch came from or shorten the launched view sooner`,
      confusing.flatMap(({ name, confusing: seen }) =>
        seen.map(
          ([label, what]) =>
            `• ${name}: ${label === undefined ? what : `${what} after ${label}`}`,
        ),
      ),
    )
  }
  const long = filmed.filter(tour => tour.seconds > LONG_TOUR_S)
  if (long.length > 0) {
    printReport(
      `LONGER THAN ${LONG_TOUR_S}s (${long.length}) — split the tour, one route to a clip`,
      long.map(({ name, seconds }) => `• ${name}: ${seconds.toFixed(0)}s`),
    )
  }
  console.log(
    `\n${filmed.length} filmed, ${failures.length} failed — ` +
      `${(filmed.reduce((sum, t) => sum + t.seconds, 0) / 60).toFixed(1)} min of video, ` +
      `${mb(filmed.reduce((sum, t) => sum + t.mp4Bytes + t.posterBytes, 0))} on disk`,
  )
}
