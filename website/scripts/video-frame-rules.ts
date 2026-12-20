// What a filmed tour's frame is held to, decided from the heights and boxes the
// run measured. generate-video.ts measures and fails the run, video-report.ts
// prints, and both decide here, where videoFrameRules.test.ts can reach the
// decisions without the capture's puppeteer.
import { VIDEO_MAX_HEIGHT } from './video-spec-rules.ts'

// The caption chip is fixed 32px off the frame's bottom, over whatever is drawn
// there, so a frame is the tallest state plus this strip. One line of caption
// fits it, and validateVideoSpecs refuses a line that would wrap
// (captionMaxChars): two lines stand 140px and cover the app's last 40.
const CAPTION_STRIP_PX = 100

// The overlay pads MUI's dialog container by the strip (injectOverlay), and MUI
// keeps a paper 32px off the container's edges, so a centred paper is capped at
// the frame less 164px and stops at least this far off the frame's foot.
const DIALOG_FOOT_PX = CAPTION_STRIP_PX + 32

// What the advice leaves a dialog to grow by on the next run, where wrapped
// text or a row of data can add a few pixels: a frame that held the paper with
// none to spare fails the next take. A centred paper this much taller rises
// half as much toward the foot.
const DIALOG_GROWTH_PX = 8

// Blank past the least a frame can leave and this much slack is a frame sized
// for a state the tour never reaches: a clip that is mostly page background.
const BLANK_SLACK_PX = 40

// What a frame may leave under its views, a drawer or a menu,
export const BLANK_MAX_PX = CAPTION_STRIP_PX + BLANK_SLACK_PX
// and under a centred dialog that fills it, which cannot get closer to the foot
// than DIALOG_FOOT_PX.
export const DIALOG_BLANK_MAX_PX = DIALOG_FOOT_PX + BLANK_SLACK_PX

export interface ContentHeights {
  // the views' bottom edge at the first frame, the last, and its lowest over
  // the settled samples between (viewSamples)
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
  // The views' height while a launched view stood under or beside the one it
  // came from, stacked or past the frame, before the tour closed the old view
  // or shortened the new one: held only to ARRIVAL_MAX_MS (viewSamples). Not
  // part of `tallest`.
  arriving: number
  // The most an open dialog ran past its paper, as measured: a pixel of it is
  // the rounding of the paper's box, and only more fails (dialogScrolls). A JBrowse dialog's body is a
  // block (Dialog.tsx), so one too tall for its capped paper scrolls in the
  // paper, its footer out of sight. A list or a DialogContent scrolling inside
  // a paper that fits is not counted.
  dialogScroll: number
}

export interface Frame {
  width: number
  height: number
}

// The views' height the frame is held to: their tallest settled state, and the
// last frame in whatever state. A tour that ends within ARRIVAL_MAX_MS of a
// launch never settles the launched view, and that last frame is the payoff
// and the poster.
export const viewsHeight = (content: ContentHeights) =>
  Math.max(content.tallest, content.last)

// What the frame is asked to hold at the tour's fullest: the views, or a drawer
// or an overlay beside them. Neither of those two can push past the frame (a
// drawer scrolls, MUI keeps a paper inside the window), so they are capped at it.
export function filledHeight(frame: Frame, content: ContentHeights) {
  return Math.max(
    viewsHeight(content),
    Math.min(content.drawer, frame.height),
    Math.min(content.overlay, frame.height),
  )
}

export const blankUnder = (frame: Frame, content: ContentHeights) =>
  frame.height - filledHeight(frame, content)

// How far the views ran below the frame at their tallest: the camera cut them.
export const cutOff = (frame: Frame, content: ContentHeights) =>
  viewsHeight(content) - frame.height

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
  // and no shorter than a dialog that also scrolled needs, or the next run
  // fails on that
  const views = suggestedHeight(viewsHeight(content))
  const height = Math.max(views, dialogWholeHeight(frame, content))
  return `${below}px of app below the ${frame.height}px frame at its tallest; ${
    height > VIDEO_MAX_HEIGHT
      ? `the ${height > views ? 'dialog needs' : 'views need'} ${height}px, taller than the ${VIDEO_MAX_HEIGHT}px cap allows, so shorten ${height > views ? 'it' : 'them'}`
      : `set viewportHeight to ${height}`
  }`
}

