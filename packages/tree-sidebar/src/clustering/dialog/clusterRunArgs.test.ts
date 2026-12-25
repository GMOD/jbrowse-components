import { types } from '@jbrowse/mobx-state-tree'

import { clusterRunRegions } from './clusterRunArgs.ts'

// the stand-in display sits under no track
jest.mock('@jbrowse/display-kit/foundationView', () => ({
  ...jest.requireActual('@jbrowse/display-kit/foundationView'),
  onTrackAssembly: () => () => true,
}))

// `isViewModel` duck-types on `width` + `setWidth`
const View = types
  .model('MockView', { display: types.optional(types.model({}), {}) })
  .volatile(() => ({ width: 800 }))
  .views(() => ({
    get dynamicBlocks() {
      return { contentBlocks: [{ refName: 'ctgA', start: 0.6, end: 99.5 }] }
    },
  }))
  .actions(self => ({
    setWidth(n: number) {
      self.width = n
    },
  }))

test('a run asks for whole bases where the view cuts one', () => {
  expect(clusterRunRegions(View.create({}).display)).toMatchObject([
    { refName: 'ctgA', start: 0, end: 100 },
  ])
})
