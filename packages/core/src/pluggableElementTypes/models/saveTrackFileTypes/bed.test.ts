import SimpleFeature from '../../../util/simpleFeature.ts'
import { stringifyBED } from './bed.ts'

function createFeature(data: Record<string, any>) {
  return new SimpleFeature({ id: `${data.id}-unique`, data })
}

function rows(str: string) {
  return str
    .split('\n')
    .filter(Boolean)
    .map(line => line.split('\t'))
}

describe('BED export', () => {
  it('exports nothing for no features', () => {
    expect(stringifyBED({ features: [] })).toBe('')
  })

  it('writes strand as +/-/. rather than the numeric feature value', () => {
    const features = [1, -1, 0, undefined].map((strand, i) =>
      createFeature({
        id: `f${i}`,
        refName: 'chr1',
        start: 100,
        end: 200,
        strand,
      }),
    )
    expect(rows(stringifyBED({ features })).map(r => r[5])).toEqual([
      '+',
      '-',
      '.',
      '.',
    ])
  })

  it('keeps six columns filled for a bare feature', () => {
    const f = createFeature({
      id: 'f1',
      refName: 'chr1',
      start: 100,
      end: 200,
      name: 'gene1',
      score: 42,
      strand: 1,
    })
    expect(rows(stringifyBED({ features: [f] }))).toEqual([
      ['chr1', '100', '200', 'gene1', '42', '+'],
    ])
  })

  it('substitutes a placeholder name and a zero score', () => {
    const f = new SimpleFeature({
      id: 'f1',
      data: { refName: 'chr1', start: 0, end: 10 },
    })
    expect(rows(stringifyBED({ features: [f] }))[0]).toEqual([
      'chr1',
      '0',
      '10',
      '.',
      '0',
      '.',
    ])
  })

  it('replaces whitespace in a name, which would shift every later column', () => {
    const f = createFeature({
      id: 'f1',
      refName: 'chr1',
      start: 0,
      end: 10,
      name: 'my gene\t1',
    })
    expect(rows(stringifyBED({ features: [f] }))[0]).toHaveLength(6)
    expect(rows(stringifyBED({ features: [f] }))[0]![3]).toBe('my_gene_1')
  })

  it('writes exons as BED12 blocks and CDS as the thick range', () => {
    const f = createFeature({
      id: 'mRNA1',
      refName: 'chr1',
      start: 100,
      end: 900,
      type: 'mRNA',
      name: 'tx1',
      strand: -1,
      subfeatures: [
        { id: 'e1', start: 100, end: 200, type: 'exon' },
        { id: 'e2', start: 800, end: 900, type: 'exon' },
        { id: 'c1', start: 150, end: 200, type: 'CDS' },
        { id: 'c2', start: 800, end: 850, type: 'CDS' },
      ],
    })
    expect(rows(stringifyBED({ features: [f] }))).toEqual([
      [
        'chr1',
        '100',
        '900',
        'tx1',
        '0',
        '-',
        '150',
        '850',
        '0',
        '2',
        '100,100,',
        '0,700,',
      ],
    ])
  })

  it('emits one row per transcript of a gene', () => {
    const f = createFeature({
      id: 'gene1',
      refName: 'chr1',
      start: 100,
      end: 900,
      type: 'gene',
      name: 'gene1',
      subfeatures: [
        {
          id: 'mRNA1',
          start: 100,
          end: 500,
          type: 'mRNA',
          name: 'tx1',
          subfeatures: [{ id: 'e1', start: 100, end: 500, type: 'exon' }],
        },
        {
          id: 'mRNA2',
          start: 200,
          end: 900,
          type: 'mRNA',
          name: 'tx2',
          subfeatures: [
            { id: 'e2', start: 200, end: 300, type: 'exon' },
            { id: 'e3', start: 700, end: 900, type: 'exon' },
          ],
        },
      ],
    })
    const out = rows(stringifyBED({ features: [f] }))
    expect(out.map(r => [r[1], r[2], r[3], r[9]])).toEqual([
      ['100', '500', 'tx1', '1'],
      ['200', '900', 'tx2', '2'],
    ])
  })

  it('pads every row to the same width when any needs blocks', () => {
    const flat = createFeature({
      id: 'f1',
      refName: 'chr1',
      start: 0,
      end: 10,
      name: 'flat',
    })
    const spliced = createFeature({
      id: 'f2',
      refName: 'chr1',
      start: 100,
      end: 900,
      name: 'spliced',
      subfeatures: [
        { id: 'e1', start: 100, end: 200, type: 'exon' },
        { id: 'e2', start: 800, end: 900, type: 'exon' },
      ],
    })
    const widths = rows(stringifyBED({ features: [flat, spliced] })).map(
      r => r.length,
    )
    expect(widths).toEqual([12, 12])
  })

  it.each(['block', 'match_part'])(
    'writes %s children as BED12 blocks rather than rows of their own',
    type => {
      const f = createFeature({
        id: 'bed12',
        refName: 'chr1',
        start: 100,
        end: 900,
        name: 'row',
        strand: 1,
        subfeatures: [
          { id: 'b1', refName: 'chr1', start: 100, end: 200, type },
          { id: 'b2', refName: 'chr1', start: 800, end: 900, type },
        ],
      })
      const out = rows(stringifyBED({ features: [f] }))
      expect(out).toHaveLength(1)
      expect(out[0]?.slice(0, 4)).toEqual(['chr1', '100', '900', 'row'])
      expect(out[0]?.slice(9)).toEqual(['2', '100,100,', '0,700,'])
    },
  )

  it('writes a CDS with no child rows as coding across its span', () => {
    const f = createFeature({
      id: 'cds1',
      refName: 'pUC19',
      start: 100,
      end: 400,
      type: 'CDS',
    })
    const [row] = rows(stringifyBED({ features: [f] }))
    expect(row?.slice(6, 8)).toEqual(['100', '400'])
  })

  it('falls back to CDS blocks when a transcript has no exons', () => {
    const f = createFeature({
      id: 'mRNA1',
      refName: 'chr1',
      start: 100,
      end: 400,
      type: 'mRNA',
      subfeatures: [
        { id: 'c1', start: 100, end: 200, type: 'CDS' },
        { id: 'c2', start: 300, end: 400, type: 'CDS' },
      ],
    })
    const [row] = rows(stringifyBED({ features: [f] }))
    expect(row?.slice(6)).toEqual([
      '100',
      '400',
      '0',
      '2',
      '100,100,',
      '0,200,',
    ])
  })

  it.each([1, -1])(
    'writes a transcript of CDS and UTR rows and no exons as the blocks it was read from (strand %i)',
    strand => {
      const [left, right] =
        strand === 1
          ? ['five_prime_UTR', 'three_prime_UTR']
          : ['three_prime_UTR', 'five_prime_UTR']
      const f = createFeature({
        id: 'tx',
        refName: 'chr1',
        start: 100,
        end: 900,
        type: 'mRNA',
        strand,
        subfeatures: [
          { start: 100, end: 150, type: left },
          { start: 200, end: 220, type: left },
          { start: 220, end: 300, type: 'CDS' },
          { start: 400, end: 450, type: 'CDS' },
          { start: 450, end: 500, type: right },
          { start: 800, end: 900, type: right },
        ],
      })
      const [row] = rows(stringifyBED({ features: [f] }))
      expect([...row!.slice(1, 3), ...row!.slice(6)]).toEqual([
        '100',
        '900',
        '220',
        '450',
        '0',
        '4',
        '50,100,100,100,',
        '0,100,300,700,',
      ])
    },
  )

  it('fills the ends of a transcript of CDS rows alone from its bounds', () => {
    const f = createFeature({
      id: 'tx',
      refName: 'chr1',
      start: 50,
      end: 500,
      type: 'mRNA',
      subfeatures: [
        { start: 100, end: 200, type: 'CDS' },
        { start: 300, end: 400, type: 'CDS' },
      ],
    })
    const [row] = rows(stringifyBED({ features: [f] }))
    expect([...row!.slice(1, 3), ...row!.slice(6)]).toEqual([
      '50',
      '500',
      '100',
      '400',
      '0',
      '2',
      '150,200,',
      '0,250,',
    ])
  })

  // NCBI's GenBank keeps a ribosomal slippage's CDS beside the mRNA, whose
  // intron only the mRNA's exons say
  it('writes a gene holding its CDS beside its mRNA as the CDS rows, its bounds being no exon', () => {
    const f = createFeature({
      id: 'gene',
      refName: 'chr1',
      start: 0,
      end: 1200,
      type: 'gene',
      strand: 1,
      subfeatures: [
        {
          type: 'mRNA',
          start: 0,
          end: 1200,
          subfeatures: [
            { type: 'exon', start: 0, end: 100 },
            { type: 'exon', start: 500, end: 1200 },
          ],
        },
        { type: 'CDS', start: 600, end: 800 },
        { type: 'CDS', start: 799, end: 1000 },
      ],
    })
    const [row, ...rest] = rows(stringifyBED({ features: [f] }))
    expect(rest).toEqual([])
    expect([...row!.slice(1, 3), ...row!.slice(6)]).toEqual([
      '600',
      '1000',
      '600',
      '1000',
      '0',
      '2',
      '200,200,',
      '0,200,',
    ])
  })

  it.each([
    ['after', 200, 300],
    ['before', 0, 50],
  ])(
    'writes an empty thick range where the CDS lies %s every exon',
    (_name, start, end) => {
      const f = createFeature({
        id: 'tx',
        refName: 'chr1',
        start: 0,
        end: 300,
        type: 'mRNA',
        subfeatures: [
          { type: 'exon', start: 60, end: 80 },
          { type: 'exon', start: 90, end: 100 },
          { type: 'CDS', start, end },
        ],
      })
      const [row] = rows(stringifyBED({ features: [f] }))
      expect(row!.slice(1, 3)).toEqual(['60', '100'])
      expect(row![6]).toBe(row![7])
    },
  )

  describe("a GTF's stop codon, outside its CDS, is in the thick range", () => {
    const thick = (
      strand: number,
      subfeatures: { type: string; start: number; end: number }[],
    ) =>
      rows(
        stringifyBED({
          features: [
            createFeature({
              id: 'tx',
              refName: 'chr1',
              start: 0,
              end: 300,
              type: 'transcript',
              strand,
              subfeatures: subfeatures.map(s =>
                strand === 1
                  ? s
                  : { ...s, start: 300 - s.end, end: 300 - s.start },
              ),
            }),
          ],
        }),
      )[0]!.slice(6, 8)
    const exons = [
      { type: 'exon', start: 0, end: 100 },
      { type: 'exon', start: 200, end: 300 },
    ]
    const whole = [
      { type: 'CDS', start: 60, end: 100 },
      { type: 'CDS', start: 200, end: 230 },
      { type: 'stop_codon', start: 230, end: 233 },
    ]
    const split = [
      { type: 'CDS', start: 60, end: 98 },
      { type: 'stop_codon', start: 98, end: 100 },
      { type: 'stop_codon', start: 200, end: 201 },
    ]
    it.each([
      ['with exons', [...exons, ...whole], 233],
      ['with no exons', whole, 233],
      ['split over an intron', [...exons, ...split], 201],
    ])('%s', (_name, subfeatures, end) => {
      expect(thick(1, subfeatures)).toEqual(['60', `${end}`])
      expect(thick(-1, subfeatures)).toEqual([`${300 - end}`, '240'])
    })
  })

  it('writes one spliced protein beside a transcript as a row of its own, with its intron', () => {
    const cds = (id: string, start: number, end: number, more = {}) => ({
      id,
      uniqueId: id,
      type: 'CDS',
      start,
      end,
      ...more,
    })
    const f = createFeature({
      id: 'G',
      refName: 'v',
      start: 100,
      end: 900,
      strand: 1,
      type: 'gene',
      subfeatures: [
        {
          id: 'T',
          uniqueId: 'T',
          type: 'mRNA',
          start: 100,
          end: 900,
          subfeatures: [
            { uniqueId: 'e', type: 'exon', start: 100, end: 900 },
            cds('A', 150, 250),
          ],
        },
        cds('B', 300, 700, {
          subfeatures: [cds('b0', 300, 400), cds('b1', 600, 700)],
        }),
      ],
    })
    expect(
      rows(stringifyBED({ features: [f] })).map(r => [r[3], ...r.slice(9)]),
    ).toEqual([
      ['T', '1', '800,', '0,'],
      ['B', '2', '100,100,', '0,300,'],
    ])
  })

  it('writes a gene holding several proteins as a row for each, over its own CDS rows', () => {
    const cds = (id: string, start: number, end: number, more = {}) => ({
      id,
      uniqueId: id,
      type: 'CDS',
      start,
      end,
      ...more,
    })
    const f = createFeature({
      id: 'E1A',
      refName: 'v',
      start: 50,
      end: 900,
      strand: 1,
      type: 'gene',
      subfeatures: [
        cds('A', 100, 800, {
          subfeatures: [cds('a0', 100, 400), cds('a1', 600, 800)],
        }),
        { uniqueId: 'i', type: 'intron', start: 400, end: 600 },
        cds('B', 100, 700, {
          subfeatures: [
            { uniqueId: 'p', type: 'mat_peptide', start: 100, end: 300 },
          ],
        }),
        {
          id: 'T',
          uniqueId: 'T',
          type: 'mRNA',
          start: 50,
          end: 900,
          subfeatures: [{ uniqueId: 'e', type: 'exon', start: 50, end: 900 }],
        },
      ],
    })
    expect(
      rows(stringifyBED({ features: [f] })).map(r => [
        r[3],
        r[1],
        r[2],
        r[6],
        r[7],
        r[10],
        r[11],
      ]),
    ).toEqual([
      ['A', '100', '800', '100', '800', '300,200,', '0,500,'],
      ['B', '100', '700', '100', '700', '600,', '0,'],
      ['T', '50', '900', '50', '50', '850,', '0,'],
    ])
  })

  it('writes a gene of one CDS over its own rows as the gene', () => {
    const f = createFeature({
      id: 'gag-pol',
      refName: 'v',
      start: 100,
      end: 900,
      type: 'gene',
      subfeatures: [
        {
          uniqueId: 'pp',
          type: 'CDS',
          start: 100,
          end: 900,
          subfeatures: [
            { uniqueId: 'p0', type: 'CDS', start: 100, end: 400 },
            { uniqueId: 'p1', type: 'CDS', start: 399, end: 900 },
          ],
        },
      ],
    })
    expect(rows(stringifyBED({ features: [f] })).map(r => r[3])).toEqual([
      'gag-pol',
    ])
  })

  it('writes frames that overlap at a -1 frameshift as blocks that abut', () => {
    const row = (start: number, end: number) => ({
      uniqueId: `${start}-${end}`,
      type: 'CDS',
      start,
      end,
    })
    const f = new SimpleFeature({
      id: 'x',
      data: {
        refName: 'v',
        type: 'CDS',
        protein_id: 'YP_1',
        start: 0,
        end: 1295,
        subfeatures: [row(1283, 1295), row(0, 1284), row(0, 1284)],
      },
    })
    const [columns] = rows(stringifyBED({ features: [f] }))
    expect([columns![3], ...columns!.slice(9)]).toEqual([
      'YP_1',
      '2',
      '1284,11,',
      '0,1284,',
    ])
  })
})
