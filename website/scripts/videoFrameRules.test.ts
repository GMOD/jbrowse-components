/// <reference types="jest" />

/**
 * The frame decisions a filming run fails a tour on. The run measures in a
 * browser and decides here, so every case is a synthetic measurement.
 */
import {
  ARRIVAL_MAX_MS,
  BLANK_MAX_PX,
  DIALOG_BLANK_MAX_PX,
  blankUnder,
  captionOverViews,
  filledHeight,
  frameProblems,
  stackedViews,
  suggestedHeight,
  viewSamples,
} from './video-frame-rules.ts'

import type { ContentHeights, ViewBox } from './video-frame-rules.ts'

const frame = { width: 1920, height: 600 }

// a tour that opens and ends on its tallest state unless told otherwise
const content = (over: Partial<ContentHeights> = {}): ContentHeights => {
  const tallest = over.tallest ?? 500
  return {
    first: tallest,
    last: tallest,
    tallest,
    drawer: 0,
    overlay: 0,
    overlayIsDialog: false,
    arriving: 0,
    dialogScroll: 0,
    ...over,
  }
}

test('a frame the tallest state plus the caption strip fills passes', () => {
  expect(frameProblems(frame, content({ tallest: 500 }))).toEqual([])
  expect(
    frameProblems(frame, content({ tallest: 600 - BLANK_MAX_PX })),
  ).toEqual([])
})

test('more blank than the caption strip and its slack fails', () => {
  const [problem] = frameProblems(frame, content({ tallest: 459 }))
  expect(problem).toMatch('141px of page background')
  expect(problem).toMatch('past the 140px allowed')
  expect(problem).toMatch('set viewportHeight to 560')
})

test('a dialog as tall as the frame allows, kept off the caption strip, passes', () => {
  // the paper stops at the strip and its 32px margin
  expect(
    frameProblems(
      frame,
      content({ tallest: 222, overlay: 600 - 132, overlayIsDialog: true }),
    ),
  ).toEqual([])
})

test('an open dialog or menu counts as filled', () => {
  const short = content({ tallest: 222 })
  expect(blankUnder(frame, short)).toBe(378)
  expect(frameProblems(frame, { ...short, overlay: 580 })).toEqual([])
  expect(filledHeight(frame, { ...short, overlay: 580 })).toBe(580)
})

test('a drawer counts as filled, up to the frame', () => {
  expect(filledHeight(frame, content({ tallest: 200, drawer: 2000 }))).toBe(600)
  expect(frameProblems(frame, content({ tallest: 200, drawer: 520 }))).toEqual(
    [],
  )
})

test('a launched view arriving under its source is held to nothing', () => {
  expect(
    frameProblems(frame, content({ tallest: 480, arriving: 1400 })),
  ).toEqual([])
})

test('a tour that ends with no view, settled or not, is not judged blank', () => {
  expect(
    frameProblems(frame, content({ tallest: 0, last: 0, arriving: 1400 })),
  ).toEqual([])
})

test('views taller than the frame fail, as cut off', () => {
  const [problem] = frameProblems(frame, content({ tallest: 640 }))
  expect(problem).toMatch('40px of app below the 600px frame')
  expect(problem).toMatch('set viewportHeight to 740')
})

test('a fix past the 1080px cap says to shorten the views', () => {
  expect(frameProblems(frame, content({ tallest: 1100 }))[0]).toMatch(
    'the views need 1200px, taller than the 1080px cap allows, so shorten them',
  )
})

// Where a centred dialog's paper ends in a frame: the overlay pads the
// container by the 100px strip, and MUI keeps the paper 32px off its edges and
// no taller than what is left.
const dialogBottom = (height: number, paper: number) =>
  Math.round((height - 100 + Math.min(paper, height - 164)) / 2)

