import { openingShowsResult } from './tutorial-openings.ts'

const page = (opening: string, ...sections: string[]) =>
  ['---', 'title: T', '---', '', opening, '', ...sections].join('\n')

const FIGURE = '<Figure caption="A locus." src="/img/a.png" />'

test('a figure or a video above the first section is the result', () => {
  for (const result of [FIGURE, '<Video src="/video/a.mp4" />']) {
    expect(
      openingShowsResult(
        page(`We read a locus.\n\n${result}`, '## Prerequisites\n\n- tool'),
      ),
    ).toBe(true)
  }
})

test('a figure in a section below the opening does not count', () => {
  expect(
    openingShowsResult(
      page('We read a locus.', `## Prerequisites\n\n${FIGURE}`),
    ),
  ).toBe(false)
})
