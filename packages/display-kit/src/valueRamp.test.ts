import { rampLabels } from '@jbrowse/core/ui/colorScale'
import { NO_CATEGORY_COLOR } from '@jbrowse/core/util/color'

import { valueRampOf } from './valueRamp.ts'

test("a value-less feature paints the ramp's invalid, which its key's no-value row shows", () => {
  const ramp = valueRampOf(
    { field: 'score', scale: 'linear', invalid: 'gold' },
    ['1', '', '3'],
  )
  expect(ramp.colorOf('')).toBe('gold')
  const [, gaps] = ramp.keyScales('k', 'Score')
  expect(gaps).toMatchObject({
    entries: [{ label: '(no value)', color: 'gold', missing: true }],
  })
  expect(
    valueRampOf({ field: 'score', scale: 'linear' }, ['']).colorOf(''),
  ).toBe(NO_CATEGORY_COLOR)
})

test("the key calls a ramp's ends by its names", () => {
  const [bar] = valueRampOf(
    {
      field: 'hydropathy',
      scale: 'linear',
      reverse: true,
      names: ['Hydrophilic', 'Hydrophobic'],
    },
    ['-4.5', '4.5'],
  ).keyScales('k', 'Hydropathy')
  expect(bar?.kind === 'ramp' && rampLabels(bar)).toEqual({
    minLabel: 'Hydrophilic',
    maxLabel: 'Hydrophobic',
  })
})