test('a frame a centred dialog filled is lowered by twice the excess blank, to 136px under it', () => {
  // ui/add_genome's 458px dialog over 224px of app: 181px under it at 720
  const atHeight = (height: number) =>
    content({
      tallest: 224,
      overlay: dialogBottom(height, 458),
      overlayIsDialog: true,
    })
  const [problem] = frameProblems({ width: 1920, height: 720 }, atHeight(720))
  expect(problem).toMatch('181px of page background')
  expect(problem).toMatch('past the 172px allowed under a centred dialog')
  // 45 past the 136 the advice aims for: a 90px cut raises the paper by 45,
  // and leaves it 8px to grow by before it scrolls
  expect(problem).toMatch('set viewportHeight to 630, since the open dialog')
  expect(blankUnder({ width: 1920, height: 630 }, atHeight(630))).toBe(136)
  expect(frameProblems({ width: 1920, height: 630 }, atHeight(630))).toEqual([])
  // and the same dialog 8px taller on the next run still fits it
  const grown = content({
    tallest: 224,
    overlay: dialogBottom(630, 466),
    overlayIsDialog: true,
  })
  expect(blankUnder({ width: 1920, height: 630 }, grown)).toBe(132)
  expect(frameProblems({ width: 1920, height: 630 }, grown)).toEqual([])
  const frame860 = { width: 1920, height: 860 }
  expect(
    frameProblems(
      frame860,
      content({ tallest: 300, overlay: 680, overlayIsDialog: true }),
    )[0],
  ).toMatch('set viewportHeight to 772, since the open dialog')
  // a menu stays by its anchor, so it takes the plain cut
  expect(
    frameProblems(frame860, content({ tallest: 300, overlay: 700 }))[0],
  ).toMatch('set viewportHeight to 800')
  // and the cut stops where the views need the frame
  expect(
    frameProblems(
      frame860,
      content({ tallest: 620, overlay: 650, overlayIsDialog: true }),
    )[0],
  ).toMatch('set viewportHeight to 720')
})

test('a centred dialog filling the frame may leave 172px under it, a view, drawer or menu 140', () => {
  const frame640 = { width: 1920, height: 640 }
  // ui/add_genome at 640: the paper whole and 141px off the foot
  const dialog = content({
    tallest: 224,
    overlay: dialogBottom(640, 458),
    overlayIsDialog: true,
  })
  expect(blankUnder(frame640, dialog)).toBe(141)
  expect(frameProblems(frame640, dialog)).toEqual([])
  expect(
    frameProblems(frame640, { ...dialog, overlay: 640 - DIALOG_BLANK_MAX_PX }),
  ).toEqual([])
  expect(
    frameProblems(frame640, {
      ...dialog,
      overlay: 640 - DIALOG_BLANK_MAX_PX - 1,
    })[0],
  ).toMatch('173px of page background under the tallest state, past the 172px')
  // the same paper as a menu's
  expect(
    frameProblems(frame640, { ...dialog, overlayIsDialog: false })[0],
  ).toMatch(
    '141px of page background under the tallest state, past the 140px allowed;',
  )
  // and a dialog that stops above the views leaves the views' allowance
  const [views] = frameProblems(
    frame640,
    content({ tallest: 499, overlay: 400, overlayIsDialog: true }),
  )
  expect(views).toMatch('past the 140px allowed; set viewportHeight to 600')
})

