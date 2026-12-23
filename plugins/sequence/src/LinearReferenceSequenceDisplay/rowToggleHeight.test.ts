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
      stateModel: (_pm, schema) =>
        modelFactory(schema).views(() => ({
          get sequenceType() {
            return 'dna'
          },
        })),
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

test('a configured height the rows turned on do not fit grows to them', () => {
  const display = createDisplay({ height: 40, translation: { show: false } })
  display.toggleShowTranslation()
  expect(display.height).toBe(display.computedHeight)
  expect(display.computedHeight).toBeGreaterThan(40)
  display.toggleShowTranslation()
  expect(display.height).toBe(40)
})
