/// <reference types="jest" />

/**
 * The tour rules, for the reason screenshotSpecs.test.ts gives about its own: a
 * rule that silently matches nothing is the failure mode it was written to
 * prevent, one level up. The committed corpus is clean and should stay that way,
 * so every case here is synthetic.
 *
 * The real list is checked by check-video-specs.ts in `pnpm check-docs`, and by
 * generate-video before it films.
 */
import {
  MAX_GOAL_WORDS,
  MAX_LINES,
  captionMaxChars,
  tourEmbedsIn,
  validatePastePages,
  validateTourEmbeds,
  validateVideoEmbeds,
  validateVideoSpecs,
  videoEmbedsIn,
} from './video-spec-rules.ts'
import { LOCATION_BOX } from './videos/shared.ts'

import type { VideoSpec, VideoStep } from './video-spec-types.ts'

const PAYOFF: VideoStep = { type: 'delay', ms: 1, say: 'What the frame shows' }

// A tour the story rules accept, with the steps under test ahead of its payoff.
const spec = ({ steps = [], ...over }: Partial<VideoSpec> = {}): VideoSpec => ({
  name: 'topic/tour',
  url: '?config=x',
  description: 'A tour',
  goal: 'Watch one thing happen',
  ...over,
  steps: [...steps, PAYOFF],
})

// The same, with nothing appended, for the rules about the payoff itself.
const bare = (over: Partial<VideoSpec>): VideoSpec => ({
  ...spec(),
  steps: [],
  ...over,
})

const problems = (list: VideoSpec[], pasted: string[] = []) =>
  validateVideoSpecs(list, pasted).join('\n')

test('two specs sharing a name', () => {
  expect(problems([spec(), spec({ url: '?config=y' })])).toMatch(
    'two specs share this name',
  )
})

test('a name that is not a path under static/media', () => {
  expect(problems([spec({ name: 'Topic/Tour.mp4' })])).toMatch(
    'output path under static/media',
  )
})

test('a spec with no description', () => {
  expect(problems([spec({ description: '  ' })])).toMatch('no description')
})

test('a frame taller than a 16:9 screen', () => {
  expect(problems([spec({ viewportHeight: 1400 })])).toMatch(
    'viewportHeight 1400 is past the 1080px frame cap',
  )
  expect(problems([spec({ viewportHeight: 1080 })])).toBe('')
})

test('an odd viewport side, which the encode rounds up', () => {
  expect(problems([spec({ viewportHeight: 1045 })])).toMatch(
    'viewportHeight 1045 is odd, and the encode rounds it up to 1046',
  )
  expect(problems([spec({ viewportWidth: 1281 })])).toMatch(
    'viewportWidth 1281 is odd',
  )
})

test('the default frame is even on both sides', () => {
  expect(problems([spec()])).toBe('')
})

test('a viewport past the delivery width', () => {
  expect(problems([spec({ viewportWidth: 2560 })])).toMatch(
    'past the 1920px delivery width',
  )
})

test('a drag that names only one of its two ends', () => {
  expect(
    problems([spec({ steps: [{ type: 'drag', from: { x: 1, y: 2 } }] })]),
  ).toMatch('name only one of their two ends')
  expect(
    problems([
      spec({ steps: [{ type: 'drag', toAnchor: { loc: 'ctgA:100' } }] }),
    ]),
  ).toMatch('name only one of their two ends')
})

test('a drag with an end of each kind', () => {
  expect(
    problems([
      spec({
        steps: [
          {
            type: 'drag',
            from: { x: 1, y: 2 },
            toAnchor: { loc: 'ctgA:100', band: '#ruler' },
          },
        ],
      }),
    ]),
  ).toBe('')
})

test('a settle wait on a page that publishes no app phase', () => {
  const settle: VideoStep = { type: 'waitForAppSettled' }
  expect(problems([spec({ noSession: true, steps: [settle] })])).toMatch(
    'noSession page',
  )
  expect(
    problems([
      spec({
        noSession: true,
        steps: [{ type: 'click', selector: '#launch', opensTab: true }, settle],
      }),
    ]),
  ).toBe('')
})

test('a spec that types a config nothing pairs to a page', () => {
  const pasting = [
    spec({
      steps: [
        { type: 'type', selector: '#box', value: '{\n  "trackId": "x"\n}' },
      ],
    }),
  ]
  expect(problems(pasting)).toMatch('not in pastedTrackConfigs')
  expect(problems(pasting, ['topic/tour'])).toBe('')
})

test('a locus typed into the search box is not a pasted config', () => {
  expect(
    problems([
      spec({
        steps: [{ type: 'type', selector: '#search', value: 'chr1:100-200' }],
      }),
    ]),
  ).toBe('')
})

// ── the story a viewer follows ─────────────────────────────────────────────

test('a tour with no goal', () => {
  expect(problems([spec({ goal: ' ' })])).toMatch('no goal')
})