test('a dialog that scrolls inside its paper fails, with a frame that holds it whole and room to grow', () => {
  // ui/add_genome's 458px dialog at 558: its paper capped at 394
  const squeezed = content({
    tallest: 224,
    overlay: dialogBottom(558, 458),
    overlayIsDialog: true,
    dialogScroll: 458 - (558 - 164),
  })
  // filled to the paper's cap, so nothing reads as blank
  expect(blankUnder({ width: 1920, height: 558 }, squeezed)).toBe(132)
  expect(frameProblems({ width: 1920, height: 558 }, squeezed)).toEqual([
    'the dialog scrolls 64px inside its paper; raise viewportHeight by at least 72 (to 630); if a taller frame leaves the same overflow, the dialog is sized to the window: fix the dialog',
  ])
  // an odd overflow is raised to an even frame
  expect(
    frameProblems(
      { width: 1920, height: 558 },
      { ...squeezed, dialogScroll: 63 },
    )[0],
  ).toMatch('raise viewportHeight by at least 72 (to 630)')
  // a pixel is the rounding of the paper's box, not a scroll
  expect(
    frameProblems(
      { width: 1920, height: 558 },
      { ...squeezed, dialogScroll: 1 },
    ),
  ).toEqual([])
  // and one past the cap says so
  expect(
    frameProblems(
      { width: 1920, height: 1000 },
      content({
        tallest: 300,
        overlay: 868,
        overlayIsDialog: true,
        dialogScroll: 120,
      }),
    )[0],
  ).toMatch(
    'it needs a 1128px frame, taller than the 1080px cap allows, so shorten it',
  )
})

test('views ending under 70px above the frame foot leave the caption on their last rows', () => {
  expect(captionOverViews(frame, content({ tallest: 540 }))).toBe(60)
  expect(captionOverViews(frame, content({ tallest: 530 }))).toBeUndefined()
  // cut off fails on its own, and no settled view has no rows
  expect(captionOverViews(frame, content({ tallest: 640 }))).toBeUndefined()
  expect(captionOverViews(frame, content({ tallest: 0 }))).toBeUndefined()
  // and it is not a failure
  expect(frameProblems(frame, content({ tallest: 540 }))).toEqual([])
})

test('the caption and the blank are judged against the last frame too, settled or not', () => {
  // a tour that ends on a launched view that never settled: its last frame is
  // the payoff and the poster
  expect(captionOverViews(frame, content({ tallest: 0, last: 560 }))).toBe(40)
  expect(captionOverViews(frame, content({ tallest: 500, last: 560 }))).toBe(40)
  expect(frameProblems(frame, content({ tallest: 0, last: 400 }))[0]).toMatch(
    '200px of page background',
  )
})

test('a drawer that runs past a dialog beside it takes the views allowance', () => {
  // the drawer runs to the frame, so the dialog is not what fills it
  expect(
    frameProblems(
      { width: 1920, height: 800 },
      content({
        tallest: 300,
        drawer: 900,
        overlay: 500,
        overlayIsDialog: true,
      }),
    ),
  ).toEqual([])
  // a dialog lower than a short drawer fills the frame, and is advised as one
  expect(
    frameProblems(
      { width: 1920, height: 800 },
      content({
        tallest: 300,
        drawer: 400,
        overlay: 600,
        overlayIsDialog: true,
      }),
    )[0],
  ).toMatch(
    'past the 172px allowed under a centred dialog; set viewportHeight to 672',
  )
})

test('a dialog level with the views is held to the views allowance, and its advice keeps the paper whole', () => {
  // the paper is 2 * 600 - 760 + 100 = 540px: at 700 its 536px cap would
  // squeeze it, so the advice stops where it has 8px to grow
  const [problem] = frameProblems(
    { width: 1920, height: 760 },
    content({ tallest: 600, overlay: 600, overlayIsDialog: true }),
  )
  expect(problem).toMatch('160px of page background')
  expect(problem).toMatch(
    'past the 140px allowed; set viewportHeight to 712, since the open dialog',
  )
  // and a dialog well above the views takes the views' advice
  expect(
    frameProblems(
      { width: 1920, height: 760 },
      content({ tallest: 600, overlay: 400, overlayIsDialog: true }),
    )[0],
  ).toMatch('past the 140px allowed; set viewportHeight to 700')
})

test('views cut off with a dialog squeezed too are advised a frame that holds both', () => {
  // views of 600 in a 500 frame, and a 538px dialog scrolling 202px in its
  // 336px paper: 700 would fix the views and still squeeze the dialog
  expect(
    frameProblems(
      { width: 1920, height: 500 },
      content({
        tallest: 600,
        overlay: 500 - 132,
        overlayIsDialog: true,
        dialogScroll: 202,
      }),
    )[0],
  ).toMatch(
    '100px of app below the 500px frame at its tallest; set viewportHeight to 710',
  )
})

