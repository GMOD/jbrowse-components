import BED from '@gmod/bed'

import { isBedMethylFeature } from './generateBedMethylFeature.ts'
import { isRastairMethylFeature } from './generateRastairMethylFeature.ts'
import {
  bedFeatureLocus,
  featureData,
  makeParser,
  parseNamesFromHeader,
} from './util.ts'

// what the adapters do once they have resolved the file's column names
function withNames(columnNames: string[]) {
  return { parser: makeParser({ columnNames }), names: columnNames }
}

// a BED12 line that looks like a gene (has thickStart, blockCount, strand)
function makeTranscriptLikeInput() {
  return {
    splitLine: [
      'chr1',
      '1000',
      '2000',
      'feat1',
      '100',
      '+',
      '1100',
      '1900',
      '0',
      '3',
      '200,300,200,',
      '0,400,800,',
    ],
    refName: 'chr1',
    start: 1000,
    end: 2000,
    parser: new BED(),
    uniqueId: 'test-1',
    scoreColumn: '',
  }
}

// a BED12 line whose thick range is empty, which is UCSC for non-coding
function makeNonCodingInput() {
  return {
    ...makeTranscriptLikeInput(),
    splitLine: [
      'chr1',
      '1000',
      '2000',
      'lnc1',
      '100',
      '+',
      '1000',
      '1000',
      '0',
      '3',
      '200,300,200,',
      '0,400,800,',
    ],
    uniqueId: 'test-noncoding',
  }
}

describe('parseNamesFromHeader', () => {
  it('returns column names from a tab-separated defline', () => {
    const header = '#chrom\tstart\tend\tscore\tstrand'
    expect(parseNamesFromHeader(header)).toEqual([
      'chrom',
      'start',
      'end',
      'score',
      'strand',
    ])
  })

  it('returns undefined when header has no tabs', () => {
    expect(parseNamesFromHeader('# some non-tabular header')).toBeUndefined()
  })

  it('returns undefined for empty header', () => {
    expect(parseNamesFromHeader('')).toBeUndefined()
  })

  it('trims whitespace from column names', () => {
    const header = '# col1 \t col2 \t col3 '
    expect(parseNamesFromHeader(header)).toEqual(['col1', 'col2', 'col3'])
  })

  it('uses the last line when there are multiple header lines', () => {
    const header = '#track type=bedGraph\n#chrom\tstart\tend\tscore'
    expect(parseNamesFromHeader(header)).toEqual([
      'chrom',
      'start',
      'end',
      'score',
    ])
  })
})

// Column names matching a bigGenePred-like autoSql with an extra aggregation field
const bigGenePredNames = [
  'chrom',
  'chromStart',
  'chromEnd',
  'name',
  'score',
  'strand',
  'thickStart',
  'thickEnd',
  'reserved',
  'blockCount',
  'blockSizes',
  'chromStarts',
  'geneName2',
]

