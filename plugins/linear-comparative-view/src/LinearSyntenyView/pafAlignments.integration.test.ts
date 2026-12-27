import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import { syntenyFetchesLanded } from '../LinearSyntenyDisplay/testUtils.ts'

import type { LinearSyntenyViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// Each test's file has its own name, since a worker keeps the adapter it opened
const files = new Map<string, string>()
beforeEach(() => {
  fetchMock.mockResponse(req =>
    Promise.resolve(files.get(req.url.split('/').at(-1)!) ?? ''),
  )
})

const cleanups: (() => void)[] = []
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup()
  }
})

const row = (...columns: (string | number)[]) => columns.join('\t')

/**
 * A two-row view of genome A over genome B, on a PAF of `rows` whose query
 * columns are A
 */
async function openPaf({
  a,
  b,
  rows,
  ...spec
}: {
  a: Record<string, number>
  b: Record<string, number>
  rows: string[]
} & Record<string, unknown>) {
  const uri = `alignments${files.size}.paf`
  files.set(uri, rows.join('\n'))
  const session = createTestSession()
  session.addAssemblyConf(sequenceAssembly('A', a))
  session.addAssemblyConf(sequenceAssembly('B', b))
  session.addSessionTrackConf({
    type: 'SyntenyTrack',
    trackId: 'ab',
    name: 'ab',
    assemblyNames: ['A', 'B'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri, locationType: 'UriLocation' },
      queryAssembly: 'A',
      targetAssembly: 'B',
    },
  })
  const view = (await session.launchView('LinearSyntenyView', {
    views: [{ assembly: 'A' }, { assembly: 'B' }],
    tracks: ['ab'],
    ...spec,
  })) as LinearSyntenyViewModel
  cleanups.push(() => {
    session.removeView(view)
  })
  view.setWidth(800)
  await when(() => view.levels[0]?.linearSyntenyDisplays.length === 1)
  await syntenyFetchesLanded(view)
  return {
    view,
    upper: view.views[0]!,
    lower: view.views[1]!,
    display: view.levels[0]!.linearSyntenyDisplays[0]!,
  }
}

// At 800px each contig is 2px wide, under the width a row draws a block at
test('two draft assemblies whose every contig is too thin for a row to draw still draw their alignments', async () => {
  const names = Array.from({ length: 400 }, (_, i) => i)
  const contigs = (prefix: string) =>
    Object.fromEntries(names.map(i => [`${prefix}${i}`, 1000]))
  const { upper, display } = await openPaf({
    a: contigs('a'),
    b: contigs('b'),
    rows: names.map(i =>
      row(`a${i}`, 1000, 0, 1000, '+', `b${i}`, 1000, 0, 1000, 1000, 1000, 60),
    ),
  })
  expect(upper.visibleBlocks).toHaveLength(0)
  expect(display.numFeats).toBe(400)
}, 30000)
