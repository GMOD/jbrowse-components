import { openingShowsResult } from './tutorial-openings.ts'

const page = (opening: string, ...sections: string[]) =>
  ['---', 'title: T', '---', '', opening, '', ...sections].join('\n')

const FIGURE = '<Figure caption="A locus." src="/img/a.png" />'

test('a figure or a video above the first section is the result', () => {
  expect(openingShowsResult(page(`We read a locus.\n\n${FIGURE}`))).toBe(true)
  expect(openingShowsResult(page('<Video src="/video/a.mp4" />'))).toBe(true)
})

test('a figure in a section below the opening does not count', () => {
  expect(
    openingShowsResult(
      page('We read a locus.', `## Prerequisites\n\n${FIGURE}`),
    ),
  ).toBe(false)
})

test('a page with no section is all opening', () => {
  expect(openingShowsResult(page('We read a locus.'))).toBe(false)
  expect(openingShowsResult(page(FIGURE))).toBe(true)
})