describe('makeParser', () => {
  it('types a column named like a standard BED column, and only that', () => {
    const parsed = makeParser({
      columnNames: ['chrom', 'chromStart', 'chromEnd', 'blockSizes', 'pValue'],
    }).parseLine('chr1\t1000\t2000\t200,300,\t1e-4')
    expect(parsed.chromStart).toBe(1000)
    expect(parsed.blockSizes).toEqual([200, 300])
    expect(parsed.pValue).toBe('1e-4')
  })

  it('names the coordinate columns by position, whatever the header calls them', () => {
    const parsed = makeParser({
      columnNames: ['id', 'genoName', 'genoStart', 'genoEnd'],
      coordinateColumns: [1, 2, 3],
    }).parseLine('x\tchr1\t1000\t2000')
    expect(parsed).toMatchObject({
      id: 'x',
      chrom: 'chr1',
      chromStart: 1000,
      chromEnd: 2000,
    })
    expect(parsed.genoName).toBeUndefined()
  })

  it('uses the column names over a configured autoSql', () => {
    const autoSql = `table t
"d"
(
string chrom;      "Chromosome"
uint   chromStart; "Start"
uint   chromEnd;   "End"
string other;      "Other"
)`
    const parsed = makeParser({
      autoSql,
      columnNames: ['chrom', 'chromStart', 'chromEnd', 'mine'],
    }).parseLine('chr1\t1000\t2000\tx')
    expect(parsed.mine).toBe('x')
    expect(parsed.other).toBeUndefined()
  })

  it.each(['a.narrowPeak', 'a.narrowPeak.gz', 'a.NARROWPEAK.bgz'])(
    'names and types the columns of a peak file: %s',
    fileName => {
      expect(
        makeParser({ fileName }).parseLine(
          'chr1\t1000\t1500\tpeak_1\t217\t.\t12.5\t24.1\t21.7\t230',
        ),
      ).toEqual({
        chrom: 'chr1',
        chromStart: 1000,
        chromEnd: 1500,
        name: 'peak_1',
        score: 217,
        strand: 0,
        signalValue: 12.5,
        pValue: 24.1,
        qValue: 21.7,
        peak: 230,
      })
    },
  )

  it('reads a broadPeak as the same columns with no summit', () => {
    const parsed = makeParser({ fileName: 'a.broadPeak' }).parseLine(
      'chr1\t1000\t9000\tpeak_1\t55\t.\t4.2\t7.6\t5.5',
    )
    expect(parsed).toMatchObject({ signalValue: 4.2, pValue: 7.6, qValue: 5.5 })
    expect(parsed.peak).toBeUndefined()
  })

  it('keeps a peak file’s columns past the tenth by number', () => {
    const parsed = makeParser({ fileName: 'a.narrowPeak' }).parseLine(
      'chr1\t1000\t1500\tpeak_1\t217\t.\t12.5\t24.1\t21.7\t230\tGENE1\t7',
    )
    expect(parsed).toMatchObject({ peak: 230, field10: 'GENE1', field11: '7' })
  })

  it('leaves a peak file with configured columns to them', () => {
    const parsed = makeParser({
      fileName: 'a.narrowPeak',
      columnNames: ['chrom', 'chromStart', 'chromEnd', 'mine'],
    }).parseLine('chr1\t1000\t1500\tx')
    expect(parsed.mine).toBe('x')
  })

  it('falls back to the standard BED schema with no column names', () => {
    const parsed = makeParser({ columnNames: [] }).parseLine('chr1\t1000\t2000')
    expect(parsed).toEqual({
      chrom: 'chr1',
      chromStart: 1000,
      chromEnd: 2000,
      strand: 0,
    })
  })
})