// The frame that holds a dialog that scrolled whole, with DIALOG_GROWTH_PX to
// spare, or nothing when none scrolled. Near the cap, the cap itself holds the
// paper whole with less room to grow.
function dialogWholeHeight(frame: Frame, content: ContentHeights) {
  if (!dialogScrolls(content)) {
    return 0
  }
  const whole = frame.height + content.dialogScroll
  const raised = whole + DIALOG_GROWTH_PX
  return raised > VIDEO_MAX_HEIGHT && whole <= VIDEO_MAX_HEIGHT
    ? VIDEO_MAX_HEIGHT
    : raised + (raised % 2)
}

// Whether an open dialog ran past its paper by more than the rounding of its
// box.
export const dialogScrolls = (content: Pick<ContentHeights, 'dialogScroll'>) =>
  content.dialogScroll > 1

// A dialog squeezed by the frame, which hides its own footer as a cut-off view
// hides its rows: the paper is capped at the frame less 164px, so a frame the
// overflow taller holds it whole, if the dialog's body has a height of its own.
// A body sized to the window grows with the frame and keeps its overflow, which
// no frame fixes: the advice says "at least" and names that case.
export function dialogScrollProblem(frame: Frame, content: ContentHeights) {
  if (!dialogScrolls(content)) {
    return undefined
  }
  const over = content.dialogScroll
  const height = dialogWholeHeight(frame, content)
  return `the dialog scrolls ${over}px inside its paper; ${
    height > VIDEO_MAX_HEIGHT
      ? `it needs a ${height}px frame, taller than the ${VIDEO_MAX_HEIGHT}px cap allows, so shorten it`
      : `raise viewportHeight by at least ${height - frame.height} (to ${height}); if a taller frame leaves the same overflow, the dialog is sized to the window: fix the dialog`
  }`
}

// What the frame holds beside a dialog: the views and a drawer.
const besideDialog = (frame: Frame, content: ContentHeights) =>
  Math.max(viewsHeight(content), Math.min(content.drawer, frame.height))

// Whether the lowest thing in the frame was a dialog's paper. The allowance and
// the advice that follow assume MUI's centred paper, the only kind JBrowse
// opens; a paper anchored to the top would rise by the whole cut.
const dialogFills = (frame: Frame, content: ContentHeights) =>
  content.overlayIsDialog &&
  Math.min(content.overlay, frame.height) > besideDialog(frame, content)

// The blank a frame may leave under what it filled.
const blankAllowed = (frame: Frame, content: ContentHeights) =>
  dialogFills(frame, content) ? DIALOG_BLANK_MAX_PX : BLANK_MAX_PX

// The frame that leaves the least blank under what the tour filled: the caption
// strip under the views, a drawer or a menu, and no less than leaves an open
// dialog DIALOG_FOOT_PX and half of DIALOG_GROWTH_PX under it, so its paper has
// that growth to spare. A centred dialog's bottom rises by half of any cut, so
// for it the cut is twice the excess. The dialog bound holds where the dialog
// stops just above the views too: a cut to the views' height can still squeeze
// its paper.
function lowered(frame: Frame, content: ContentHeights) {
  const others = suggestedHeight(
    dialogFills(frame, content)
      ? besideDialog(frame, content)
      : filledHeight(frame, content),
  )
  const underDialog = frame.height - Math.min(content.overlay, frame.height)
  const dialogAim =
    content.overlayIsDialog && content.overlay > 0
      ? frame.height -
        2 * (underDialog - (DIALOG_FOOT_PX + DIALOG_GROWTH_PX / 2))
      : 0
  const height = Math.max(others, dialogAim + (dialogAim % 2))
  return `set viewportHeight to ${height}${
    height > others ? ', since the open dialog rises by half of any cut' : ''
  }`
}

// Not judged when no sample the frame is held to held a view: it has no state
// of the views to be measured against.
export function blankProblem(frame: Frame, content: ContentHeights) {
  const blank = blankUnder(frame, content)
  const allowed = blankAllowed(frame, content)
  return viewsHeight(content) > 0 && blank > allowed
    ? `${blank}px of page background under the tallest state, past the ${allowed}px allowed${
        allowed === DIALOG_BLANK_MAX_PX ? ' under a centred dialog' : ''
      }; ${lowered(frame, content)}`
    : undefined
}

// Less room than this between the views' foot at their tallest and the frame's,
// and the one-line chip (32px off the foot, about 66px tall) sits on the app's
// last rows. Reported rather than failed, since those rows may be empty lane.
export const CAPTION_CLEAR_PX = 70

