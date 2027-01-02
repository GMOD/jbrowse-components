import { parseLocString } from '@jbrowse/core/util'

import { navAxisToLoc } from './afterAttach.ts'

import type { Base1DViewModel } from '@jbrowse/core/util/Base1DViewModel'

// fake assemblyManager: canonical refName is identity, only bare contig names
// are valid (so "ctgA:5000-15000" parses as a location, not an ambiguous
// refName)
const validRefNames = new Set(['ctgA', 'ctgZ'])
const assemblyManager = {
  get: () => ({
    getCanonicalRefName2: (r: string) => r,
    getRegionForRefName: (refName: string) => ({
      assemblyName: 'volvox',
      refName,
      start: 0,
      end: 50000,
    }),
  }),
  isValidRefName: (r: string) => validRefNames.has(r),
} as any

function fakeView(region: {
  refName: string
  start: number
  end: number
  reversed?: boolean
}) {
  const moveTo = jest.fn()
  const view = {
    displayedRegions: [region],
    moveTo,
  } as unknown as Base1DViewModel
  return { view, moveTo }
}

test('navigates a forward region to the right bp offsets', () => {
  const { view, moveTo } = fakeView({ refName: 'ctgA', start: 0, end: 50000 })
  navAxisToLoc(view, 'ctgA:5000-15000', 'volvox', assemblyManager)
  const { start, end } = parseLocString('ctgA:5000-15000', r =>
    validRefNames.has(r),
  )
  expect(moveTo).toHaveBeenCalledWith(
    { refName: 'ctgA', index: 0, offset: start },
    { refName: 'ctgA', index: 0, offset: end },
  )
})

test('reversed region flips offsets and keeps them ordered', () => {
  const { view, moveTo } = fakeView({
    refName: 'ctgA',
    start: 0,
    end: 50000,
    reversed: true,
  })
  navAxisToLoc(view, 'ctgA:5000-15000', 'volvox', assemblyManager)
  const { start, end } = parseLocString('ctgA:5000-15000', r =>
    validRefNames.has(r),
  )
  // reversed => offset = end - coord; lo/hi reordered ascending
  expect(moveTo).toHaveBeenCalledWith(
    { refName: 'ctgA', index: 0, offset: 50000 - end! },
    { refName: 'ctgA', index: 0, offset: 50000 - start! },
  )
})

// says so rather than just declining: the one way here is an init that restricted
// the axis with `regions` and then asked for a loc outside it, and the
// caller turns this false into a warning naming what the axis does show
test('does nothing, and reports it, when the refName is not on the axis', () => {
  const { view, moveTo } = fakeView({ refName: 'ctgA', start: 0, end: 50000 })
  expect(navAxisToLoc(view, 'ctgZ:5000-15000', 'volvox', assemblyManager)).toBe(
    false,
  )
  expect(moveTo).not.toHaveBeenCalled()
})

// "show me this chromosome" is the commonest thing an axis `loc` says, and it
// used to navigate nowhere at all — parseLocString hands back no start/end pair
// for a bare refName, which was read as "nothing to do"
test('a bare refName navigates to the whole region', () => {
  const { view, moveTo } = fakeView({
    refName: 'ctgA',
    start: 1000,
    end: 50000,
  })
  navAxisToLoc(view, 'ctgA', 'volvox', assemblyManager)
  expect(moveTo).toHaveBeenCalledWith(
    { refName: 'ctgA', index: 0, offset: 0 },
    { refName: 'ctgA', index: 0, offset: 49000 },
  )
})

// same for a range that only pins one end down ("ctgA:5000..")
test('an open-ended range runs to the region end', () => {
  const { view, moveTo } = fakeView({ refName: 'ctgA', start: 0, end: 50000 })
  navAxisToLoc(view, 'ctgA:5000..', 'volvox', assemblyManager)
  expect(moveTo).toHaveBeenCalledWith(
    { refName: 'ctgA', index: 0, offset: 4999 },
    { refName: 'ctgA', index: 0, offset: 50000 },
  )
})

test('a loc starting past the end of its sequence is refused, as the linear view refuses it', () => {
  const { view, moveTo } = fakeView({ refName: 'ctgA', start: 0, end: 50000 })
  expect(() =>
    navAxisToLoc(view, 'ctgA:60001-70000', 'volvox', assemblyManager),
  ).toThrow(
    'ctgA:60,001..70,000 is past the end of ctgA, which ends at 50,000 bp in volvox',
  )
  expect(moveTo).not.toHaveBeenCalled()
})

test('a loc starting on the base after the last one is not on the axis', () => {
  const { view, moveTo } = fakeView({ refName: 'ctgA', start: 0, end: 50000 })
  expect(
    navAxisToLoc(view, 'ctgA:50001-50100', 'volvox', assemblyManager),
  ).toBe(false)
  expect(moveTo).not.toHaveBeenCalled()
})

test.each([
  ['forward', false, 39999, 50000],
  ['reversed', true, 0, 10001],
])(
  'a loc overshooting its sequence stops at the end of it, %s',
  (_, reversed, lo, hi) => {
    const { view, moveTo } = fakeView({
      refName: 'ctgA',
      start: 0,
      end: 50000,
      reversed,
    })
    navAxisToLoc(view, 'ctgA:40000-90000', 'volvox', assemblyManager)
    expect(moveTo).toHaveBeenCalledWith(
      { refName: 'ctgA', index: 0, offset: lo },
      { refName: 'ctgA', index: 0, offset: hi },
    )
  },
)

describe('an axis showing part of a contig', () => {
  const part = { refName: 'ctgA', start: 10000, end: 20000 }

  test('clamps a loc that overlaps the part to it', () => {
    const { view, moveTo } = fakeView(part)
    navAxisToLoc(view, 'ctgA:5001-15000', 'volvox', assemblyManager)
    expect(moveTo).toHaveBeenCalledWith(
      { refName: 'ctgA', index: 0, offset: 0 },
      { refName: 'ctgA', index: 0, offset: 5000 },
    )
  })

  test('reports a loc on the rest of the contig as not on the axis', () => {
    const { view, moveTo } = fakeView(part)
    expect(
      navAxisToLoc(view, 'ctgA:30001-40000', 'volvox', assemblyManager),
    ).toBe(false)
    expect(moveTo).not.toHaveBeenCalled()
  })
})