describe('featureData', () => {
  it('produces transcript subfeatures by default for BED12 gene-like data', () => {
    const result = featureData(makeTranscriptLikeInput())
    expect(result.type).toBe('mRNA')
    const types = result.subfeatures?.map(s => s.type)
    expect(types).toContain('CDS')
  })

  it('produces a non-coding transcript with exons for an empty thick range', () => {
    const result = featureData(makeNonCodingInput())
    expect(result.type).toBe('transcript')
    expect(result.subfeatures?.map(s => s.type)).toEqual([
      'exon',
      'exon',
      'exon',
    ])
  })

  it('still skips the heuristic for a non-coding BED12 when it is disabled', () => {
    const result = featureData({
      ...makeNonCodingInput(),
      disableGeneHeuristic: true,
    })
    expect(result.type).toBeUndefined()
    expect(result.subfeatures?.map(s => s.type)).toEqual([
      'block',
      'block',
      'block',
    ])
  })

  it('skips transcript heuristic when disableGeneHeuristic is true', () => {
    const result = featureData({
      ...makeTranscriptLikeInput(),
      disableGeneHeuristic: true,
    })
    expect(result.type).toBeUndefined()
    const types = result.subfeatures?.map(s => s.type)
    expect(types).not.toContain('CDS')
    expect(types).not.toContain('five_prime_UTR')
    expect(types).not.toContain('three_prime_UTR')
    // should still have block subfeatures
    expect(types).toEqual(['block', 'block', 'block'])
  })

  it("leaves a UCSC header's coordinate columns out of the attributes", () => {
    const names = [
      ...['genoName', 'genoStart', 'genoEnd', 'name', 'strand'],
      ...['repFamily', 'repClass'],
    ]
    const result = featureData({
      ...withNames(names),
      splitLine: ['chr1', '1000', '1300', 'AluY', '+', 'Alu', 'SINE'],
      refName: 'chr1',
      start: 1000,
      end: 1300,
      uniqueId: 'rmsk-1',
      scoreColumn: '',
    })
    expect(result).toMatchObject({ refName: 'chr1', repClass: 'SINE' })
    expect(
      ['genoName', 'genoStart', 'genoEnd'].filter(key => key in result),
    ).toEqual([])
  })

  it('skips the heuristic for a BED whose header names protein columns', () => {
    const names = [
      ...['chrom', 'chromStart', 'chromEnd', 'name', 'score', 'strand'],
      ...['thickStart', 'thickEnd', 'itemRgb', 'blockCount', 'blockSizes'],
      ...['chromStarts', 'transcript', 'proteinStart', 'proteinEnd'],
    ]
    const input = makeTranscriptLikeInput()
    const result = featureData({
      ...input,
      ...withNames(names),
      splitLine: [...input.splitLine, 'rna-1', '10', '240'],
    })
    expect(result.type).toBeUndefined()
    expect(result.subfeatures?.map(s => s.type)).toEqual([
      'block',
      'block',
      'block',
    ])
    expect(result.proteinStart).toBe('10')
  })

  // These tests guarantee that extra fields like geneName2 (used as aggregateField in
  // BigBedAdapter) survive featureData through every code path. Before the refactor,
  // BigBedAdapter extracted the aggregateField from a separate parser.parseLine call;
  // now it reads it from the featureData result directly.
  it('preserves extra fields through the mRNA (UCSC transcript) path', () => {
    const result = featureData({
      splitLine: [
        'chr1',
        '1000',
        '2000',
        'EDEN.1',
        '1000',
        '+',
        '1100',
        '1900',
        '0',
        '3',
        '200,300,200,',
        '0,400,800,',
        'EDEN',
      ],
      refName: 'chr1',
      start: 1000,
      end: 2000,
      uniqueId: 'test-1',
      scoreColumn: '',
      ...withNames(bigGenePredNames),
    })
    expect(result.type).toBe('mRNA')
    expect(result.geneName2).toBe('EDEN')
  })

  it('preserves extra fields through the plain-blocks path (disableGeneHeuristic)', () => {
    const result = featureData({
      splitLine: [
        'chr1',
        '1000',
        '2000',
        'EDEN.1',
        '1000',
        '+',
        '1100',
        '1900',
        '0',
        '3',
        '200,300,200,',
        '0,400,800,',
        'EDEN',
      ],
      refName: 'chr1',
      start: 1000,
      end: 2000,
      uniqueId: 'test-2',
      scoreColumn: '',
      ...withNames(bigGenePredNames),
      disableGeneHeuristic: true,
    })
    expect(result.geneName2).toBe('EDEN')
  })

  it('arrayifies exonFrames on the column-name path so CDS phases are correct', () => {
    // two full-CDS blocks; exonFrames "0,2" → UCSC frames [0,2] → GFF phases [0,1].
    // before exonFrames was arrayified here it stayed the string "0,2", and
    // generateUcscTranscript indexed characters ('0' then ',') yielding [0,0]
    const result = featureData({
      splitLine: [
        'chr1',
        '1000',
        '2000',
        'g1',
        '0',
        '+',
        '1000',
        '2000',
        '0',
        '2',
        '500,500,',
        '0,500,',
        '0,2,',
      ],
      refName: 'chr1',
      start: 1000,
      end: 2000,
      uniqueId: 'test-ef',
      scoreColumn: '',
      ...withNames([
        'chrom',
        'chromStart',
        'chromEnd',
        'name',
        'score',
        'strand',
        'thickStart',
        'thickEnd',
        'reserved',
        'blockCount',
        'blockSizes',
        'chromStarts',
        'exonFrames',
      ]),
    })
    expect(result.type).toBe('mRNA')
    const phases = result.subfeatures
      ?.filter(f => f.type === 'CDS')
      .map(f => f.phase)
    expect(phases).toEqual([0, 1])
  })

  // the first block starts in frame 1, so phases counted from the CDS start,
  // 0 2 1 0, differ from these in every block
  it.each([
    [
      'a zero-length block',
      '5',
      '100,100,0,100,100,',
      '1,2,-1,0,1,',
      [2, 1, 0, 2],
    ],
    [
      'more sizes than blockCount',
      '3',
      '100,100,100,100,',
      '1,2,0,1,',
      [2, 1, 0],
    ],
  ])(
    'pairs exonFrames with their blocks given %s',
    (_, count, sizes, frames, phases) => {
      const result = featureData({
        splitLine: [
          'chr1',
          '1000',
          '2000',
          'g1',
          '0',
          '+',
          '1000',
          '2000',
          count,
          sizes,
          '0,200,300,400,600,',
          frames,
        ],
        refName: 'chr1',
        start: 1000,
        end: 2000,
        uniqueId: 'test-pairing',
        scoreColumn: '',
        ...withNames([
          'chrom',
          'chromStart',
          'chromEnd',
          'name',
          'score',
          'strand',
          'thickStart',
          'thickEnd',
          'blockCount',
          'blockSizes',
          'chromStarts',
          'exonFrames',
        ]),
      })
      expect(result.subfeatures?.map(f => f.phase)).toEqual(phases)
    },
  )

  it('leaves a "." name unset on a BED6, so it is not drawn as a label', () => {
    const result = featureData({
      splitLine: ['chr1', '1000', '2000', '.', '.', '+'],
      refName: 'chr1',
      start: 1000,
      end: 2000,
      uniqueId: 'test-dot-name',
      scoreColumn: '',
      parser: makeParser({}),
    })
    expect(result).not.toHaveProperty('name')
    expect(result).not.toHaveProperty('field4')
    expect(result.strand).toBe(1)
  })

  it('keeps the columns past the last one a header names, by number', () => {
    const result = featureData({
      splitLine: ['chr1', '1000', '2000', 'n', '7', 'x'],
      refName: 'chr1',
      start: 1000,
      end: 2000,
      uniqueId: 'test-past-header',
      scoreColumn: '',
      ...withNames(['chrom', 'start', 'end', 'name']),
    })
    expect(result).toMatchObject({ name: 'n', field4: '7', field5: 'x' })
  })

  it('treats a "." score as missing (undefined) rather than NaN', () => {
    const result = featureData({
      splitLine: ['chr1', '1000', '2000', 'feat1', '.', '+'],
      refName: 'chr1',
      start: 1000,
      end: 2000,
      uniqueId: 'test-dot',
      scoreColumn: '',
      ...withNames([
        'chrom',
        'chromStart',
        'chromEnd',
        'name',
        'score',
        'strand',
      ]),
    })
    expect(result.score).toBeUndefined()
  })

  it('preserves extra fields when strand is 0 (unstranded, not treated as gene)', () => {
    const result = featureData({
      splitLine: [
        'chr1',
        '1000',
        '2000',
        'feat1',
        '500',
        '.',
        '1100',
        '1900',
        '0',
        '3',
        '200,300,200,',
        '0,400,800,',
        'MYGENE',
      ],
      refName: 'chr1',
      start: 1000,
      end: 2000,
      uniqueId: 'test-3',
      scoreColumn: '',
      ...withNames(bigGenePredNames),
    })
    // strand=0 means isUcscTranscript returns false
    expect(result.type).toBeUndefined()
    expect(result.geneName2).toBe('MYGENE')
  })

  // UCSC's hg38 panelApp bigBeds (genes.bb, cnv.bb, tandRep.bb) declare the
  // block columns as `string`
  describe('with an autoSql that types the BED12 columns as strings', () => {
    const autoSql = `table stringBlocks
"BED12 with string-typed thick and block columns"
(
string chrom;       "Chromosome"
uint   chromStart;  "Start"
uint   chromEnd;    "End"
string name;        "Name"
uint   score;       "Score"
char[1] strand;     "Strand"
string thickStart;  "Thick start"
string thickEnd;    "Thick end"
uint   itemRgb;     "Color"
string blockCount;  "Block count"
string blockSizes;  "Block sizes"
string blockStarts; "Block starts"
)`
    const parser = new BED({ autoSql })
    const input = (thick: [string, string], blocks: [string, string, string]) =>
      featureData({
        splitLine: [
          'chr1',
          '1000',
          '2000',
          'g',
          '0',
          '+',
          ...thick,
          '0',
          ...blocks,
        ],
        refName: 'chr1',
        start: 1000,
        end: 2000,
        parser,
        uniqueId: 'string-blocks',
        scoreColumn: '',
      })

    it('reads a single block as numbers', () => {
      const result = input(['1000', '2000'], ['1', '1000', '0'])
      expect(result.subfeatures).toEqual([
        { type: 'CDS', phase: 0, start: 1000, end: 2000, refName: 'chr1' },
      ])
    })

    it('splits comma-separated blocks and places the thick range by number', () => {
      const result = input(
        ['1100', '1900'],
        ['3', '200,300,200,', '0,400,800,'],
      )
      expect(result.type).toBe('mRNA')
      expect(
        result.subfeatures?.map(({ type, start, end }) => [type, start, end]),
      ).toEqual([
        ['five_prime_UTR', 1000, 1100],
        ['CDS', 1100, 1200],
        ['CDS', 1400, 1700],
        ['CDS', 1800, 1900],
        ['three_prime_UTR', 1900, 2000],
      ])
    })
  })
})

