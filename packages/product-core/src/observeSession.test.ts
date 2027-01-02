import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { observable, runInAction } from 'mobx'

import { observeSession } from './observeSession.ts'

import type { ObservedSession } from './observeSession.ts'

// A host reads whatever it likes in its callback, the view's location among it,
// and none of those reads is a selection
test('a host reading the session in onFeatureSelect is not called again when what it read moves', () => {
  const view = observable({ coarseVisibleLocStrings: 'chr1:1-100' })
  const feature = new SimpleFeature({
    uniqueId: 'f1',
    refName: 'chr1',
    start: 0,
    end: 10,
  })
  const idle: ObservedSession = {
    name: 's',
    views: [view],
    selection: undefined,
  }
  const session = observable(idle, {}, { deep: false })
  const heard: string[] = []
  const stop = observeSession(
    { session },
    {
      onFeatureSelect: () => {
        heard.push(view.coarseVisibleLocStrings)
      },
    },
  )
  runInAction(() => {
    session.selection = feature
  })
  runInAction(() => {
    view.coarseVisibleLocStrings = 'chr1:200-300'
  })
  expect(heard).toEqual(['chr1:1-100'])
  stop()
})
