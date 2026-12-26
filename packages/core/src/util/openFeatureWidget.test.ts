import { types } from '@jbrowse/mobx-state-tree'
import { autorun } from 'mobx'

import { ConfigurationSchema } from '../configuration/index.ts'
import { selectFeature } from './openFeatureWidget.ts'
import SimpleFeature from './simpleFeature.ts'

test('a second click on the selected feature is heard again', () => {
  const session = types
    .model({
      configuration: ConfigurationSchema('Root', {}),
      child: types.model({}),
    })
    .volatile(() => ({ selection: undefined as unknown, rpcManager: {} }))
    .actions(self => ({
      setSelection(thing: unknown) {
        self.selection = thing
      },
      clearSelection() {
        self.selection = undefined
      },
    }))
    .create({ child: {} })
  const heard: unknown[] = []
  const stop = autorun(() => {
    if (session.selection) {
      heard.push(session.selection)
    }
  })
  const feature = new SimpleFeature({
    uniqueId: 'a',
    refName: 'ctgA',
    start: 1,
    end: 9,
  })
  selectFeature(session.child, feature, 'track')
  selectFeature(session.child, feature, 'track')
  stop()
  expect(heard).toEqual([feature, feature])
})
