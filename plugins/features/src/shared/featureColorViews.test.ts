import PluginManager from '@jbrowse/core/PluginManager'
import { colorConfigSchema } from '@jbrowse/display-kit/colorConfigSchema'

import { featureColorViews } from './featureColorViews.ts'

const pluginManager = new PluginManager([]).createPluggableElements()
pluginManager.configure()

test('a log ramp over loaded values holding a 0 and the rest below 1 paints them apart', () => {
  const views = featureColorViews({
    conf: {
      encoding: {
        color: colorConfigSchema.create(
          { field: 'score', scale: { type: 'log' } },
          { pluginManager },
        ),
      },
    },
    rpcDataMap: new Map([
      [
        0,
        {
          colorValues: { field: 'score', values: ['0', '0.2', '0.5'] },
          rectColorValues: undefined,
        },
      ],
    ]),
  })
  const ramp = views.colorRamp
  expect(ramp?.colorOf(0.2)).not.toBe(ramp?.colorOf(0.5))
  expect(ramp?.domain[0]).toBeCloseTo(0.2)
  expect(ramp?.domain[1]).toBeCloseTo(0.5)
})
