import { getEnv } from '@jbrowse/core/util'
// eslint-disable-next-line no-restricted-imports -- the module whose applySnapshot is made to throw
import * as mst from '@jbrowse/mobx-state-tree'
import { createTestSessionAsync } from '@jbrowse/web/testUtils'

import { createJbApi } from './jbApi.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})
jest.mock('@jbrowse/mobx-state-tree', () => {
  const actual = jest.requireActual<typeof mst>('@jbrowse/mobx-state-tree')
  return { ...actual, applySnapshot: jest.fn(actual.applySnapshot) }
})

const track = (trackId: string) => ({
  type: 'FeatureTrack',
  trackId,
  assemblyNames: ['volvox'],
  adapter: { type: 'FromConfigAdapter', features: [] },
})

async function jbOverVolvox(views: Record<string, unknown>[] = []) {
  const session = await createTestSessionAsync({
    sessionSnapshot: { views },
    jbrowseConfig: {
      assemblies: [
        {
          name: 'volvox',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'volvox_refseq',
            adapter: {
              type: 'FromConfigSequenceAdapter',
              features: [
                { refName: 'ctgA', uniqueId: 'ctgA', start: 0, end: 1000 },
              ],
            },
          },
        },
      ],
      tracks: [track('a'), track('b')],
    },
  })
  return createJbApi(getEnv(session).pluginManager)
}

interface Doc extends Record<string, unknown> {
  views: { id: string; tracks: { configuration: string }[] }[]
}

function documentOf(jb: ReturnType<typeof createJbApi>): Doc {
  return structuredClone(mst.getSnapshot(jb.session))
}

// the typecheck catches type errors only, and a hook that threw inside the
// apply left the session with the dropped views closed and the document not
// applied
test('a document that fails inside the apply leaves every view open', async () => {
  const jb = await jbOverVolvox([
    { type: 'LinearGenomeView' },
    { type: 'LinearGenomeView' },
  ])
  const ids = jb.session.views.map(v => v.id)
  const { applySnapshot } = jest.requireActual<typeof mst>(
    '@jbrowse/mobx-state-tree',
  )
  jest.mocked(mst.applySnapshot).mockImplementationOnce((target, snapshot) => {
    applySnapshot(target, snapshot)
    throw new Error('a lifecycle hook threw')
  })
  const document = documentOf(jb)
  document.views.pop()
  await expect(jb.setSession(document, 0)).rejects.toThrow(
    'jb.setSession could not apply the document and put the session back as it was: a lifecycle hook threw',
  )
  expect(jb.session.views.map(v => v.id)).toEqual(ids)
})