describe('bedFeatureLocus', () => {
  const splitLine = ['chr1', '1000', '2000', 'name']

  it('reads plain 0-based half-open columns', () => {
    expect(
      bedFeatureLocus({ splitLine, colRef: 0, colStart: 1, colEnd: 2 }),
    ).toEqual({ refName: 'chr1', start: 1000, end: 2000 })
  })

  it('reads a lone position column (start col === end col) as 1-based', () => {
    expect(
      bedFeatureLocus({ splitLine, colRef: 0, colStart: 1, colEnd: 1 }),
    ).toEqual({ refName: 'chr1', start: 999, end: 1000 })
  })
})

describe('isBedMethylFeature', () => {
  it('returns false when col6/col7 are missing even if start and end are 0', () => {
    // guard against old `+(col6 || 0) === start` which gave true when start=0 and col6 absent
    expect(
      isBedMethylFeature({ splitLine: ['chr1', '0', '1'], start: 0, end: 1 }),
    ).toBe(false)
  })

  it('returns false for a short BED line that cannot be BedMethyl', () => {
    expect(
      isBedMethylFeature({
        splitLine: ['chr1', '100', '200', 'name', '0', '+'],
        start: 100,
        end: 200,
      }),
    ).toBe(false)
  })
})

// #chr start end name beta_est strand unmod mod no_snp snp coverage genotype
// gt_p_score gt_conf_score cpg
const rastairNames = [
  'chr',
  'start',
  'end',
  'name',
  'beta_est',
  'strand',
  'unmod',
  'mod',
  'no_snp',
  'snp',
  'coverage',
  'genotype',
  'gt_p_score',
  'gt_conf_score',
  'cpg',
]

