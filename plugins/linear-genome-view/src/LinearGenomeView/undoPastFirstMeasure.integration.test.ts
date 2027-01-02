import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { getRoot } from '@jbrowse/mobx-state-tree'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { LinearGenomeViewModel } from './index.ts'
import type TimeTraveller from '@jbrowse/core/util/TimeTraveller'
import type { Instance } from '@jbrowse/mobx-state-tree'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// views as v4 saved them, which hold no width of their own. Opened through the
// root, since `createTestSessionAsync` measures the views it is given
async function openV4Session() {
  const root = getRoot<{
    history: Instance<typeof TimeTraveller>
    session: { views: LinearGenomeViewModel[] }
    setSession: (snapshot: Record<string, unknown>) => void
  }>(
    await createTestSessionAsync({
      jbrowseConfig: {
        assemblies: [sequenceAssembly('volvox', { ctgA: 50_000 })],
      },
      sessionSnapshot: { views: [{ type: 'LinearGenomeView' }] },
    }),
  )
  root.setSession({
    name: 'v4',
    views: ['a', 'b'].map(id => ({
      id,
      type: 'LinearGenomeView',
      bpPerPx: 10,
      offsetPx: 1000,
      displayedRegions: [
        { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 50_000 },
      ],
    })),
  })
  const [a, b] = root.session.views
  return { a: a!, b: b!, history: root.history }
}

const place = (view: LinearGenomeViewModel) => [view.bpPerPx, view.offsetPx]

test('measuring the views of a v4 session is no step to undo, and undoing to the start keeps them', async () => {
  const { a, b, history } = await openV4Session()
  a.setWidth(800)
  b.setWidth(800)
  history.flushPendingRecord()
  expect(history.canUndo).toBe(false)

  a.scrollTo(2000)
  history.undo()
  expect(place(a)).toEqual([10, 1000])
  expect(place(b)).toEqual([10, 1000])
  expect(history.canUndo).toBe(false)
})

test('a view first measured after an edit keeps its place on undo and redo past the measure', async () => {
  const { a, b, history } = await openV4Session()
  a.setWidth(800)
  a.scrollTo(2000)
  history.flushPendingRecord()
  b.setWidth(800)

  history.undo()
  expect(place(a)).toEqual([10, 1000])
  expect(place(b)).toEqual([10, 1000])
  history.redo()
  expect(place(a)).toEqual([10, 2000])
  expect(place(b)).toEqual([10, 1000])
})

test('an undo past the measure settles the blocks at the place it restores', async () => {
  const { a, b, history } = await openV4Session()
  a.setWidth(800)
  a.scrollTo(2000)
  history.flushPendingRecord()
  b.setWidth(800)
  await when(() => b.initialized, { timeout: 3000 })
  b.scrollTo(3000)
  b.settleCoarseBlocks()
  history.flushPendingRecord()
  expect(b.coarseOffsetPx).toBe(3000)

  history.undo()
  history.undo()
  expect(place(b)).toEqual([10, 1000])
  expect(b.coarseOffsetPx).toBe(1000)
})