test('a dialog squeezed near the cap is advised the cap when that holds it', () => {
  expect(
    frameProblems(
      { width: 1920, height: 1076 },
      content({
        tallest: 300,
        overlay: 1076 - 132,
        overlayIsDialog: true,
        dialogScroll: 2,
      }),
    )[0],
  ).toMatch('raise viewportHeight by at least 4 (to 1080)')
})

test('a suggested height is even', () => {
  expect(suggestedHeight(483)).toBe(584)
  expect(suggestedHeight(484)).toBe(584)
})

const box = (
  left: number,
  right: number,
  top: number,
  bottom: number,
  id = `${left},${top}`,
) => ({ id, left, right, top, bottom }) satisfies ViewBox

test('one view is not a stack', () => {
  expect(stackedViews([])).toEqual([])
  expect(stackedViews([box(0, 1920, 50, 500)])).toEqual([])
})

test('two views one above the other are a stack', () => {
  expect(
    stackedViews([box(0, 1920, 50, 500, 'a'), box(0, 1920, 510, 900, 'b')]),
  ).toEqual(['a', 'b'])
})

test('a view scrolled out of the frame is still in the stack', () => {
  expect(
    stackedViews([box(0, 1920, -600, -10, 'a'), box(0, 1920, 0, 500, 'b')]),
  ).toEqual(['a', 'b'])
})

test('side-by-side panes are not a stack', () => {
  expect(stackedViews([box(0, 960, 50, 900), box(962, 1920, 50, 900)])).toEqual(
    [],
  )
  // a shared border is not a shared column
  expect(stackedViews([box(0, 962, 50, 900), box(958, 1920, 50, 900)])).toEqual(
    [],
  )
})

test('a pane split under one of two side-by-side panes is a stack of the two', () => {
  expect(
    stackedViews([
      box(0, 960, 50, 900, 'left'),
      box(962, 1920, 50, 470, 'upper'),
      box(962, 1920, 480, 900, 'lower'),
    ]),
  ).toEqual(['upper', 'lower'])
})

test('a view with no box does not count', () => {
  expect(stackedViews([box(0, 1920, 50, 900), box(0, 0, 0, 0)])).toEqual([])
})

// sampled in a 960px frame
const alone = [box(0, 1920, 50, 500, 'genome')]
const launched = [...alone, box(0, 1920, 510, 1400, 'launched')]
const LAUNCHED_VIEW_PAST_BOUND =
  'a launched view still stood stacked or past the frame 8s after its launch'

test('a launched view arriving under its source is kept out of tallest', () => {
  const views = viewSamples(960)
  expect(views.add(alone, 500, 0)).toEqual([])
  expect(views.add(launched, 1400, 3000)).toEqual([])
  expect(views.add([box(0, 1920, 50, 900, 'launched')], 900, 6000)).toEqual([])
  expect(views.tallest).toBe(900)
  expect(views.arriving).toBe(1400)
})

test('a launched view arriving beside its source past the frame is kept out of tallest until shortened', () => {
  const views = viewSamples(960)
  const beside = (bottom: number) => [
    box(0, 960, 50, 500, 'genome'),
    box(962, 1920, 50, bottom, 'protein'),
  ]
  expect(views.add(alone, 500, 0)).toEqual([])
  expect(views.add(beside(1259), 1259, 2000)).toEqual([])
  expect(views.add(beside(880), 880, 5000)).toEqual([])
  expect(views.tallest).toBe(880)
  expect(views.arriving).toBe(1259)
})

test('a launched view that arrives inside the frame and beside its source counts at once', () => {
  const views = viewSamples(960)
  views.add(alone, 500, 0)
  views.add(
    [box(0, 960, 50, 500, 'genome'), box(962, 1920, 50, 700, 'protein')],
    700,
    2000,
  )
  expect(views.tallest).toBe(700)
  expect(views.arriving).toBe(0)
})

