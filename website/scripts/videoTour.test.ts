import { RUBBERBAND } from './screenshot-spec-types.ts'
import { tourOf } from './video-tour.ts'

import type { VideoSpec } from './video-spec-types.ts'

const spec = (steps: VideoSpec['steps']): VideoSpec => ({
  name: 'ui/example',
  url: '?config=test_data/volvox/config.json',
  goal: 'Highlight a span',
  description: 'An example',
  steps,
})

test('a tour keeps the steps a reader takes and drops what the camera needs', () => {
  expect(
    tourOf(
      spec([
        { type: 'hover', selector: '[aria-label="JBrowse"]', hold: 0 },
        { type: 'delay', ms: 1800 },
        {
          type: 'drag',
          fromAnchor: { loc: 'ctgA:100', band: RUBBERBAND },
          toAnchor: { loc: 'ctgA:200', band: RUBBERBAND },
          say: 'Select a span',
          hold: 600,
        },
        { type: 'waitForText', text: 'Highlight region' },
        { type: 'click', text: 'Highlight region', hold: 1800 },
        { type: 'delay', ms: 3000, say: 'The span is highlighted' },
      ]),
    ),
  ).toEqual({
    goal: 'Highlight a span',
    steps: [
      {
        type: 'drag',
        fromAnchor: { loc: 'ctgA:100', band: RUBBERBAND },
        toAnchor: { loc: 'ctgA:200', band: RUBBERBAND },
        say: 'Select a span',
      },
      { type: 'click', text: 'Highlight region' },
    ],
    done: 'The span is highlighted',
  })
})

test('a line said over a wait goes to the step after it', () => {
  expect(
    tourOf(
      spec([
        { type: 'delay', ms: 100, say: 'Open the menu' },
        { type: 'click', text: 'File' },
      ]),
    )?.steps,
  ).toEqual([{ type: 'click', text: 'File', say: 'Open the menu' }])
})

test('a tour with a step the app cannot ring is no tour', () => {
  expect(
    tourOf(
      spec([
        { type: 'click', text: 'File' },
        { type: 'click', anchor: { trackId: 'genes', feature: 'PTEN' } },
      ]),
    ),
  ).toBeUndefined()
  expect(
    tourOf(spec([{ type: 'click', from: { x: 10, y: 10 } }])),
  ).toBeUndefined()
})

test('a puppeteer text selector crosses as a selector and its text', () => {
  expect(
    tourOf(
      spec([
        { type: 'click', selector: 'button::-p-text(Run clustering)' },
        { type: 'click', selector: '::-p-text(Open)' },
      ]),
    )?.steps,
  ).toEqual([
    { type: 'click', selector: 'button', text: 'Run clustering' },
    { type: 'click', text: 'Open' },
  ])
  expect(
    tourOf(spec([{ type: 'click', selector: '::-p-aria(Close)' }])),
  ).toBeUndefined()
})
