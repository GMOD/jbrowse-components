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
    },
    ['-4.5', '4.5'],
  ).keyScales('k', 'Hydropathy', ['Hydrophilic', 'Hydrophobic'])
  expect(bar?.kind === 'ramp' && rampLabels(bar)).toEqual({
    minLabel: 'Hydrophilic',
    maxLabel: 'Hydrophobic',
  })
})

test('a log ramp over a 0 and values below 1 reads the positive values, so they paint apart', () => {
  const ramp = valueRampOf({ field: 'score', scale: 'log' }, [
    '0',
    '0.2',
    '0.5',
  ])
  expect(ramp.colorOf('0.2')).not.toBe(ramp.colorOf('0.5'))
  expect(ramp.colorOf('0')).toBe(ramp.colorOf('0.2'))
  const [bar] = ramp.keyScales('k', 'Score')
  expect(bar?.kind === 'ramp' && rampLabels(bar)).toEqual({
    minLabel: '0.2',
    maxLabel: '0.5',
  })
})

test('a symlog ramp keeps the 0 its values hold', () => {
  const [bar] = valueRampOf({ field: 'score', scale: 'symlog' }, [
    '0',
    '0.2',
    '0.5',
  ]).keyScales('k', 'Score')
  expect(bar?.kind === 'ramp' && bar.domain).toEqual([0, 0.5])
})