// The room the views leave the caption at their tallest, where it is too
// little; nothing where it is enough, or where the views were cut off, which
// fails on its own.
export function captionOverViews(frame: Frame, content: ContentHeights) {
  const room = frame.height - viewsHeight(content)
  return viewsHeight(content) > 0 && room >= 0 && room < CAPTION_CLEAR_PX
    ? room
    : undefined
}

// Why a filmed frame fails the run, or nothing.
export function frameProblems(frame: Frame, content: ContentHeights) {
  return [
    cutOffProblem(frame, content),
    dialogScrollProblem(frame, content),
    blankProblem(frame, content),
  ].filter(problem => problem !== undefined)
}

// A session view's box on the page. The app stamps `view-container-<id>` on the
// session's own views only (ViewContainer.tsx), so no box sits inside another.
export interface ViewBox {
  // the view's id, off its `view-container-<id>` testid
  id: string
  left: number
  right: number
  top: number
  bottom: number
  // whether a display in it had not painted yet, or a loading indicator showed
  loading?: boolean
}

// Two views share a column when they overlap across at least this much of the
// narrower one's width. Side-by-side panes overlap by a border at most.
const COLUMN_OVERLAP = 0.5

function shareColumn(a: ViewBox, b: ViewBox) {
  const narrower = Math.min(a.right - a.left, b.right - b.left)
  const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left)
  return narrower > 0 && overlap >= narrower * COLUMN_OVERLAP
}

const shownViews = (boxes: ViewBox[]) =>
  boxes.filter(box => box.right > box.left && box.bottom > box.top)

// The ids of the views that share a column with another view: a stack, which a
// reader has to scroll or squint through, where one view to a column is a single
// view or side-by-side panes. A view the layout gave no box (a tab nobody is
// showing) is not on screen.
export function stackedViews(boxes: ViewBox[]) {
  const shown = shownViews(boxes)
  return shown
    .filter(a => shown.some(b => b !== a && shareColumn(a, b)))
    .map(box => box.id)
}

// How long a launched view may stand stacked or past the frame, in ms of film,
// before that is the shot rather than a beat on the way to the payoff.
export const ARRIVAL_MAX_MS = 8000

// The run's samples of the views, one after every step, folded into `tallest`
// and `arriving`, with what a sample saw that confuses.
//
// A launch is a sample holding a view the last settled sample lacked. From it,
// for ARRIVAL_MAX_MS of film, a sample whose views stand stacked or past the
// frame is `arriving`: the beat a launch tour films before it closes the old
// view or shortens the new one, kept out of `tallest`. A sample inside the
// frame and unstacked while a launched view is still loading (a display not yet
// painted, a loading indicator) counts toward `tallest` but settles nothing,
// so the view's growth past the frame once its tracks arrive is still the
// arrival. Any other sample settles: it counts toward `tallest`, and its views
// are the ones a later launch is new against; one that settles a launch that
// still stood stacked or past the frame ARRIVAL_MAX_MS after it is confusing. The tour
// launched nothing it opens with, so the first sample settles whatever it
// holds, and a session that opens stacked is confusing.
//
// A launch is timed from the sample after the step that launched to the sample
// after the step that settled it, each a step's hold late, which evens out.
export function viewSamples(frameHeight: number) {
  let tallest = 0
  let arriving = 0
  let settled: Set<string> | undefined
  // when the views first held one the settled sample lacked, and whether the
  // last sample stood stacked or past the frame
  let launchedAt: number | undefined
  let lastOut = false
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
      const stacked = stackedViews(boxes).length > 0
      const problems: string[] = []
      if (settled === undefined && stacked) {
        problems.push('opens with views stacked in one column')
      }
      const known = settled
      const launched =
        known !== undefined && boxes.some(box => !known.has(box.id))
      const out = stacked || height > frameHeight
      if (launched) {
        launchedAt ??= filmedMs
        if (filmedMs - launchedAt <= ARRIVAL_MAX_MS) {
          if (out) {
            lastOut = true
            arriving = Math.max(arriving, height)
            return problems
          }
          const loading = boxes.some(box => !known.has(box.id) && box.loading)
          if (loading) {
            lastOut = false
            tallest = Math.max(tallest, height)
            return problems
          }
        }
      }
      if (
        lastOut &&
        launchedAt !== undefined &&
        filmedMs - launchedAt > ARRIVAL_MAX_MS
      ) {
        problems.push(
          `a launched view still stood stacked or past the frame ${ARRIVAL_MAX_MS / 1000}s after its launch`,
        )
      }
      launchedAt = undefined
      lastOut = false
      settled = new Set(boxes.map(box => box.id))
      tallest = Math.max(tallest, height)
      return problems
    },
  }
}
