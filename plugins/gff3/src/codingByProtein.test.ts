import { readFileSync } from 'node:fs'

import { parseLinesLazy } from '@gmod/gff-nostream'
import { revcom } from '@jbrowse/core/util'
import createJexlInstance from '@jbrowse/core/util/jexl'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'

import { stringifyGFF3 } from '../../../packages/core/src/pluggableElementTypes/models/saveTrackFileTypes/gff3.ts'
import { transcriptPosition } from '../../features/src/LinearBasicDisplay/transcriptPosition.ts'
import { getSubparts } from '../../features/src/RenderFeatureDataRPC/filterSubparts.ts'
import {
  findGlyph,
  peptideTargets,
} from '../../features/src/RenderFeatureDataRPC/glyphs/findGlyph.ts'
import { transcriptCoords } from '../../features/src/RenderFeatureDataRPC/glyphs/transcriptCoords.ts'
import { processTranscriptFromSeq } from '../../features/src/RenderFeatureDataRPC/peptides/peptideUtils.ts'
import { mockDisplayConfig } from '../../features/src/RenderFeatureDataRPC/testUtils.ts'
import { Gff3Feature } from './Gff3Feature.ts'
import { cutAtOrigin } from './originSpanning.ts'

import type { Feature } from '@jbrowse/core/util'

type Strand = '+' | '-'
type Row = [start: number, end: number, attributes?: string, strand?: Strand]

const config = mockDisplayConfig({ transcriptMode: 'all' })

function line(
  type: string,
  start: number,
  end: number,
  strand: Strand,
  attrs: string,
) {
  return [
    'c',
    't',
    type,
    start + 1,
    end,
    '.',
    strand,
    type === 'CDS' ? 0 : '.',
    attrs,
  ].join('\t')
}

const protein = (id: string, rows: Row[]) =>
  rows.map(([start, end, attrs, strand]): Row => [
    start,
    end,
    `ID=cds-${id};Name=${id};protein_id=${id}${attrs ? `;${attrs}` : ''}`,
    strand,
  ])

function parse(
  rows: Row[],
  strand: Strand,
  { mRNA = false, loose = [] as string[] } = {},
) {
  const [gene] = parseLinesLazy([
    line('gene', 100, 500, strand, 'ID=g;Name=g'),
    ...(mRNA ? [line('mRNA', 100, 500, strand, 'ID=t;Parent=g')] : []),
    ...rows.map(([start, end, attrs, own = strand]) =>
      line('CDS', start, end, own, `${attrs};Parent=${mRNA ? 't' : 'g'}`),
    ),
    ...loose.map(type => line(type, 130, 300, strand, 'Parent=g')),
  ])
  return gene!
}

const geneOf = (...args: Parameters<typeof parse>) =>
  new Gff3Feature(parse(...args), 'g')

// The codons at the given positions, read on the strand, over lysines
function genomeWith(codons: [start: number, codon: string][], strand: Strand) {
  const plus: string[] = Array.from({ length: 600 }, () =>
    strand === '+' ? 'A' : 'T',
  )
  for (const [start, codon] of codons) {
    plus.splice(start, 3, ...(strand === '+' ? codon : revcom(codon)).split(''))
  }
  return plus.join('')
}

const layoutOf = (feature: Feature, isTopLevel?: boolean) =>
  findGlyph(
    feature,
    config,
    isTopLevel,
  )({
    feature,
    config,
    jexl: createJexlInstance(),
  })

function proteinsOf(gene: Feature, genome: string) {
  return Object.fromEntries(
    peptideTargets(gene, config).map(t => [
      t.get('name'),
      processTranscriptFromSeq(genome.slice(t.get('start'), t.get('end')), t)
        ?.protein,
    ]),
  )
}

function positionIn(cds: Feature, bpPos: number) {
  const coords = transcriptCoords(layoutOf(cds, false))
  const position = coords && transcriptPosition(coords, bpPos)
  return (
    position &&
    `${position.hgvs} exon ${position.exonNumber}/${position.exonCount}`
  )
}

