import { setConf } from '@jbrowse/core/configuration'

import { createDisplay } from './testEnv.ts'

// The synteny schema's plain fill is `strand`, so there is no plain fill for
// the linked view to repaint by insert size and orientation (ADR-292)
test('the linked view keeps the strand fill and a written constant', () => {
  const display = createDisplay()
  setConf(display, 'unit', 'chain')
  expect(display.colorField).toBe('strand')
  display.setColorValue('#ff0000')
  expect(display.colorField).toBeUndefined()
  expect(display.colorSetting.field).toBeUndefined()
})
