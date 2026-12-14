import { menuSubItems } from '@jbrowse/display-test-utils'

import { createTestEnvironment } from './testEnv.ts'

import type { MenuItem } from '@jbrowse/core/ui'

function colorByRows(display: { trackMenuItems: () => MenuItem[] }) {
  return menuSubItems(display.trackMenuItems(), 'Color by')
}

const labelOf = (item: MenuItem) => ('label' in item ? item.label : '---')

test('a constant cell color ticks Solid color..., and Genotype clears it', () => {
  const { display } = createTestEnvironment().createDisplay()
  const ticked = () =>
    colorByRows(display)
      .filter(item => item.type === 'radio' && item.checked)
      .map(labelOf)
  expect(ticked()).toEqual(['Genotype'])
  display.applyPlot({ encoding: { color: { value: '#ff0000' } } })
  expect(ticked()).toEqual(['Solid color...'])
  const genotype = colorByRows(display).find(
    item => labelOf(item) === 'Genotype',
  ) as { onClick: () => void }
  genotype.onClick()
  expect(ticked()).toEqual(['Genotype'])
  expect(display.colorSetting.value).toBeUndefined()
})

test('a preset field ticks its own row alone, and another field ticks Field...', () => {
  const { display } = createTestEnvironment().createDisplay()
  const ticked = () =>
    colorByRows(display)
      .filter(item => item.type === 'radio' && item.checked)
      .map(labelOf)
  display.colorByField('impact')
  expect(ticked()).toEqual([expect.stringMatching(/^Consequence impact/)])
  display.colorByField('svType')
  expect(ticked()).toEqual([expect.stringMatching(/^SV type/)])
  display.colorByField('INFO.AF')
  expect(ticked()).toEqual(['Field...'])
})
