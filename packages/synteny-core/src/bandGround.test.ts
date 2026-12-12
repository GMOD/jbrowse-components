import { bandInk } from './bandGround.ts'

test('the band inks are one frozen record, parsed once', () => {
  expect(bandInk()).toBe(bandInk())
  expect(Object.isFrozen(bandInk())).toBe(true)
})
