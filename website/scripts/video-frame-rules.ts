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
  // Whether that lowest paper was a dialog's. MUI centres a dialog in the
  // window, so a cut to the frame raises its bottom by half the cut, where a
  // menu's stays by its anchor.
  overlayIsDialog: boolean
  // The views' height while a launched view stood under the one it came from,
  // before the tour closed the old one: past the frame by design, so reported
  // and held only to ARRIVAL_MAX_MS (viewSamples). Not part of `tallest`.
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

// A view the camera cut off, which is worse than blank: the reader never sees
// what the tour was filmed for.
export function cutOffProblem(frame: Frame, content: ContentHeights) {
  const below = cutOff(frame, content)
  if (below <= 0) {
    return undefined
  }
  const height = suggestedHeight(content.tallest)
  return `${below}px of app below the ${frame.height}px frame at its tallest; ${
    height > VIDEO_MAX_HEIGHT
      ? `the views need ${height}px, taller than the ${VIDEO_MAX_HEIGHT}px cap allows, so shorten them`
      : `set viewportHeight to ${height}`
  }`
}

// The frame that leaves just the caption strip under what the tour filled. A
// centred dialog's bottom rises by half of any cut, so where one filled the
// frame the cut is twice the excess, down to no lower than the views and the
// drawer need.
function lowered(frame: Frame, content: ContentHeights) {
  const besideDialog = Math.max(
    content.tallest,
    Math.min(content.drawer, frame.height),
  )
  const blank = blankUnder(frame, content)
  return content.overlayIsDialog &&
    Math.min(content.overlay, frame.height) > besideDialog
    ? `set viewportHeight to ${Math.max(
        frame.height - 2 * (blank - CAPTION_STRIP_PX),
        suggestedHeight(besideDialog),
      )}, since the dialog that fills it rises by half of any cut`
    : `set viewportHeight to ${suggestedHeight(filledHeight(frame, content))}`
}

// Not judged when every sample of the views was a stack (`tallest` is 0): a
// session that opens stacked fails on its own, and the frame has no single-view
// state to be measured against.
export function blankProblem(frame: Frame, content: ContentHeights) {
  const blank = blankUnder(frame, content)
  return content.tallest > 0 && blank > BLANK_MAX_PX
    ? `${blank}px of page background under the tallest state, past the ${BLANK_MAX_PX}px allowed; ${lowered(frame, content)}`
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
  // the view's id, off its `view-container-<id>` testid
  id: string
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
const shownViews = (boxes: ViewBox[]) =>
  boxes.filter(
    box => !box.nested && box.right > box.left && box.bottom > box.top,
  )

export function viewsInOneColumn(boxes: ViewBox[]) {
  const shown = shownViews(boxes)
  return Math.max(
    0,
    ...shown.map(a => shown.filter(b => shareColumn(a, b)).length),
  )
}

// The ids of the views that share a column with another view.
export function stackedViews(boxes: ViewBox[]) {
  const shown = shownViews(boxes)
  return shown
    .filter(a => shown.some(b => b !== a && shareColumn(a, b)))
    .map(box => box.id)
}

// How long a launched view may stand under the one it came from, in ms of film,
// before the stack is the shot rather than a beat on the way to the payoff.
export const ARRIVAL_MAX_MS = 8000

// The run's samples of the views, one after every step, folded into `tallest`
// and `arriving`, with what a sample saw that confuses.
//
// A stack is a launched view `arriving` under the one it came from only when it
// holds a view the last sample with no stack lacked: the beat a launch tour
// films before it closes the old view, past the frame by design and held to
// nothing but ARRIVAL_MAX_MS. A stack of views that were all already there is a
// state like any other and counts toward `tallest`. Nothing came before the
// first sample, so a session that opens stacked is arriving too, and confusing.
//
// A stretch is timed from the sample after the step that launched to the
// sample after the step that closed, each a step's hold late, which evens out.
export function viewSamples() {
  let tallest = 0
  let arriving = 0
  let lastSingle = new Set<string>()
  let opened = false
  let arrivedAt: number | undefined
  let overlong = false
  const overstayed = (filmedMs: number) => {
    if (
      arrivedAt === undefined ||
      overlong ||
      filmedMs - arrivedAt <= ARRIVAL_MAX_MS
    ) {
      return []
    }
    overlong = true
    return [
      `a launched view stacked under the one it came from for more than ${ARRIVAL_MAX_MS / 1000}s`,
    ]
  }
  return {
    get tallest() {
      return tallest
    },
    get arriving() {
      return arriving
    },
    // One sample: the views' boxes, their bottom edge and the on-camera clock.
    // Returns what it saw that confuses.
    add(boxes: ViewBox[], height: number, filmedMs: number) {
      const stack = stackedViews(boxes)
      const problems: string[] = []
      if (!opened && stack.length > 0) {
        problems.push('opens with views stacked in one column')
      }
      opened = true
      if (stack.some(id => !lastSingle.has(id))) {
        arriving = Math.max(arriving, height)
        arrivedAt ??= filmedMs
        return [...problems, ...overstayed(filmedMs)]
      }
      problems.push(...overstayed(filmedMs))
      arrivedAt = undefined
      overlong = false
      tallest = Math.max(tallest, height)
      if (stack.length === 0) {
        lastSingle = new Set(boxes.map(box => box.id))
      }
      return problems
    },
  }
}