test('a launched view that loads short beside its source, then grows past the frame, is still arriving', () => {
  // proteins/annotation_1d: the 1D view opens beside the genome view before
  // its tracks load, grows past the frame, and the tour drags it shorter
  const views = viewSamples(1080)
  const beside = (bottom: number, loading = false) => [
    box(0, 960, 50, 272, 'genome'),
    { ...box(962, 1920, 50, bottom, 'protein'), loading },
  ]
  expect(views.add([box(0, 1920, 50, 272, 'genome')], 272, 0)).toEqual([])
  expect(views.add(beside(600, true), 600, 1000)).toEqual([])
  expect(views.add(beside(1215), 1215, 3000)).toEqual([])
  expect(views.add(beside(935), 935, 6000)).toEqual([])
  expect(views.tallest).toBe(935)
  expect(views.arriving).toBe(1215)
})

test('a launched view that arrives painted inside the frame settles, so a later step growing it past the frame is cut off', () => {
  const views = viewSamples(1080)
  const beside = (bottom: number) => [
    box(0, 960, 50, 400, 'a'),
    box(962, 1920, 50, bottom, 'b'),
  ]
  views.add([box(0, 1920, 50, 400, 'a')], 400, 0)
  views.add(beside(700), 700, 1000)
  // an added track, then collapsed
  views.add(beside(1300), 1300, 3000)
  views.add(beside(900), 900, 8000)
  expect(views.tallest).toBe(1300)
  expect(views.arriving).toBe(0)
})

test('a launched view that stood out for a beat, then loaded inside the frame past its bound, settles unflagged', () => {
  const views = viewSamples(1080)
  const a = box(0, 1920, 50, 400, 'a')
  const b = (loading: boolean) => ({
    ...box(0, 1920, 410, 1000, 'b'),
    loading,
  })
  views.add([a], 400, 0)
  views.add([a, b(true)], 1000, 1000)
  views.add(
    [
      { ...box(0, 960, 50, 400, 'a') },
      { ...box(962, 1920, 50, 700, 'b'), loading: true },
    ],
    700,
    2000,
  )
  expect(
    views.add(
      [box(0, 960, 50, 400, 'a'), box(962, 1920, 50, 700, 'b')],
      700,
      2000 + ARRIVAL_MAX_MS,
    ),
  ).toEqual([])
  expect(views.tallest).toBe(700)
})

test('a launched view still loading past its bound settles', () => {
  const views = viewSamples(1080)
  const beside = (bottom: number) => [
    box(0, 960, 50, 400, 'a'),
    { ...box(962, 1920, 50, bottom, 'b'), loading: true },
  ]
  views.add([box(0, 1920, 50, 400, 'a')], 400, 0)
  views.add(beside(700), 700, 1000)
  expect(views.add(beside(1400), 1400, 2000 + ARRIVAL_MAX_MS)).toEqual([])
  expect(views.tallest).toBe(1400)
  expect(views.arriving).toBe(0)
})

test('the arrival is timed from the launch, not from when the view first stood past the frame', () => {
  const views = viewSamples(1080)
  const beside = (bottom: number) => [
    box(0, 960, 50, 400, 'a'),
    { ...box(962, 1920, 50, bottom, 'b'), loading: true },
  ]
  views.add([box(0, 1920, 50, 400, 'a')], 400, 0)
  views.add(beside(700), 700, 1000)
  views.add(beside(1400), 1400, 8900)
  expect(views.arriving).toBe(1400)
  expect(views.add(beside(1400), 1400, 9500)).toEqual([
    LAUNCHED_VIEW_PAST_BOUND,
  ])
  expect(views.tallest).toBe(1400)
})