describe.each(['+', '-'] as const)('a gene on the %s strand', strand => {
  const plus = strand === '+'
  // Two proteins sharing both exons' first bases, the second longer at its far
  // end: written from the low end of the gene, and mirrored on the - strand
  const at = (start: number, end: number): Row =>
    plus ? [start, end] : [600 - end, 600 - start]
  const codonAt = (start: number) => (plus ? start : 597 - start)
  const baseAt = (pos: number) => (plus ? pos : 599 - pos)
  const a = [at(100, 112), at(300, 306)]
  const b = [at(100, 106), at(300, 312)]
  const genome = genomeWith(
    [
      [codonAt(100), 'CTG'],
      [codonAt(106), 'GAC'],
      [codonAt(303), 'TAA'],
      [codonAt(309), 'TAG'],
    ],
    strand,
  )

  test('stacks its proteins, each reading its own rows to its stop codon', () => {
    const gene = geneOf(
      [...protein('A', a), ...protein('B', b)].toSorted((x, y) => x[0] - y[0]),
      strand,
      { loose: ['intron', 'TATA_box'] },
    )
    expect(
      layoutOf(gene)
        .children.map(c => [c.glyphType, c.feature.get('name')])
        .toSorted(),
    ).toEqual([
      ['ProcessedTranscript', 'A'],
      ['ProcessedTranscript', 'B'],
    ])
    expect(proteinsOf(gene, genome)).toEqual({ A: 'MKDKK*', B: 'MKK*K*' })
  })

  test('counts each protein from its own first base', () => {
    const gene = geneOf([...protein('A', a), ...protein('B', b)], strand)
    const [first, second] = gene.children()
    expect(positionIn(first!, baseAt(100))).toBe('c.1 exon 1/2')
    expect(positionIn(first!, baseAt(300))).toBe('c.13 exon 2/2')
    expect(positionIn(second!, baseAt(300))).toBe('c.7 exon 2/2')
    expect(positionIn(second!, baseAt(311))).toBe('c.18 exon 2/2')
  })

  test('reads the first codon of the protein open at its 5′ end alone as itself', () => {
    const open = plus ? 'start_range=.,101' : 'end_range=500,.'
    const gene = geneOf(
      [
        ...protein(
          'A',
          a.map(([s, e]): Row => [s, e, open]),
        ),
        ...protein('B', b),
      ],
      strand,
    )
    expect(proteinsOf(gene, genome)).toEqual({ A: 'LKDKK*', B: 'MKK*K*' })
  })

  test('gives a trans-spliced protein no residues or positions, and the one beside it both', () => {
    const other = plus ? '-' : '+'
    const [near, far] = a as [Row, Row]
    const gene = geneOf(
      [
        ...protein('A', [near, [far[0], far[1], '', other]]),
        ...protein('B', b),
      ],
      strand,
    )
    const [first, second] = gene.children()
    expect(proteinsOf(gene, genome)).toEqual({ A: undefined, B: 'MKK*K*' })
    expect(positionIn(first!, baseAt(100))).toBeUndefined()
    expect(positionIn(second!, baseAt(100))).toBe('c.1 exon 1/2')
  })

  test.each([
    ['one ID per segment', (i: number) => `ID=cds${i}`],
    ['no ID', () => 'Note=x'],
    ['one ID', () => 'ID=cds;protein_id=A'],
    [
      'one ID per segment and one protein_id',
      (i: number) => `ID=cds${i};protein_id=A`,
    ],
  ])('written with %s keeps one row for one protein', (_name, attrs) => {
    const rows = a.map(([s, e], i): Row => [s, e, attrs(i)])
    const [own] = Object.values(proteinsOf(geneOf(rows, strand), genome))
    const [under] = Object.values(
      proteinsOf(geneOf(rows, strand, { mRNA: true }), genome),
    )
    expect([own, under]).toEqual(['MKDKK*', 'MKDKK*'])
    expect(layoutOf(geneOf(rows, strand)).glyphType).toBe('ProcessedTranscript')
  })

  // NCBI's own GFF3 of RSV parents M2-1 and M2-2 on the mRNA, not on the gene,
  // and the GenBank adapter writes the same record that way too
  test('reads two proteins parented on the transcript as two', () => {
    const rows = [...protein('A', a), ...protein('B', b)].toSorted(
      (x, y) => x[0] - y[0],
    )
    expect(proteinsOf(geneOf(rows, strand, { mRNA: true }), genome)).toEqual(
      proteinsOf(geneOf(rows, strand), genome),
    )
    expect(
      Object.values(
        proteinsOf(geneOf(rows, strand, { mRNA: true }), genome),
      ).toSorted(),
    ).toEqual(['MKDKK*', 'MKK*K*'])
  })

  // West Nile's NS1', read by shifting frame, hangs on the gene beside the mRNA
  // the polyprotein is on, NC_001563.2
  test('reads one protein beside a transcript that holds another as one', () => {
    const rows = (id: string, spans: Row[], parent: string) =>
      protein(id, spans).map(([start, end, attrs]) =>
        line('CDS', start, end, strand, `${attrs};Parent=${parent}`),
      )
    const [parsed] = parseLinesLazy([
      line('gene', 100, 500, strand, 'ID=g;Name=g'),
      line('mRNA', 100, 500, strand, 'ID=t;Name=t;Parent=g'),
      ...rows('B', b, 't'),
      ...rows('A', a, 'g'),
    ])
    const gene = new Gff3Feature(parsed!, 'g')
    expect(proteinsOf(gene, genome)).toEqual({ t: 'MKK*K*', A: 'MKDKK*' })
  })

  test.each(['', ';protein_id=A'])(
    'slipping a base over an ID per segment keeps one row%s',
    proteinId => {
      const [s, e] = plus ? [100, 112] : [488, 500]
      const rows: Row[] = [
        [s, e, `ID=cds1${proteinId}`],
        plus
          ? [111, 120, `ID=cds2${proteinId}`]
          : [480, 489, `ID=cds2${proteinId}`],
      ]
      const gene = geneOf(rows, strand)
      expect(layoutOf(gene).glyphType).toBe('ProcessedTranscript')
      expect(gene.children()).toHaveLength(2)
    },
  )
})