describe('isRastairMethylFeature', () => {
  it('matches the rastair per-site methylation header columns', () => {
    expect(isRastairMethylFeature(rastairNames)).toBe(true)
  })

  it('does not match a plain BED header', () => {
    expect(isRastairMethylFeature(['chrom', 'start', 'end', 'name'])).toBe(
      false,
    )
  })
})

describe('generateRastairMethylFeature via featureData', () => {
  const splitLine = [
    'chr20',
    '100000',
    '100002',
    'CpG1',
    '0.82',
    '+',
    '3',
    '14',
    '17',
    '0',
    '17',
    'C/C',
    '20',
    '0.99',
    'REF',
  ]

  const result = featureData({
    splitLine,
    refName: 'chr20',
    start: 100000,
    end: 100002,
    uniqueId: 'r-1',
    scoreColumn: '',
    ...withNames(rastairNames),
  })

  it('scales beta_est (0-1) to a 0-100 methylation percentage', () => {
    expect(result.score).toBeCloseTo(82)
    expect(result.fraction_modified).toBeCloseTo(82)
  })

  it('maps rastair counts onto the shared bedMethyl fields', () => {
    expect(result.code).toBe('m')
    expect(result.strand).toBe(1)
    expect(result.n_mod).toBe('14')
    expect(result.n_canonical).toBe('3')
    expect(result.n_valid_cov).toBe('17')
  })
})