test('once a launched view settles, a later state past the frame counts toward tallest', () => {
  const views = viewSamples(960)
  views.add(alone, 500, 0)
  views.add(launched, 1400, 1000)
  views.add([box(0, 1920, 50, 900, 'launched')], 900, 2000)
  views.add([box(0, 1920, 50, 1100, 'launched')], 1100, 3000)
  expect(views.tallest).toBe(1100)
})

test('a stack of views that were all already there counts toward tallest', () => {
  const views = viewSamples(960)
  const sideBySide = [box(0, 960, 50, 500, 'a'), box(962, 1920, 50, 500, 'b')]
  const restacked = [box(0, 1920, 50, 500, 'a'), box(0, 1920, 510, 960, 'b')]
  expect(views.add(sideBySide, 500, 0)).toEqual([])
  expect(views.add(restacked, 960, 2000)).toEqual([])
  expect(views.tallest).toBe(960)
  expect(views.arriving).toBe(0)
})

test('a session that opens stacked is confusing, and settles', () => {
  const views = viewSamples(960)
  expect(views.add(launched, 1400, 0)).toEqual([
    'opens with views stacked in one column',
  ])
  expect(views.add(launched, 1400, 2000)).toEqual([])
  expect(views.tallest).toBe(1400)
  expect(views.arriving).toBe(0)
})

test('an arrival that stays on camera past its bound is confusing, once, and settles', () => {
  const views = viewSamples(960)
  views.add(alone, 500, 0)
  expect(views.add(launched, 1400, 1000)).toEqual([])
  expect(views.add(launched, 1400, 1000 + ARRIVAL_MAX_MS)).toEqual([])
  expect(views.tallest).toBe(500)
  expect(views.add(launched, 1400, 2000 + ARRIVAL_MAX_MS)).toEqual([
    LAUNCHED_VIEW_PAST_BOUND,
  ])
  expect(views.tallest).toBe(1400)
  expect(views.add(launched, 1400, 9000 + ARRIVAL_MAX_MS)).toEqual([])
})

test('an arrival timed past its bound at the sample that settles it is confusing', () => {
  const views = viewSamples(960)
  views.add(alone, 500, 0)
  views.add(launched, 1400, 1000)
  expect(views.add(alone, 500, 2000 + ARRIVAL_MAX_MS)).toEqual([
    LAUNCHED_VIEW_PAST_BOUND,
  ])
  // and the next launch is timed afresh
  expect(views.add(launched, 1400, 3000 + ARRIVAL_MAX_MS)).toEqual([])
  expect(views.add(alone, 500, 4000 + ARRIVAL_MAX_MS)).toEqual([])
})

test('a launched view still arriving when the tour ends is held to the frame', () => {
  // the reviewer's P1b: a 712px source view, the launched view under it, then
  // alone at 1000px in an 812px frame, and the tour ends inside the 8s
  const views = viewSamples(812)
  views.add([box(0, 1920, 50, 712, 'maf')], 712, 0)
  views.add(
    [box(0, 1920, 50, 712, 'maf'), box(0, 1920, 720, 1400, 'syn')],
    1400,
    1000,
  )
  views.add([box(0, 1920, 50, 1000, 'syn')], 1000, 4000)
  expect(views.add([box(0, 1920, 50, 1000, 'syn')], 1000, 7500)).toEqual([])
  expect(views.tallest).toBe(712)
  const ended = content({
    first: 712,
    last: 1000,
    tallest: views.tallest,
    arriving: views.arriving,
  })
  expect(frameProblems({ width: 1920, height: 812 }, ended)).toEqual([
    '188px of app below the 812px frame at its tallest; the views need 1100px, taller than the 1080px cap allows, so shorten them',
  ])
  // the same payoff inside the frame passes, and its height is what is filled
  const fits = { ...ended, last: 700 }
  expect(frameProblems({ width: 1920, height: 812 }, fits)).toEqual([])
  expect(filledHeight({ width: 1920, height: 812 }, fits)).toBe(712)
  expect(
    filledHeight({ width: 1920, height: 812 }, { ...ended, last: 760 }),
  ).toBe(760)
})
