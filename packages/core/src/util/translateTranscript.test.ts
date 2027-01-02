import SimpleFeature from './simpleFeature.ts'
import {
  transcriptCDS,
  transcriptGeneticCodeId,
  translateTranscript,
} from './translateTranscript.ts'

function transcript({
  strand = 1,
  cds = [{ start: 0, end: 15 }],
  attributes = {},
  cdsAttributes = {},
}: {
  strand?: number
  cds?: { start: number; end: number; phase?: number; strand?: number }[]
  attributes?: Record<string, unknown>
  cdsAttributes?: Record<string, unknown>
} = {}) {
  return new SimpleFeature({
    uniqueId: 't1',
    refName: 'chr1',
    start: 0,
    end: 15,
    strand,
    type: 'mRNA',
    ...attributes,
    subfeatures: cds.map((c, i) => ({
      uniqueId: `t1-cds${i}`,
      refName: 'chr1',
      strand,
      type: 'CDS',
      phase: 0,
      ...c,
      ...cdsAttributes,
    })),
  })
}

describe('transcriptGeneticCodeId', () => {
  test('reads transl_table off the CDS', () => {
    expect(
      transcriptGeneticCodeId(
        transcript({ cdsAttributes: { transl_table: 2 } }),
      ),
    ).toBe(2)
  })

  test('prefers the transcript transl_table over the CDS', () => {
    expect(
      transcriptGeneticCodeId(
        transcript({
          attributes: { transl_table: 5 },
          cdsAttributes: { transl_table: 2 },
        }),
      ),
    ).toBe(5)
  })

  test('falls back to the assembly code, then to the standard code', () => {
    expect(transcriptGeneticCodeId(transcript(), 2)).toBe(2)
    expect(
      transcriptGeneticCodeId(
        transcript({ cdsAttributes: { transl_table: 3 } }),
        2,
      ),
    ).toBe(3)
    expect(transcriptGeneticCodeId(transcript())).toBeUndefined()
  })
})

describe('transcriptCDS', () => {
  test('sorts and drops repeated CDS rows', () => {
    const t = transcript({
      cds: [
        { start: 9, end: 15 },
        { start: 0, end: 6 },
        { start: 0, end: 6 },
      ],
    })
    expect(transcriptCDS(t).map(c => [c.start, c.end])).toEqual([
      [0, 6],
      [9, 15],
    ])
  })
})

test('the stop codon a GTF writes apart is in the CDS and ends the protein', () => {
  const read = (strand: number, seq: string, cds: [number, number][]) => {
    const { subfeatures = [], ...rest } = transcript({
      strand,
      cds: cds.map(([start, end]) => ({ start, end })),
    }).toJSON()
    const row = (start: number, end: number) => ({
      refName: 'chr1',
      type: 'stop_codon',
      start,
      end,
    })
    const t = new SimpleFeature({
      ...rest,
      subfeatures: [
        ...subfeatures,
        ...(strand === 1 ? [row(7, 8), row(12, 14)] : [row(1, 3), row(7, 8)]),
      ],
    })
    return [
      transcriptCDS(t).map(c => [c.start, c.end]),
      translateTranscript({ transcript: t, seq })?.protein,
    ]
  }
  // ATG AAA T|AA, an intron in the stop codon
  expect(read(1, 'CATGAAATGTGTAAC', [[1, 7]])).toEqual([
    [
      [1, 8],
      [12, 14],
    ],
    'MK*',
  ])
  expect(read(-1, 'CTTGTGTATTTCATC', [[8, 14]])).toEqual([
    [
      [1, 3],
      [7, 14],
    ],
    'MK*',
  ])
})

