import { SimpleFeature } from '@jbrowse/core/util'

import { pairwiseSyntenyLaunch } from './pairwiseSyntenyLaunch.ts'

type LaunchHost = Parameters<typeof pairwiseSyntenyLaunch>[0]['host']

// mm39 is the assembly, GRCm39 its alias, and sampleB no assembly at all
const canonical: Record<string, string> = { mm39: 'mm39', GRCm39: 'mm39' }
const host = {
  assemblyManager: {
    getCanonicalAssemblyName: (name: string) => canonical[name],
  },
} as unknown as LaunchHost

function launchFor(trackMate: string, featureMate: string) {
  return pairwiseSyntenyLaunch({
    host,
    anchorAssembly: 'hg38',
    track: {
      trackId: 't',
      type: 'SyntenyTrack',
      name: 't',
      assemblyNames: ['hg38', trackMate],
    },
    feature: new SimpleFeature({
      uniqueId: 'f1',
      refName: 'chr1',
      start: 0,
      end: 100,
      mate: { assemblyName: featureMate, refName: 'chr1', start: 0, end: 100 },
    }),
  })
}

test.each([
  ['mm39', 'mm39'],
  // the config names the assembly and the file its alias
  ['mm39', 'GRCm39'],
  // the config names an alias and a ribbon click passes the canonical name
  ['GRCm39', 'mm39'],
])('a track on %s offers a launch on a mate named %s', (track, mate) => {
  expect(launchFor(track, mate)).toBeDefined()
})

test('a sample the track declares no assembly for gets no launch', () => {
  expect(launchFor('mm39', 'sampleB')).toBeUndefined()
})
