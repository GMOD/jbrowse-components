import { alignmentsColorEncoding } from '../shared/alignmentsColor.ts'
import { colorSettingOf } from '../shared/colorSetting.fixture.ts'
import { bakedColorScale } from './bakedColorScale.ts'

const nmLinear = alignmentsColorEncoding(
  colorSettingOf({ field: 'NM', scale: { type: 'linear' } }),
)

test('a linear tag ramp whose every read holds one value paints its low end, as core ramps do', () => {
  const flat = bakedColorScale('NM', nmLinear, undefined, [0, 0])
  const spread = bakedColorScale('NM', nmLinear, undefined, [0, 10])
  expect(flat.color('0')).toBe(spread.color('0'))
  expect(flat.color('0')).not.toBe(spread.color('5'))
})

test('a linear tag ramp leaves a read with no number to the plain fill', () => {
  const scale = bakedColorScale('NM', nmLinear, undefined, [0, 10])
  expect(['', 'NaN', 'Infinity', 'x'].map(v => scale.color(v))).toEqual([
    undefined,
    undefined,
    undefined,
    undefined,
  ])
})