describe('translateTranscript', () => {
  test('reads an alternative initiator as M under its code', () => {
    const seq = 'GTGAAAAAAAAATAA'
    expect(
      translateTranscript({ transcript: transcript(), seq })?.protein,
    ).toBe('VKKK*')
    expect(
      translateTranscript({
        transcript: transcript(),
        seq,
        assemblyGeneticCodeId: 11,
      })?.protein,
    ).toBe('MKKK*')
  })

  describe('a CDS open at its 5′ end reads its first codon literally', () => {
    const plus = 'GTGAAAAAAAAATAA'
    const minus = 'TTATTTTTTTTTCAC'
    const first = (
      args: Parameters<typeof transcript>[0],
      seq = args?.strand === -1 ? minus : plus,
    ) =>
      translateTranscript({
        transcript: transcript(args),
        seq,
        assemblyGeneticCodeId: 11,
      })?.protein[0]

    test('NCBI’s start_range on the plus strand, end_range on the minus', () => {
      const startOpen = { partial: 'true', start_range: ['.', '1'] }
      const endOpen = { partial: 'true', end_range: ['15', '.'] }
      expect(first({ cdsAttributes: startOpen })).toBe('V')
      expect(first({ cdsAttributes: endOpen })).toBe('M')
      expect(first({ strand: -1, cdsAttributes: endOpen })).toBe('V')
      expect(first({ strand: -1, cdsAttributes: startOpen })).toBe('M')
    })

    test('an open end on a CDS row other than the first says nothing of the start', () => {
      const cds = [
        { start: 0, end: 6 },
        { start: 9, end: 15, start_range: ['.', '10'] },
      ]
      expect(first({ cds })).toBe('M')
    })

    test('the cds_start_NF tag, alone or among others', () => {
      expect(first({ attributes: { tag: 'cds_start_NF' } })).toBe('V')
      expect(first({ cdsAttributes: { tag: ['basic', 'cds_start_NF'] } })).toBe(
        'V',
      )
      expect(first({ attributes: { tag: ['basic', 'cds_end_NF'] } })).toBe('M')
    })

    test('a standalone CDS', () => {
      const cds = new SimpleFeature({
        uniqueId: 'c1',
        refName: 'chr1',
        start: 0,
        end: 15,
        strand: 1,
        type: 'CDS',
        start_range: ['.', '1'],
      })
      expect(
        translateTranscript({
          transcript: cds,
          seq: plus,
          assemblyGeneticCodeId: 11,
        })?.protein,
      ).toBe('VKKK*')
    })
  })

  test('reads a selenocysteine transl_except as U', () => {
    const result = translateTranscript({
      transcript: transcript({
        cdsAttributes: { transl_except: '(pos:4..6,aa:Sec)' },
      }),
      seq: 'ATGTGAAAAAAATAA',
    })
    expect(result?.protein).toBe('MUKK*')
    expect(result?.translExcept).toEqual([{ start: 3, end: 6, aa: 'U' }])
  })

  // the row's type in GENCODE's GFF3, and in its GTF and Ensembl's
  test.each(['stop_codon_redefined_as_selenocysteine', 'Selenocysteine'])(
    'reads the codon of a %s row as U, on either strand',
    type => {
      const read = (strand: number, start: number, seq: string) => {
        const { subfeatures = [], ...tx } = transcript({ strand }).toJSON()
        const row = { refName: 'chr1', type, start, end: start + 3, strand }
        return translateTranscript({
          transcript: new SimpleFeature({
            ...tx,
            subfeatures: [...subfeatures, row],
          }),
          seq,
        })?.protein
      }
      expect(read(1, 3, 'ATGTGAAAAAAATAA')).toBe('MUKK*')
      expect(read(-1, 9, 'TTATTTTTTTCACAT')).toBe('MUKK*')
    },
  )

  test('places a minus-strand transl_except on the reverse-complemented codon', () => {
    // ATGTGAAAAAAATAA read backwards off the genome
    const seq = 'TTATTTTTTTCACAT'
    const minus = (transl_except: string) =>
      translateTranscript({
        transcript: transcript({
          strand: -1,
          cdsAttributes: { transl_except },
        }),
        seq,
      })?.protein
    expect(minus('(pos:complement(10..12),aa:Sec)')).toBe('MUKK*')
    expect(minus('(pos:complement(4..6),aa:Sec)')).toBe('M*KU*')
  })

  test('reads a minus-strand CDS across exons, a split codon included', () => {
    // ATG A|AA TGA TTT|CCC TAA in transcription order, from the highest exon down
    const seq = 'GGTTAGGGGGGGAAATCATTGGGGTCATGG'
    const minus = (cdsAttributes: Record<string, unknown>) =>
      translateTranscript({
        transcript: transcript({
          strand: -1,
          attributes: { end: 30 },
          cds: [
            { start: 2, end: 8 },
            { start: 12, end: 20 },
            { start: 24, end: 28 },
          ],
          cdsAttributes,
        }),
        seq,
      })?.protein
    expect(minus({})).toBe('MK*FP*')
    expect(minus({ transl_except: '(pos:complement(16..18),aa:Sec)' })).toBe(
      'MKUFP*',
    )
  })

  // chloroplast rps12: the 5' piece on the minus strand, the rest on the plus
  test('is undefined for a transcript whose CDS rows disagree on strand', () => {
    expect(
      translateTranscript({
        transcript: transcript({
          strand: -1,
          cds: [
            { start: 0, end: 6, strand: -1 },
            { start: 9, end: 15, strand: 1 },
          ],
        }),
        seq: 'ATGAAACCCAAATAA',
      }),
    ).toBeUndefined()
  })

  // NCBI writes a strand of `?` on a plastid rps12 gene
  test('is undefined for an unstranded transcript with a minus-strand CDS', () => {
    expect(
      translateTranscript({
        transcript: transcript({
          strand: 0,
          cds: [{ start: 0, end: 15, strand: -1 }],
        }),
        seq: 'ATGAAACCCAAATAA',
      }),
    ).toBeUndefined()
  })

  test.each([
    { exception: 'trans-splicing' },
    { exception: ['trans-splicing', 'RNA editing'] },
    { trans_splicing: 'true' },
  ])('is undefined for a same-strand CDS marked %j', mark => {
    const cds = [
      { start: 0, end: 6 },
      { start: 9, end: 15 },
    ]
    const seq = 'ATGAAACCCAAATAA'
    const protein = (marks: Parameters<typeof transcript>[0]) =>
      translateTranscript({ transcript: transcript({ cds, ...marks }), seq })
        ?.protein
    expect(protein({})).toBe('MKK*')
    expect(protein({ cdsAttributes: mark })).toBeUndefined()
    expect(protein({ attributes: mark })).toBeUndefined()
  })

  test('reads a CDS of one row whatever its trans-splicing mark', () => {
    const seq = 'ATGAAACCCAAATAA'
    const marked = { exception: 'trans-splicing' }
    expect(
      translateTranscript({
        transcript: transcript({ attributes: marked, cdsAttributes: marked }),
        seq,
      })?.protein,
    ).toBe('MKPK*')
  })

  test('is undefined for a transcript with no CDS', () => {
    expect(
      translateTranscript({ transcript: transcript({ cds: [] }), seq: 'ATG' }),
    ).toBeUndefined()
  })
})
