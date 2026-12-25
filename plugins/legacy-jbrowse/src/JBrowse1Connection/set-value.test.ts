import setValue from './set-value.ts'

test('sets a nested value, creating intermediate objects', () => {
  const target: Record<string, unknown> = {}
  setValue(target, 'a.b.c', 1)
  expect(target).toEqual({ a: { b: { c: 1 } } })
})

test.each([
  '__proto__.polluted',
  'constructor.prototype.polluted',
  'prototype',
])('refuses the unsafe path %s and does not pollute Object.prototype', path => {
  expect(() => {
    setValue({}, path, 'ran')
  }).toThrow(/unsafe key/)
  expect(({} as Record<string, unknown>).polluted).toBeUndefined()
})
