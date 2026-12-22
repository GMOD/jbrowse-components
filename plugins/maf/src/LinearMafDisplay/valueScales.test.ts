import { bandChipRowWidth } from '@jbrowse/display-kit/groupLabelStyle'

import { mafTopBands } from './mafTopBands.ts'
import { mafValueScales } from './valueScales.ts'

import type { MafValueScaleInputs } from './valueScales.ts'

function inputs(
  active: { coverage: boolean; conservation: boolean },
  overrides: Partial<MafValueScaleInputs> = {},
): MafValueScaleInputs {
  return {
    topBands: mafTopBands(
      {
        coverage: { active: active.coverage, height: 60 },
        conservation: { active: active.conservation, height: 40 },
      },
      { height: 220, floor: 20 },
    ),
    coverageDomain: [0, 30],
    coverageTicks: () => ({ items: [], yTop: 0, yBottom: 60 }),
    conservationDomain: [0, 1],
    scaleType: 'linear',
    symlogConstant: 1,
    guide: { caption: 'Depth', grid: false, showAxis: true },
    chips: [],
    ...overrides,
  }
}

test('coverage scales over its depth, conservation over its identities in percent', () => {
  const [coverage, conservation] = mafValueScales(
    inputs({ coverage: true, conservation: true }),
  )
  expect(coverage).toMatchObject({
    domain: [0, 30],
    scaleType: 'linear',
    height: 60,
    caption: 'Depth',
    bandTops: [0],
  })
  expect(conservation).toMatchObject({
    domain: [0, 100],
    scaleType: 'linear',
    height: 40,
    bandTops: [60],
  })
})

test.each([
  [
    [0, 1],
    [0, 100],
    ['100%', '50%', '0%'],
  ],
  [
    [0.95, 1],
    [95, 100],
    ['100%', '97.5%', '95%'],
  ],
  [
    [0.57, 0.995],
    [57, 99.5],
    ['99.5%', '78.25%', '57%'],
  ],
  [[1, 1], [100, 100], ['100%']],
] as [[number, number], [number, number], string[]][])(
  'the conservation axis over %j reads %j, labelled %j',
  (conservationDomain, domain, labels) => {
    const [axis] = mafValueScales(
      inputs({ coverage: false, conservation: true }, { conservationDomain }),
    )
    const { items, yBottom } = axis!.ticks!
    expect(axis!.domain).toEqual(domain)
    expect(items.map(t => t.label)).toEqual(labels)
    expect(items.at(-1)!.y).toBe(yBottom)
  },
)

test('a band the display is not drawing contributes no scale', () => {
  expect(
    mafValueScales(inputs({ coverage: false, conservation: true })),
  ).toHaveLength(1)
  expect(
    mafValueScales(inputs({ coverage: true, conservation: false })),
  ).toHaveLength(1)
})

test('coverage waits for its depth domain', () => {
  expect(
    mafValueScales(
      inputs(
        { coverage: true, conservation: false },
        { coverageDomain: undefined },
      ),
    ),
  ).toEqual([])
})

test('a band drawn at no height lays out no ticks', () => {
  const coverageTicks = jest.fn(() => undefined)
  mafValueScales(
    inputs({ coverage: false, conservation: true }, { coverageTicks }),
  )
  expect(coverageTicks).not.toHaveBeenCalled()
})

test('each axis stands past its band chip', () => {
  const [coverage, conservation] = mafValueScales(
    inputs(
      { coverage: true, conservation: true },
      { chips: [{ band: 'coverage', text: 'Coverage' }] },
    ),
  )
  expect(coverage?.left).toBe(bandChipRowWidth(['Coverage']))
  expect(conservation?.left).toBe(0)
})