test('a goal too long to read before anything moves', () => {
  const goal = Array.from({ length: MAX_GOAL_WORDS + 1 }, () => 'word').join(
    ' ',
  )
  expect(problems([spec({ goal })])).toMatch(`keep it to ${MAX_GOAL_WORDS}`)
})

test('a caption line holds about 105 characters at 1920 and 80 at 1500', () => {
  expect(captionMaxChars(1920)).toBe(105)
  expect(captionMaxChars(1500)).toBe(80)
})

test('a say or goal that would wrap to a second caption line', () => {
  const line = (length: number) => 'x'.repeat(length)
  const say = (text: string): VideoStep => ({
    type: 'hover',
    selector: '#x',
    say: text,
  })
  expect(problems([spec({ steps: [say(line(105))] })])).toBe('')
  expect(problems([spec({ steps: [say(line(106))] })])).toMatch(
    'is 106 characters, past the 105 one caption line holds at width 1920',
  )
  expect(problems([spec({ goal: line(106) })])).toMatch('is 106 characters')
  expect(
    problems([spec({ viewportWidth: 1500, steps: [say(line(81))] })]),
  ).toMatch('past the 80 one caption line holds at width 1500')
})

test('more lines than one route takes', () => {
  const lines = Array.from({ length: MAX_LINES }, (_, i): VideoStep => ({
    type: 'hover',
    selector: '#x',
    say: `Line ${i}`,
  }))
  expect(problems([spec({ steps: lines })])).toMatch('split the tour')
  expect(problems([spec({ steps: lines.slice(1) })])).toBe('')
})

test('a tour whose last line goes up on a click', () => {
  expect(
    problems([
      bare({ steps: [{ type: 'click', selector: '#go', say: 'Press go' }] }),
    ]),
  ).toMatch('end on the payoff')
})

test('a payoff line held before the last action', () => {
  expect(
    problems([bare({ steps: [PAYOFF, { type: 'click', selector: '#go' }] })]),
  ).toMatch('end on the payoff')
})

test('parking the pointer after the payoff is not an action', () => {
  expect(
    problems([
      bare({ steps: [PAYOFF, { type: 'hover', selector: '#wordmark' }] }),
    ]),
  ).toBe('')
})

test('a line on a step the camera is off for', () => {
  expect(
    problems([
      spec({
        steps: [
          { type: 'waitForText', text: 'Done', cut: true, say: 'Unseen' },
        ],
      }),
    ]),
  ).toMatch('"Unseen" is on a `cut` step')
})

test('a coordinate typed into the location box', () => {
  const typed = (value: string) =>
    problems([
      spec({ steps: [{ type: 'type', selector: LOCATION_BOX, value }] }),
    ])
  expect(typed('chr6:31,980,000-32,050,000')).toMatch(
    'search a gene name, or select the span on the scale bar',
  )
  expect(typed('chr17:7,676,250')).toMatch('into the location box')
  expect(typed('C4A')).toBe('')
  // two windows side by side is the multi-region syntax, which no name spells
  expect(typed('chr9:1-100 chr22:1-100')).toBe('')
})

test('a tour whose only clicks are zoom buttons', () => {
  const zoom: VideoStep = {
    type: 'click',
    selector: '[data-testid="zoom_out"]',
  }
  expect(
    problems([
      spec({ steps: [{ type: 'hover', selector: '#ribbon' }, zoom, zoom] }),
    ]),
  ).toMatch('every click is a zoom button')
  expect(
    problems([
      spec({ steps: [{ type: 'click', text: 'Cluster rows' }, zoom] }),
    ]),
  ).toBe('')
})

// ── the doc side ───────────────────────────────────────────────────────────

const embedLine = '<Video src="/media/topic/tour.mp4" caption="A tour." />'

const embeds = (text: string) => videoEmbedsIn(text, 'tutorials/x.md')

const embedProblems = (text: string, specNames = ['topic/tour']) =>
  validateVideoEmbeds(embeds(text), specNames).join('\n')

test('a tag alone in its block', () => {
  const [embed] = embeds(`prose above\n\n${embedLine}\n\nprose below\n`)
  expect(embed).toMatchObject({
    line: 3,
    spec: 'topic/tour',
    caption: 'A tour.',
    alone: true,
  })
})

test('a tag whose block continues into prose, which stays raw', () => {
  expect(embeds(`${embedLine}\nprose directly under it\n`)[0]!.alone).toBe(
    false,
  )
})

test('two tags in one block, which render as two adjacent figures', () => {
  const found = embeds(`${embedLine}\n${embedLine}\n\n`)
  expect(found).toHaveLength(2)
  expect(found.every(embed => embed.alone)).toBe(false)
})

test('a tag at the end of the file', () => {
  expect(embeds(`${embedLine}\n`)[0]!.alone).toBe(true)
})

// The scan spans lines because the plugin's does. Walking lines saw none of
// these, and the corpus was clean only because every tag in it happens to be one
// line with no angle bracket in its caption.

