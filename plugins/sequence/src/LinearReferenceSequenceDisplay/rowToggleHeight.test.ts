import { createDisplayTestEnvironment } from '@jbrowse/display-test-utils'
import LinearGenomeViewPlugin, {
  linearGenomeViewStateModelFactory,
} from '@jbrowse/plugin-linear-genome-view'

import { configSchema } from './configSchema.ts'
import { modelFactory } from './model.ts'

import type { LinearReferenceSequenceDisplayModel } from './model.ts'

function createDisplay(displayConfig?: Record<string, unknown>) {
  const { display, view } =
    createDisplayTestEnvironment<LinearReferenceSequenceDisplayModel>({
      plugins: [new LinearGenomeViewPlugin()],
      trackType: 'ReferenceSequenceTrack',
      adapter: { name: 'TestSequenceAdapter' },
      displayName: 'LinearReferenceSequenceDisplay',
      configSchema: () => configSchema,
      stateModel: (_pm, schema) => modelFactory(schema),
      viewModel: linearGenomeViewStateModelFactory,
      displayConfig,
    }).createDisplay()
  view.zoomTo(0.05)
  return display
}

test('a row toggle drops a resize back to the configured height', () => {
  const display = createDisplay({ height: 220 })
  display.toggleShowTranslation()
  expect(display.height).toBe(220)
  display.resizeHeight(40)
  expect(display.height).toBe(260)
  display.toggleShowTranslation()
  expect(display.height).toBe(220)
})

test('with no configured height a row toggle refits the rows', () => {
  const display = createDisplay()
  const fitted = display.height
  display.resizeHeight(40)
  expect(display.height).toBe(fitted + 40)
  display.toggleShowForward()
  expect(display.height).toBe(display.computedHeight)
  display.toggleShowForward()
  expect(display.height).toBe(fitted)
})
