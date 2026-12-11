import { withPageErrors } from './pageErrors.ts'

test('a wait that failed carries what the page logged', () => {
  const error = withPageErrors(new Error('the session never reached it.'), [
    'Error: Could not resolve identifier "[object Object]"',
  ])
  expect((error as Error).message).toBe(
    'the session never reached it. The page logged 1 error(s): "Error: Could not resolve identifier "[object Object]"".',
  )
})

test('only the first few errors are quoted, each cut short', () => {
  const error = withPageErrors(new Error('failed.'), [
    'a'.repeat(400),
    'b',
    'c',
    'd',
  ])
  expect((error as Error).message).toBe(
    `failed. The page logged 4 error(s), the first 3: "${'a'.repeat(300)}"; "b"; "c".`,
  )
})

test('a page that logged nothing leaves the error as it was', () => {
  const original = new Error('failed.')
  expect(withPageErrors(original, [])).toBe(original)
})

test('a thrown value that is not an Error passes through', () => {
  expect(withPageErrors('boom', ['x'])).toBe('boom')
})
