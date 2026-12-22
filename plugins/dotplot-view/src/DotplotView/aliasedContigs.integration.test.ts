import { sequenceAssembly } from '@jbrowse/display-test-utils'
import { comparativeFilter } from '@jbrowse/synteny-core'
import { createTestSession } from '@jbrowse/web/testUtils'
import { when } from 'mobx'

import type { DotplotViewModel } from './model.ts'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

function aliased(name: string, canonical: string, alias: string) {
  return {
    ...sequenceAssembly(name, { [canonical]: 16000 }),
    refNameAliases: {
      adapter: {
        type: 'FromConfigAdapter',
        features: [
          { refName: canonical, uniqueId: canonical, aliases: [alias] },
        ],
      },
    },
  }
}

test('a PAF spelling contigs as aliases holds the names each axis shows', async () => {
  fetchMock.mockResponse(
    'NC_1\t16000\t1000\t5000\t+\tNC_2\t16000\t2000\t6000\t4000\t4000\t60\n',
  )
  const session = createTestSession() as any
  session.addAssemblyConf(aliased('asmH', 'chr1', 'NC_1'))
  session.addAssemblyConf(aliased('asmV', 'chr2', 'NC_2'))
  const view = (await session.launchView('DotplotView', {
    views: [{ assembly: 'asmH' }, { assembly: 'asmV' }],
  })) as DotplotViewModel
  view.setWidth(800)
  await when(() => view.initialized)
  session.addSessionTrackConf({
    trackId: 'paf',
    name: 'paf',
    type: 'SyntenyTrack',
    assemblyNames: ['asmH', 'asmV'],
    adapter: {
      type: 'PAFAdapter',
      pafLocation: { uri: 'x.paf', locationType: 'UriLocation' },
      assemblyNames: ['asmH', 'asmV'],
    },
  })
  await view.launchTrack('paf')
  const display = view.dotplotDisplays[0]!
  await when(() => display.fetchLanded)

  expect(display.rpcData?.totalFeatureCount).toBe(1)
  expect(display.rpcData?.refNameDict).toEqual(['chr1'])
  expect(display.rpcData?.mateRefNameDict).toEqual(['chr2'])
  const passes = comparativeFilter(
    [{ field: 'query', equal: 'chr1' }],
    display.rpcData!,
    { lengthOf: () => 4000 },
  )
  expect(passes?.(0)).toBe(true)
}, 20000)
