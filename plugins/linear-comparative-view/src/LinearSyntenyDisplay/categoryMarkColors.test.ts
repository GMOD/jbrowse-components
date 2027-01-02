import { cssColorToABGR, withAbgrAlpha } from '@jbrowse/core/util/colorBits'

import { categoryMarkColors, categoryRanges } from './categoryMarkColors.ts'

const SYRI = {
  labels: ['SYN', 'DUP'],
  colors: { SYN: '#cccccc', DUP: '#00bfff' },
}
const IDENTITY = { min: 0, max: 1 }

function inputs() {
  return {
    strands: Int8Array.from([1, -1]),
    refNameDict: ['Chr4'],
    refNameIds: new Uint32Array(2),
    mateRefNameDict: ['Chr1'],
    mateRefNameIds: new Uint32Array(2),
    attributes: {
      syri: Float32Array.from([0, 1]),
      identity: Float32Array.from([0.5, 0.9]),
    },
    attributeRanges: { syri: SYRI, identity: IDENTITY },
  }
}

const attributeRanges = { syri: SYRI, identity: IDENTITY }

test('a mark takes its category color at the opacity its ribbon draws at', () => {
  const colors = categoryMarkColors(inputs(), [0, 1], {
    field: 'syri',
    attributeRanges,
    level: 0.5,
  })
  expect([...colors!]).toEqual([
    withAbgrAlpha(cssColorToABGR('#cccccc'), 128),
    withAbgrAlpha(cssColorToABGR('#00bfff'), 128),
  ])
})

test('an alignment placed twice colors both of its marks', () => {
  const colors = categoryMarkColors(inputs(), [1, 1, 0], {
    field: 'syri',
    attributeRanges,
    level: 1,
  })!
  expect(colors[0]).toBe(colors[1])
  expect(colors[2]).not.toBe(colors[0])
})

// Every alignment has a strand and an identity, so their colors would tile the
// edge and say nothing about what is out of view
test('only a category colors the marks', () => {
  for (const field of [undefined, 'strand', 'target', 'identity']) {
    expect(
      categoryMarkColors(inputs(), [0, 1], {
        field,
        attributeRanges,
        level: 1,
      }),
    ).toBeUndefined()
  }
})

test('the key gains labels and no ramp domain', () => {
  expect(categoryRanges(attributeRanges)).toEqual({ syri: SYRI })
})
