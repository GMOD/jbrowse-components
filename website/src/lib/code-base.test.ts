import { CODE_BASE, liveHref } from './code-base.ts'

test('a short link keeps its query', () => {
  expect(liveHref('?config=a.json')).toBe(`${CODE_BASE}?config=a.json`)
})

test('a link too long to request carries its params in the fragment', () => {
  const ref = `?config=a.json&session=spec-${'x'.repeat(8000)}`
  expect(liveHref(ref)).toBe(`${CODE_BASE}#${ref.slice(1)}`)
})
