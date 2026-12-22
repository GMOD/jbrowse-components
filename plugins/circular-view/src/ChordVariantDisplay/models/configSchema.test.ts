import PluginManager from '@jbrowse/core/PluginManager'
import { readConfObject } from '@jbrowse/core/configuration'

import configSchemaF from './configSchema.ts'

test('a v4 strokeColor lands on encoding.color, and its renderer hover colors drop', () => {
  const conf = configSchemaF(new PluginManager()).create({
    type: 'ChordVariantDisplay',
    displayId: 'sv-ChordVariantDisplay',
    strokeColor: 'red',
    renderer: { strokeColorHover: 'blue', strokeColorSelected: 'green' },
  })
  expect(readConfObject(conf, ['encoding', 'color', 'value'])).toBe('red')
})

test('a bare value is refused by what the display takes', () => {
  expect(() =>
    configSchemaF(new PluginManager()).create('red' as never),
  ).toThrow(/ChordVariantDisplay takes .*, not "red"/)
})
