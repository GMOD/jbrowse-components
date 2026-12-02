import { createTestSession } from '@jbrowse/web/testUtils'

import type { LinearGenomeViewModel } from './index.ts'

function testReport(file: string) {
  return require.resolve(
    `../../../config/src/NcbiSequenceReportAliasAdapter/test_data/${file}`,
  )
}

export const contigs = [
  'chr1',
  'chr1_KI270706v1_random',
  'chr2',
  'chrM',
  'chrUn_GL000195v1',
  'chr1_GL383518v1_alt',
]

export const salmonellaContigs = ['chromosome', 'pSLT', 'unplaced_1']

export const scaffoldContigs = ['scaffold_1', 'scaffold_2', 'chrM']

export const plasmidDraftContigs = ['contig_1', 'pA', 'contig_3']

const lengths: Record<string, number> = {
  chr1: 1_000_000,
  chr1_KI270706v1_random: 175_055,
  chr2: 900_000,
  chrM: 16_569,
  chrUn_GL000195v1: 182_896,
  chr1_GL383518v1_alt: 182_439,
  chromosome: 4_857_450,
  pSLT: 93_939,
  unplaced_1: 10_000,
  scaffold_1: 2_000_000,
  scaffold_2: 1_500_000,
  contig_1: 3_000_000,
  pA: 5_785,
  contig_3: 2_500_000,
}

async function openView({
  name,
  refNames,
  report,
}: {
  name: string
  refNames: string[]
  report?: string
}) {
  const session = createTestSession()
  session.addAssemblyConf({
    name,
    sequence: {
      trackId: `${name}-seq`,
      type: 'ReferenceSequenceTrack',
      adapter: {
        type: 'FromConfigSequenceAdapter',
        features: refNames.map(refName => ({
          refName,
          uniqueId: refName,
          start: 0,
          end: lengths[refName] ?? 10_000,
        })),
      },
    },
    ...(report
      ? {
          refNameAliases: {
            adapter: {
              type: 'NcbiSequenceReportAliasAdapter',
              location: {
                localPath: testReport(report),
                locationType: 'LocalPathLocation',
              },
            },
          },
        }
      : {}),
  })
  const assembly = await session.assemblyManager.waitForAssembly(name)
  const view = session.addView('LinearGenomeView', {}) as LinearGenomeViewModel
  view.setWidth(800)
  return { view, assembly }
}

export function openHg38View({ withReport }: { withReport: boolean }) {
  return openView({
    name: 'hg38',
    refNames: contigs,
    report: withReport ? 'sequence_report.tsv' : undefined,
  })
}

export function openSalmonellaView() {
  return openView({
    name: 'LT2',
    refNames: salmonellaContigs,
    report: 'salmonella_sequence_report.tsv',
  })
}

export function openScaffoldView() {
  return openView({
    name: 'scaffolds',
    refNames: scaffoldContigs,
    report: 'scaffold_sequence_report.tsv',
  })
}

export function openPlasmidDraftView() {
  return openView({
    name: 'draft',
    refNames: plasmidDraftContigs,
    report: 'plasmid_draft_sequence_report.tsv',
  })
}
