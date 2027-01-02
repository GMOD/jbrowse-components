import { getAttribute } from '@gmod/gff-nostream'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'

import { stringifyGBK } from '../../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/genbank.ts'
import { genbankFeatures } from './genbankFeatures.ts'

import type { LazyGffFeature } from '@gmod/gff-nostream'
import type { AbstractSessionModel } from '@jbrowse/core/util'

jest.mock('../../../../packages/core/src/util/fetchSeq.ts', () => ({
  fetchSeq: jest.fn(async ({ start, end }: { start: number; end: number }) =>
    'A'.repeat(end - start),
  ),
}))

function entry(key: string, location: string, qualifiers: string[] = []) {
  return [
    `     ${key.padEnd(16)}${location}`,
    ...['/gene="g"', ...qualifiers].map(q => `${' '.repeat(21)}${q}`),
  ]
}

function proteinIds(rows: LazyGffFeature[]) {
  return [
    ...new Set(
      rows
        .filter(f => f.type === 'CDS')
        .map(f => getAttribute(f, 'protein_id')),
    ),
  ]
}

/** The protein on each of a gene's mRNAs, and those beside the mRNAs */
function proteins(lines: string[]) {
  const gene = genbankFeatures(lines, 'r', 30_000_000, false)
    .map(f => f.feature)
    .find(f => f.type === 'gene')!
  const mrnas = gene.subfeatures.filter(f => f.type === 'mRNA')
  return {
    ...Object.fromEntries(
      mrnas.map(f => [
        getAttribute(f, 'transcript_id') ?? getAttribute(f, 'standard_name'),
        proteinIds(f.subfeatures).join(','),
      ]),
    ),
    beside: proteinIds(gene.subfeatures),
  }
}

describe("TP53's transcript variants 1 and 2, each number on two mRNAs, over its first coding exons", () => {
  const mrna = (id: string, variant: number, exonEnd: number) =>
    entry(
      'mRNA',
      `complement(join(15995..16273,16383..16404,16522..${exonEnd},27378..27491))`,
      [
        `/product="tumor protein p53, transcript variant ${variant}"`,
        `/transcript_id="${id}"`,
      ],
    )
  const isoformA = (id: string) =>
    entry('CDS', 'complement(join(15995..16273,16383..16404,16522..16595))', [
      '/product="cellular tumor antigen p53 isoform a"',
      `/protein_id="${id}"`,
    ])
  const isoformG = (id: string) =>
    entry('CDS', 'complement(15995..16252)', [
      '/product="cellular tumor antigen p53 isoform g"',
      `/protein_id="${id}"`,
    ])
  const gene = entry('gene', 'complement(8422..27491)')
  const rows = [
    mrna('NM_001276761.3', 2, 16620),
    mrna('NM_001126112.3', 2, 16620),
    mrna('NM_000546.6', 1, 16623),
    mrna('NM_001276760.3', 1, 16623),
    isoformA('NP_000537.3'),
    isoformA('NP_001119584.1'),
    isoformG('NP_001263689.1'),
    isoformG('NP_001263690.1'),
  ].flat()
  const stated = {
    'NM_000546.6': 'NP_000537.3',
    'NM_001126112.3': 'NP_001119584.1',
    'NM_001276760.3': 'NP_001263689.1',
    'NM_001276761.3': 'NP_001263690.1',
    beside: [],
  }

  test('each has the protein NCBI’s GFF3 gives it', () => {
    expect(proteins([...gene, ...rows])).toEqual(stated)
  })
})

test('a region downloaded from NCBI that cuts SGCE, leaving one mRNA’s CDS out, puts the other’s beside them', () => {
  const mrna = (id: string, variant: number) =>
    entry('mRNA', 'complement(<991..1134)', [
      `/product="sarcoglycan epsilon, transcript variant ${variant}"`,
      `/transcript_id="${id}"`,
    ])
  expect(
    proteins(
      [
        entry('gene', 'complement(<1..1134)'),
        mrna('NM_001362809.2', 12),
        mrna('NM_001346719.2', 8),
        entry('CDS', 'complement(<991..1099)', [
          '/protein_id="NP_001349738.1"',
        ]),
      ].flat(),
    ),
  ).toEqual({
    'NM_001362809.2': '',
    'NM_001346719.2': '',
    beside: ['NP_001349738.1'],
  })
})

test('FlyBase’s Patsas: isoform C is read from transcript variant C', () => {
  const mrna = (id: string, variant: string) =>
    entry('mRNA', 'complement(join(12100765..12101439,12101495..12103285))', [
      `/product="patsas, transcript variant ${variant}"`,
      `/transcript_id="${id}"`,
    ])
  const cds = (id: string, isoform: string, start: number, end: number) =>
    entry('CDS', `complement(join(${start}..12101439,12101495..${end}))`, [
      `/product="patsas, isoform ${isoform}"`,
      `/protein_id="${id}"`,
    ])
  expect(
    proteins(
      [
        entry('gene', 'complement(12100765..12103285)'),
        mrna('NM_001370040.1', 'C'),
        mrna('NM_001370041.1', 'D'),
        mrna('NM_164993.2', 'A'),
        cds('NP_001356894.1', 'D', 12101236, 12103060),
        cds('NP_001356957.1', 'C', 12101248, 12103144),
        cds('NP_723724.1', 'A', 12101248, 12103060),
      ].flat(),
    ),
  ).toEqual({
    'NM_001370040.1': 'NP_001356957.1',
    'NM_001370041.1': 'NP_001356894.1',
    'NM_164993.2': 'NP_723724.1',
    beside: [],
  })
})

