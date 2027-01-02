import PluginManager from '@jbrowse/core/PluginManager'

import { launchMafRowSynteny } from './launchMafRowSynteny.ts'

import type { MafRegionData } from '../LinearMafRenderer/mafRenderingBackendTypes.ts'
import type {
  MafSyntenyHost,
  MafSyntenyLaunchModel,
} from './launchMafRowSynteny.ts'

const bases = new TextEncoder().encode('ACGT')

/**
 * The mate refName a launch from hg38 chr1 writes, for a row the MAF places on
 * `srcRefName`. `aliases` are the mate assembly's; without them the session has
 * no such assembly.
 */
async function launchedMateRefName(
  srcRefName: string,
  aliases?: Record<string, string>,
) {
  const launchView = jest.fn().mockResolvedValue(undefined)
  await launchMafRowSynteny({
    host: {
      tracks: [],
      launchView,
      assemblyManager: {
        waitForAssembly: () =>
          Promise.resolve(
            aliases && {
              getCanonicalRefName2: (name: string) => aliases[name] ?? name,
            },
          ),
      },
    } as unknown as MafSyntenyHost,
    model: {
      id: 'display1',
      referenceAssemblyName: 'hg38',
      detailOnScreen: {
        get: () =>
          ({
            blocks: [
              {
                startBp: 100,
                endBp: 104,
                refSeqBytes: bases,
                rows: [
                  {
                    rowIndex: 1,
                    alignmentBytes: bases,
                    srcRefName,
                    srcStart: 1000,
                    strand: 1,
                    srcSize: 5000,
                  },
                ],
              },
            ],
          }) as unknown as MafRegionData,
      },
      view: { tracks: [] },
    } satisfies MafSyntenyLaunchModel,
    target: {
      assemblyName: 'mate',
      refName: srcRefName,
      start: 1000,
      end: 1004,
      sampleLabel: 'mate',
      rowIndex: 1,
    },
    regionIndex: 0,
    refName: 'chr1',
    startBp: 100,
    endBp: 104,
    pluginManager: new PluginManager(),
  })
  return launchView.mock.calls[0]![1].tracks[0][0].adapter.features[0].mate
    .refName
}

test('a contig the MAF names by an alias takes its genome’s own name', async () => {
  expect(await launchedMateRefName('7', { 7: 'chr7' })).toBe('chr7')
})

// The adapter lists only `chr1`, so the fetch renames the mate's region `1` to it.
test('a contig the mate’s genome also calls by the reference’s name takes that name', async () => {
  expect(await launchedMateRefName('NC_1', { NC_1: '1', chr1: '1' })).toBe(
    'chr1',
  )
})

test('a genome the session lacks keeps the MAF’s name', async () => {
  expect(await launchedMateRefName('7')).toBe('7')
})
