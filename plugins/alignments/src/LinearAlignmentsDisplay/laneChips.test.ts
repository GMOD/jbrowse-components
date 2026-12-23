import { bandChipRowWidth } from '@jbrowse/display-kit/groupLabelStyle'

import { laneChipsWidth, laneHeightAction } from './laneChips.ts'

import type { AlignmentLane } from './lanes.ts'

const host = {
  canSizeGroupHeights: true,
  collapseSections: false,
  featureNoun: 'read',
  groupChipLabel: (label: string) => label,
}

function lane(label: string, rest: Partial<AlignmentLane> = {}) {
  return {
    label,
    collapsed: false,
    heightOverridePx: undefined,
    expanded: false,
    clippedBy: undefined,
    ...rest,
  } as AlignmentLane
}

test('the button restores a sized lane, shows a clipped one, and is absent otherwise', () => {
  const clipped = lane('a', { clippedBy: 'budget' })
  expect(laneHeightAction(host, clipped)?.text).toBe('Show all reads')
  expect(laneHeightAction(host, lane('a', { expanded: true }))?.text).toBe(
    'Fit to view',
  )
  expect(laneHeightAction(host, lane('a'))).toBeUndefined()
  expect(
    laneHeightAction(host, lane('a', { clippedBy: 'budget', collapsed: true })),
  ).toBeUndefined()
  expect(
    laneHeightAction({ ...host, canSizeGroupHeights: false }, clipped),
  ).toBeUndefined()
  const icon = laneHeightAction({ ...host, collapseSections: true }, clipped)
  expect(icon).toMatchObject({ text: undefined, restores: false })
})

// The first lane's band chips ride whichever lane a scroll puts topmost.
test('the width holds the first lane’s band chips beside the widest lane’s', () => {
  const lanes = [lane('a'), lane('a much longer name')]
  const width = laneChipsWidth(host, lanes, i => (i ? [] : ['Coverage']), 0)
  expect(width).toBeGreaterThan(
    bandChipRowWidth(['Coverage', 'a much longer name']),
  )
  expect(
    laneChipsWidth(host, lanes.toReversed(), i => (i ? [] : ['Coverage']), 0),
  ).toBe(width)
})

test('each button the row shows widens it', () => {
  const width = (l: AlignmentLane, hidden = 0) =>
    laneChipsWidth(host, [l], () => [], hidden)
  const plain = width(lane('a'))
  expect(width(lane('a', { clippedBy: 'budget' }))).toBeGreaterThan(plain)
  expect(width(lane('a'), 1)).toBeGreaterThan(plain)
})