describe("WormBase's pef-1, over its first exons", () => {
  const exons = (...spans: string[]) =>
    `complement(join(${['923414..924055', '925017..925144', ...spans].join(',')}))`
  const mrna = (id: string, name: string, location: string) =>
    entry('mRNA', location, [
      `/standard_name="${name}"`,
      `/transcript_id="${id}"`,
    ])
  const cds = (id: string, name: string, location: string) =>
    entry('CDS', location, [`/standard_name="${name}"`, `/protein_id="${id}"`])
  const rows = [
    entry('gene', 'complement(923414..926316)'),
    mrna('NM_001393271.1', 'F23H11.8b.1', exons('926199..926316')),
    mrna(
      'NM_171080.7',
      'F23H11.8a.1',
      exons('925381..925575', '926199..926314'),
    ),
    mrna('NM_001267907.3', 'F23H11.8c.1', exons('926199..926314')),
    cds('NP_001254836.1', 'F23H11.8c', exons('926199..926247')),
    cds('NP_741091.1', 'F23H11.8a', exons('925381..925575', '926199..926247')),
    cds('NP_001379892.1', 'F23H11.8b', 'complement(923414..924022)'),
  ].flat()

  test('a CDS is on the mRNA whose /standard_name extends its own', () => {
    expect(proteins(rows)).toEqual({
      'NM_001393271.1': 'NP_001379892.1',
      'NM_171080.7': 'NP_741091.1',
      'NM_001267907.3': 'NP_001254836.1',
      beside: [],
    })
  })

  test('without the names, only the CDS that one mRNA fits is on an mRNA', () => {
    expect(
      proteins(rows.filter(line => !line.includes('standard_name'))),
    ).toEqual({
      'NM_001393271.1': '',
      'NM_171080.7': 'NP_741091.1',
      'NM_001267907.3': '',
      beside: ['NP_001254836.1', 'NP_001379892.1'],
    })
  })
})

test('a protein’s isoform number is not its transcript’s variant number', () => {
  const mrna = (variant: number) =>
    entry('mRNA', '1..900', [
      `/product="kinase, transcript variant ${variant}"`,
      `/transcript_id="t${variant}"`,
    ])
  const cds = (isoform: number, location: string) =>
    entry('CDS', location, [
      `/product="kinase, isoform ${isoform}"`,
      `/protein_id="p${isoform}"`,
    ])
  expect(
    proteins(
      [
        entry('gene', '1..900'),
        mrna(1),
        mrna(2),
        cds(1, '101..600'),
        cds(2, '301..600'),
      ].flat(),
    ),
  ).toEqual({ t1: '', t2: '', beside: ['p1', 'p2'] })
})

test('an mRNA no other CDS fits is not given one that fits two', () => {
  expect(
    proteins(
      [
        entry('gene', '1..900'),
        entry('mRNA', 'join(1..300,501..900)', ['/transcript_id="t1"']),
        entry('mRNA', 'join(51..300,501..900)', ['/transcript_id="t2"']),
        entry('CDS', 'join(101..300,501..600)', ['/protein_id="p1"']),
      ].flat(),
    ),
  ).toEqual({ t1: '', t2: '', beside: ['p1'] })
})

test('an Ensembl CDS is on the mRNA its /note names', () => {
  const mrna = (id: string) =>
    entry('mRNA', '1..900', [`/standard_name="ENST${id}"`])
  const cds = (id: string, location: string) =>
    entry('CDS', location, [
      `/protein_id="ENSP${id}"`,
      `/note="transcript_id=ENST${id}"`,
    ])
  expect(
    proteins(
      [
        entry('gene', '1..900'),
        mrna('01.1'),
        mrna('02.1'),
        cds('02.1', '301..600'),
        cds('01.1', '101..600'),
      ].flat(),
    ),
  ).toEqual({ 'ENST01.1': 'ENSP01.1', 'ENST02.1': 'ENSP02.1', beside: [] })
})

test('the two transcripts of SARS-CoV-2 ORF1ab in NCBI’s GTF keep their own proteins through a GenBank export', async () => {
  const transcript = (
    transcript_id: string,
    protein_id: string,
    rows: [start: number, end: number][],
  ) => {
    const shared = { refName: 'r', strand: 1, transcript_id }
    return {
      ...shared,
      uniqueId: transcript_id,
      type: 'transcript',
      start: rows[0]![0],
      end: rows.at(-1)![1],
      subfeatures: rows.map(([start, end], i) => ({
        ...shared,
        uniqueId: `${transcript_id}-${i}`,
        type: 'CDS',
        start,
        end,
        phase: 0,
        protein_id,
      })),
    }
  }
  const exported = await stringifyGBK({
    features: [
      new SimpleFeature({
        uniqueId: 'gene',
        refName: 'r',
        type: 'gene',
        start: 265,
        end: 21555,
        strand: 1,
        name: 'ORF1ab',
        subfeatures: [
          transcript('unassigned_transcript_1', 'YP_009724389.1', [
            [265, 13468],
            [13467, 21555],
          ]),
          transcript('unassigned_transcript_2', 'YP_009725295.1', [
            [265, 13483],
          ]),
        ],
      }),
    ],
    sourceRecords: new Map(),
    circularLengths: new Map(),
    regions: [],
    assemblyName: 'test',
    session: {
      assemblyManager: { get: () => undefined },
    } as unknown as AbstractSessionModel,
  })
  const lines = exported.split('\n')
  expect(
    proteins(
      lines.slice(
        lines.findIndex(l => l.startsWith('FEATURES')) + 1,
        lines.findIndex(l => l.startsWith('ORIGIN')),
      ),
    ),
  ).toEqual({
    unassigned_transcript_1: 'YP_009724389.1',
    unassigned_transcript_2: 'YP_009725295.1',
    beside: [],
  })
})