test('a tag split over two lines is still found', () => {
  const found = embeds(
    '<Video src="/media/topic/tour.mp4"\n  caption="A tour." />\n',
  )
  expect(found).toHaveLength(1)
  expect(found[0]).toMatchObject({
    line: 1,
    spec: 'topic/tour',
    caption: 'A tour.',
    closed: true,
    wrapped: true,
  })
})

test('a wrapped tag is a paragraph rather than an html block', () => {
  expect(
    embedProblems('<Video src="/media/topic/tour.mp4"\n  caption="A." />\n'),
  ).toMatch('put the whole tag on one line')
})

test('an angle bracket in a caption does not hide the tag', () => {
  const found = embeds(
    '<Video src="/media/topic/tour.mp4" caption="The <DEL> allele." />\n',
  )
  expect(found).toHaveLength(1)
  // `closed` is the assertion that bites. A `[^>]` scan stops at the caption's
  // own bracket and never reaches the `/>`, which leaves the tag looking like
  // one that never closed — found, named, and reported as the wrong fault.
  expect(found[0]).toMatchObject({
    spec: 'topic/tour',
    caption: 'The <DEL> allele.',
    closed: true,
  })
})

test('a tag that never closes, which the plugin does not match at all', () => {
  const found = embeds('<Video src="/media/topic/tour.mp4" caption="A.">\n')
  expect(found).toHaveLength(1)
  expect(found[0]!.closed).toBe(false)
})

test('an unclosed tag is reported once, not as every other fault too', () => {
  const reported = embedProblems(
    '<Video src="/media/topic/tour.mp4" caption="A.">\n',
  )
  expect(reported).toMatch('never closes')
  expect(reported.split('\n')).toHaveLength(1)
})

test('a poster the tag names', () => {
  expect(
    embeds(
      '<Video src="/media/topic/tour.mp4" poster="/media/topic/cover.jpg" caption="A." />\n',
    )[0]!.poster,
  ).toBe('/media/topic/cover.jpg')
})

test('a src naming no spec, which loses the live session link', () => {
  expect(
    embedProblems('<Video src="/media/topic/gone.mp4" caption="A tour." />\n'),
  ).toMatch('no video spec is named "topic/gone"')
})

test('a src that is not a media path', () => {
  expect(
    embedProblems('<Video src="/img/topic/tour.png" caption="A tour." />\n'),
  ).toMatch('is not `/media/<spec name>.mp4`')
})

test('an embed with no caption', () => {
  expect(embedProblems('<Video src="/media/topic/tour.mp4" />\n')).toMatch(
    'no caption',
  )
})

test('a spec no doc embeds', () => {
  expect(validateVideoEmbeds([], ['topic/tour']).join('\n')).toMatch(
    'no doc embeds this tour',
  )
})

test('a clean embed', () => {
  expect(embedProblems(`${embedLine}\n`)).toBe('')
})

// ── the paste pairing ──────────────────────────────────────────────────────

const pastePairs = (doc: string) =>
  validatePastePages(embeds(`${embedLine}\n`), [
    { video: 'topic/tour', doc },
  ]).join('\n')

test('a paste pair naming the page that embeds the tour', () => {
  expect(pastePairs('tutorials/x.md')).toBe('')
})

test('a paste pair left behind on a page the tour has moved off', () => {
  expect(pastePairs('tutorials/old.md')).toMatch(
    'checks its config against tutorials/old.md, which does not embed the tour',
  )
})

// ── a tour with no clip ────────────────────────────────────────────────────

const tourProblems = (
  text: string,
  playable = true,
  videoNames: string[] = [],
) =>
  validateTourEmbeds(
    tourEmbedsIn(text, 'tutorials/x.md'),
    [{ name: 'topic/route', playable }],
    videoNames,
  )

const tourLine = '<Tour name="topic/route" caption="Sort the <DEL> rows." />'

test('a tour tag pairs up with its spec', () => {
  expect(tourProblems(`prose\n\n${tourLine}\n\nprose\n`)).toEqual([])
})

test('a tour nothing embeds, or that the app cannot play, is a problem', () => {
  expect(tourProblems('prose')).toEqual([
    'topic/route: no doc embeds this tour',
  ])
  expect(tourProblems(tourLine, false).join('\n')).toMatch('cannot play')
  expect(tourProblems(tourLine, true, ['topic/route']).join('\n')).toMatch(
    'shares this name',
  )
})

test('a tour tag with a wrong name, no caption or a neighbour', () => {
  expect(tourProblems('<Tour name="topic/gone" />\nprose')).toEqual([
    'tutorials/x.md:1: no spec in tour-specs.ts is named "topic/gone"',
    'tutorials/x.md:1: no caption',
    'tutorials/x.md:1: put the whole <Tour /> tag on its own line with a blank line under it',
    'topic/route: no doc embeds this tour',
  ])
})
