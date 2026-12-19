// What a filmed tour's frame is held to, decided from the heights and boxes the
// run measured. generate-video.ts measures and fails the run, video-report.ts
// prints, and both decide here, where videoFrameRules.test.ts can reach the
// decisions without the capture's puppeteer.
import { VIDEO_MAX_HEIGHT } from './video-spec-rules.ts'

// The caption chip is fixed 32px off the frame's bottom, over whatever is drawn
// there, so a frame is the tallest state plus this strip. One line of caption
// fits it. The chip may span the frame less 120px, about 100 characters at
// 1920; a say past that wraps, stands 140px and covers the app's last 40.
const CAPTION_STRIP_PX = 100

// Blank past the caption strip and this much slack is a frame sized for a state
// the tour never reaches: a clip that is mostly page background.
export const BLANK_MAX_PX = CAPTION_STRIP_PX + 30

export interface ContentHeights {
  // the views' bottom edge at the first frame, the last, and its lowest between
  first: number
  last: number
  tallest: number
  // How far an open drawer's content runs, at its longest. Kept apart from
  // `tallest` because a drawer scrolls by design where a view does not: it can
  // run past the frame without anything being wrong, but it also means the
  // blank under a short view is not slack the frame can give back.
  drawer: number
  // The lowest bottom edge of an open dialog's, menu's or popover's paper. A
  // tour sized to its dialog fills the frame with it while the app under it is
  // short (synteny/allvsall_launch_from_selection).
  overlay: number
  // The views' height while a launched view stood under the one it came from,
  // before the tour closed the old one: past the frame by design, so reported
  // and held to nothing. Not part of `tallest`.
  arriving: number
}

export interface Frame {
  width: number
  height: number
}

// What the frame is asked to hold at the tour's fullest: the views, or a drawer
// or an overlay beside them. Neither of those two can push past the frame (a
// drawer scrolls, MUI keeps a paper inside the window), so they are capped at it.
export function filledHeight(frame: Frame, content: ContentHeights) {
  return Math.max(
    content.tallest,
    Math.min(content.drawer, frame.height),
    Math.min(content.overlay, frame.height),
  )
}

export const blankUnder = (frame: Frame, content: ContentHeights) =>
  frame.height - filledHeight(frame, content)

// How far the views ran below the frame at their tallest: the camera cut them.
export const cutOff = (frame: Frame, content: ContentHeights) =>
  content.tallest - frame.height

// The frame a spec should ask for: what it filled, plus the caption strip, on
// an even number, since the encode rounds an odd side.
export function suggestedHeight(filled: number) {
  const height = filled + CAPTION_STRIP_PX
  return height + (height % 2)
}

function resize(filled: number) {
  const height = suggestedHeight(filled)
  return height > VIDEO_MAX_HEIGHT
    ? `${height}px is past the ${VIDEO_MAX_HEIGHT}px cap, so film one view at a time`
    : `set viewportHeight to ${height}`
}

// A view the camera cut off, which is worse than blank: the reader never sees
// what the tour was filmed for.
export function cutOffProblem(frame: Frame, content: ContentHeights) {
  const below = cutOff(frame, content)
  return below > 0
    ? `${below}px of app below the ${frame.height}px frame at its tallest; ${resize(content.tallest)}`
    : undefined
}

export function blankProblem(frame: Frame, content: ContentHeights) {
  const blank = blankUnder(frame, content)
  return blank > BLANK_MAX_PX
    ? `${blank}px of page background under the tallest state, past the ${BLANK_MAX_PX}px allowed; ${resize(filledHeight(frame, content))}`
    : undefined
}

// Why a filmed frame fails the run, or nothing.
export function frameProblems(frame: Frame, content: ContentHeights) {
  return [cutOffProblem(frame, content), blankProblem(frame, content)].filter(
    problem => problem !== undefined,
  )
}

// A session view's box on the page, and whether it sits inside another view's.
// The app stamps `view-container-<id>` on the session's own views only, but a
// nested one would be a row of the view around it, not a second view.
export interface ViewBox {
  left: number
  right: number
  top: number
  bottom: number
  nested: boolean
}

// Two views share a column when they overlap across at least this much of the
// narrower one's width. Side-by-side panes overlap by a border at most.
const COLUMN_OVERLAP = 0.5

function shareColumn(a: ViewBox, b: ViewBox) {
  const narrower = Math.min(a.right - a.left, b.right - b.left)
  const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  return narrower > 0 && overlap >= narrower * COLUMN_OVERLAP
}

// The most views stacked in one column. Two or more is a stack, which a reader
// has to scroll or squint through; one view per column is a single view or
// side-by-side panes. A view the layout gave no box (a tab nobody is showing)
// is not on screen.
export function viewsInOneColumn(boxes: ViewBox[]) {
  const shown = boxes.filter(
    box => !box.nested && box.right > box.left && box.bottom > box.top,
  )
  return Math.max(
    0,
    ...shown.map(a => shown.filter(b => shareColumn(a, b)).length),
  )
}
