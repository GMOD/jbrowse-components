import { readConfObject } from '@jbrowse/core/configuration'
import { sequenceAssembly } from '@jbrowse/display-test-utils'

import { createTestSessionAsync } from '../rootModel/test_util.ts'

import type { LinearSyntenyViewModel } from '@jbrowse/plugin-linear-comparative-view'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

jest.mock('../makeWorkerInstance', () => () => {})

// Session shapes read off window.JBrowseSession in the hosted v4.3.0
const jbrowseConfig = {
  assemblies: [sequenceAssembly('volvox', { ctgA: 'A'.repeat(100) })],
  tracks: [
    {
      type: 'AlignmentsTrack',
      trackId: 'reads',
      assemblyNames: ['volvox'],
      adapter: { type: 'BamAdapter', uri: 'volvox-sorted.bam' },
    },
  ],
}

test("a v4.3.0 read-vs-reference view keeps its read's alignment track", async () => {
  const conf = {
    type: 'SyntenyTrack',
    trackId: 'track-1',
    name: 'read1_vs_volvox',
    assemblyNames: ['volvox', 'read1_assembly'],
    adapter: { type: 'FromConfigAdapter', features: [] },
    displays: [
      {
        type: 'LinearSyntenyDisplay',
        displayId: 'track-1-LinearSyntenyDisplay',
      },
    ],
  }
  const session = await createTestSessionAsync({
    jbrowseConfig,
    sessionSnapshot: {
      temporaryAssemblies: [
        sequenceAssembly('read1_assembly', { read1: 'A'.repeat(100) }),
      ],
      views: [
        {
          id: 'v',
          type: 'LinearSyntenyView',
          levels: [
            {
              id: 'l',
              type: 'LinearSyntenyViewHelper',
              level: 0,
              height: 100,
              tracks: [
                {
                  id: 't',
                  type: 'SyntenyTrack',
                  configuration: 'track-1',
                  displays: [
                    {
                      id: 'd',
                      type: 'LinearSyntenyDisplay',
                      configuration: 'track-1-LinearSyntenyDisplay',
                      colorBy: 'default',
                      alpha: 0.2,
                      minAlignmentLength: 0,
                    },
                  ],
                },
              ],
            },
          ],
          views: [
            { id: 'a', type: 'LinearGenomeView', tracks: [] },
            { id: 'b', type: 'LinearGenomeView', tracks: [] },
          ],
          viewTrackConfigs: [conf],
        },
      ],
    },
  })
  const view = session.views[0] as unknown as LinearSyntenyViewModel
  const track = view.levels[0]!.tracks[0]!
  expect(readConfObject(track.configuration, 'name')).toBe('read1_vs_volvox')
  expect(track.displays).toHaveLength(1)
})

test('a v4.3.0 lower panel of read arcs draws arcs under the coverage', async () => {
  const session = await createTestSessionAsync({
    jbrowseConfig,
    sessionSnapshot: {
      views: [
        {
          id: 'v',
          type: 'LinearGenomeView',
          tracks: [
            {
              id: 't',
              type: 'AlignmentsTrack',
              configuration: 'reads',
              displays: [
                {
                  id: 'd',
                  type: 'LinearAlignmentsDisplay',
                  PileupDisplay: {
                    id: 'p',
                    type: 'LinearReadArcsDisplay',
                    heightPreConfig: 205,
                  },
                  SNPCoverageDisplay: {
                    id: 's',
                    type: 'LinearSNPCoverageDisplay',
                    heightPreConfig: 45,
                  },
                  configuration: 'reads-LinearAlignmentsDisplay',
                  lowerPanelType: 'LinearReadArcsDisplay',
                },
              ],
            },
          ],
        },
      ],
    },
  })
  const view = session.views[0] as LinearGenomeViewModel
  const { configuration, height } = view.tracks[0]!.displays[0]!
  expect(height).toBe(250)
  const shows = (part: string) => readConfObject(configuration, [part, 'show'])
  expect(shows('readConnections')).toBe(true)
  expect(shows('pileup')).toBe(false)
  expect(shows('coverage')).toBe(true)
})
