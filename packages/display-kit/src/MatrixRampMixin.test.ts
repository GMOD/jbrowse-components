import { binnedColorValues } from './MatrixRampMixin.ts'

test.each([0.2, 0.7, 0.9, 0.95])(
  'a value on the cut %d is in the bin above it',
  cut => {
    const bins = { cuts: [cut], colors: ['#fff', '#000'] }
    const values = new Float32Array([cut - 0.01, cut])
    expect([...binnedColorValues(values, bins, () => true)]).toEqual([
      0.25, 0.75,
    ])
  },
)