describe.each(['+', '-'] as const)(
  'a gene on the %s strand cut at the origin in an intron of one protein',
  strand => {
    const gene = parse(
      [
        ...protein('A', [[100, 112]]),
        ...protein('B', [
          [100, 106],
          [320, 332],
        ]),
      ],
      strand,
    )
    const cut = (whole?: boolean) =>
      [
        ...cutAtOrigin(
          [{ feature: gene, uniqueId: 'g' }],
          { start: 0, end: 300 },
          300,
          whole,
        ),
      ].map(half => new Gff3Feature(half.feature, half.uniqueId))
    const ids = (half: Gff3Feature) =>
      half
        .children()
        .map(cds => [
          cds.id(),
          ...(cds.get('subfeatures') ?? []).map((row: Feature) => row.id()),
        ])

    test('names each protein in either half as the whole gene does', () => {
      expect(cut(true).map(ids)).toEqual([
        [
          ['g-cds-A', 'g-cds-A-0'],
          ['g-cds-B', 'g-cds-B-1', 'g-cds-B-2'],
        ],
      ])
      expect(cut().map(ids)).toEqual([
        [
          ['g-cds-A', 'g-cds-A-0'],
          ['g-cds-B', 'g-cds-B-1'],
        ],
        [['g-origin-cds-B', 'g-origin-cds-B-2']],
      ])
    })

    test('counts along the uncut protein, and not along the pieces of the other', () => {
      const [head, tail] = cut()
      const [a, b] = head!.children()
      expect(positionIn(a!, strand === '+' ? 100 : 111)).toBe('c.1 exon 1/1')
      expect(positionIn(b!, 100)).toBeUndefined()
      expect(positionIn(tail!.children()[0]!, 20)).toBeUndefined()
    })

    test('reads M in the piece holding the 5′ end alone, and draws no UTR to the cut', () => {
      const genome = genomeWith(
        [100, 103, 109, 20, 29].map(start => [start, 'CTG']),
        strand,
      )
      const [head, tail] = cut()
      const first = (half: Gff3Feature) => proteinsOf(half, genome).B?.[0]
      expect([first(head!), first(tail!)]).toEqual(
        strand === '+' ? ['M', 'L'] : ['L', 'M'],
      )
      const drawn = [head!.children()[1]!, ...tail!.children()]
        .flatMap(getSubparts)
        .map(part => [part.get('type'), part.get('start'), part.get('end')])
      expect(drawn).toEqual([
        ['CDS', 100, 106],
        ['CDS', 20, 32],
      ])
    })
  },
)

test.each([
  ['naming none', ''],
  ['naming two', ';protein_id=A,B'],
])('a gene with a CDS row %s stays as its rows', (_name, attrs) => {
  const gene = geneOf(
    [
      ...protein('A', [[100, 112]]),
      ...protein('B', [[200, 212]]),
      [300, 312, `ID=cds-A${attrs}`],
    ],
    '+',
  )
  expect(gene.children().map(cds => cds.id())).toEqual(['g-0', 'g-1', 'g-2'])
})

const ADENOVIRUS_E1A = readFileSync(
  require.resolve('./test_data/adenovirus_c_NC_001405.1.gff3'),
  'utf8',
)
  .split('\n')
  .filter(row => row.includes('gene-HAdVC_gp01'))

test('a split gene saves to GFF3 as the rows of its file', () => {
  const gene = new Gff3Feature(parseLinesLazy(ADENOVIRUS_E1A)[0]!, 'g')
  expect(gene.children().map(f => f.get('product'))).toEqual([
    undefined,
    'control protein E1A',
    'control protein E1A 243R',
    undefined,
    undefined,
    undefined,
    undefined,
  ])
  const saved = stringifyGFF3({
    features: [new SimpleFeature(gene.toJSON())],
    circularLengths: new Map(),
  })
    .split('\n')
    .slice(1)
  expect(saved.toSorted()).toEqual(ADENOVIRUS_E1A.toSorted())
  const outline = (f: Feature): unknown[] => [
    f.get('type'),
    f.get('protein_id'),
    f.get('start'),
    f.get('end'),
    ...(f.get('subfeatures') ?? []).map(outline),
  ]
  const reread = new Gff3Feature(parseLinesLazy(saved)[0]!, 'g')
  expect(reread.children().map(outline)).toEqual(
    expect.arrayContaining(gene.children().map(outline)),
  )
})
