import SimpleFeature from './simpleFeature.ts'
import {
  junctionEnds,
  junctionRecordOf,
  svClassOf,
  svClassOfAlt,
  svClassOfToken,
} from './svAlt.ts'

function vcf(alts: string[], info: Record<string, unknown[]> = {}) {
  return new SimpleFeature({
    uniqueId: 'v',
    refName: 'chr1',
    start: 999,
    end: 1000,
    ALT: alts,
    INFO: info,
  })
}

function paired(fields: Record<string, unknown>) {
  return new SimpleFeature({
    uniqueId: 'p',
    refName: 'chr1',
    start: 10,
    end: 20,
    ...fields,
  })
}

test('a breakend reads both directions off its ALT', () => {
  expect(junctionEnds(vcf(['N[chr2:2000[']))).toEqual({
    own: { refName: 'chr1', pos: 999, keeps: -1 },
    mate: { refName: 'chr2', pos: 1999, keeps: 1 },
  })
})

test('a record with two alleles reads the one it is asked for', () => {
  const feature = vcf(['N[chr2:2000[', ']chr3:5000]N'])
  expect(junctionEnds(feature)?.mate.refName).toBe('chr2')
  expect(junctionEnds(feature, ']chr3:5000]N')?.mate).toEqual({
    refName: 'chr3',
    pos: 4999,
    keeps: -1,
  })
})

test('a deletion keeps the sequence outside it and a duplication the sequence inside', () => {
  expect(junctionEnds(vcf(['<DEL>'], { END: [1500] }))).toEqual({
    own: { refName: 'chr1', pos: 999, keeps: -1 },
    mate: { refName: 'chr1', pos: 1500, keeps: 1 },
  })
  expect(junctionEnds(vcf(['<DUP:TANDEM>'], { END: [1500] }))).toEqual({
    own: { refName: 'chr1', pos: 1000, keeps: 1 },
    mate: { refName: 'chr1', pos: 1499, keeps: -1 },
  })
})

test('a copy-number allele joins what the deletion or duplication it states does', () => {
  const info = { END: [1500] }
  const record = vcf(['<CN0>', '<CN1>', '<CN2>', '<CN3>'], info)
  const del = junctionEnds(vcf(['<DEL>'], info))
  const dup = junctionEnds(vcf(['<DUP>'], info))
  expect(del).toBeDefined()
  expect(junctionEnds(record)).toEqual(del)
  expect(junctionEnds(record, '<CN1>')).toBeUndefined()
  expect(junctionEnds(record, '<CN2>')).toEqual(dup)
  expect(junctionEnds(record, '<CN3>')).toEqual(dup)
  expect(
    junctionEnds(vcf(['<CN0>', '<CN2>'], { SVLEN: [300, 700] }), '<CN2>')?.mate
      .pos,
  ).toBe(1699)
})

function bnd(pos: number, alt: string) {
  return new SimpleFeature({
    uniqueId: 'b',
    refName: 'chr1',
    start: pos - 1,
    end: pos,
    ALT: [alt],
  })
}

// POS 1000 is the padding base and END 1500 the last base spanned
test.each([
  ['a deletion', vcf(['<DEL>'], { END: [1500] }), bnd(1000, 'N[chr1:1501[')],
  [
    'a deletion stating only SVLEN',
    vcf(['<DEL>'], { SVLEN: [-500] }),
    bnd(1000, 'N[chr1:1501['),
  ],
  [
    'a tandem duplication',
    vcf(['<DUP:TANDEM>'], { END: [1500] }),
    bnd(1001, ']chr1:1500]N'),
  ],
  [
    'an inversion whose STRANDS keeps the sequence left of both ends',
    vcf(['<INV>'], { CHR2: ['chr1'], END: [1500], STRANDS: ['++'] }),
    bnd(1000, 'N]chr1:1500]'),
  ],
  [
    'an inversion whose STRANDS keeps the sequence right of both ends',
    vcf(['<INV>'], { CHR2: ['chr1'], END: [1500], STRANDS: ['--'] }),
    bnd(1001, '[chr1:1501[N'),
  ],
  [
    'a copy-number loss stating STRANDS',
    vcf(['<CNV>'], { CHR2: ['chr1'], END: [1500], STRANDS: ['+-'] }),
    bnd(1000, 'N[chr1:1501['),
  ],
  [
    'a translocation, whose POS and END are its breakpoints',
    vcf(['<TRA>'], { CHR2: ['chr5'], END: [300], STRANDS: ['-+'] }),
    bnd(1000, ']chr5:300]N'),
  ],
])(
  '%s puts its ends where its breakend spelling does',
  (_, symbolic, breakend) => {
    expect(junctionEnds(symbolic)).toEqual(junctionEnds(breakend))
  },
)

test('a symbolic allele whose ends name no side stays on its padding and last spanned bases', () => {
  expect(junctionEnds(vcf(['<INV>'], { END: [1500] }))).toEqual({
    own: { refName: 'chr1', pos: 999, keeps: 0 },
    mate: { refName: 'chr1', pos: 1499, keeps: 0 },
  })
})

// VCF 4.5 made END a computed field, so a file may state only SVLEN, one
// value per ALT and read as its absolute value
test('a symbolic allele with no END ends SVLEN bases past POS', () => {
  expect(junctionEnds(vcf(['<DEL>'], { SVLEN: [500] }))?.mate.pos).toBe(1500)
  expect(junctionEnds(vcf(['<DEL>'], { SVLEN: [-500] }))?.mate.pos).toBe(1500)
  expect(
    junctionEnds(vcf(['<DEL>'], { END: [1200], SVLEN: [500] }))?.mate.pos,
  ).toBe(1200)
  const repeat = vcf(['<CNV:TR>', '<CNV:TR>'], { SVLEN: [300, 700] })
  expect(junctionEnds(repeat, '<CNV:TR>', 1)?.mate.pos).toBe(1699)
  expect(junctionEnds(vcf(['<INS>'], { SVLEN: [500] }))).toBeUndefined()
})

test('a symbolic allele whose END is at or before POS ends where its SVLEN does, as its drawn span does', () => {
  expect(
    junctionEnds(vcf(['<DEL>'], { END: [900], SVLEN: [-50] }))?.mate.pos,
  ).toBe(1050)
  expect(junctionEnds(vcf(['<INV>'], { END: [1000] }))?.mate.pos).toBe(999)
  expect(junctionEnds(vcf(['<INV>'], { END: [999] }))).toBeUndefined()
})

test.each(['<TRA>', '<CTX>', '<BND>'])('a %s names its mate', alt => {
  const mate = (info: Record<string, unknown>) =>
    junctionEnds(vcf([alt], { CHR2: ['chr5'], ...info }))?.mate
  expect(mate({ END: [300] })).toMatchObject({ refName: 'chr5', pos: 299 })
  // as gnomAD writes it, END on the record's own contig
  expect(mate({ END: [1001], END2: [300] })).toMatchObject({
    refName: 'chr5',
    pos: 299,
  })
})

test('a translocation at its own position with no CHR2 names no mate', () => {
  const record = vcf(['<BND>'], {})
  const own = record.get('start') + 1
  expect(junctionEnds(vcf(['<BND>'], { END: [own] }))).toBeUndefined()
})

test('a translocation takes its directions from STRANDS, and none without it', () => {
  const tra = (info: Record<string, unknown[]>) =>
    junctionEnds(vcf(['<TRA>'], { CHR2: ['chr5'], END: [300], ...info }))
  expect(tra({ STRANDS: ['+-'] })).toEqual({
    own: { refName: 'chr1', pos: 999, keeps: -1 },
    mate: { refName: 'chr5', pos: 299, keeps: 1 },
  })
  expect([tra({})?.own.keeps, tra({})?.mate.keeps]).toEqual([0, 0])
})

test('a BEDPE row puts each junction on the block edge its strand names', () => {
  expect(
    junctionEnds(
      paired({
        strand: 1,
        mate: { refName: 'chr2', start: 30, end: 40, strand: -1 },
      }),
    ),
  ).toEqual({
    own: { refName: 'chr1', pos: 19, keeps: -1 },
    mate: { refName: 'chr2', pos: 30, keeps: 1 },
  })
})

// Sniffles writes `1 564465 564465 MT 3917 3917 … - +`: each end a point
test('a zero-width BEDPE end joins at its own position, whichever strand it names', () => {
  expect(
    junctionEnds(
      paired({
        start: 564465,
        end: 564465,
        strand: -1,
        mate: { refName: 'MT', start: 3917, end: 3917, strand: 1 },
      }),
    ),
  ).toEqual({
    own: { refName: 'chr1', pos: 564465, keeps: 1 },
    mate: { refName: 'MT', pos: 3917, keeps: -1 },
  })
  expect(
    junctionEnds(
      paired({
        start: 564465,
        end: 564465,
        strand: 1,
        mate: { refName: 'MT', start: 3917, end: 3917, strand: -1 },
      }),
    ),
  ).toEqual({
    own: { refName: 'chr1', pos: 564465, keeps: -1 },
    mate: { refName: 'MT', pos: 3917, keeps: 1 },
  })
})

test('a stated direction outranks a strand', () => {
  const ends = junctionEnds(
    paired({
      strand: 1,
      mateDirection: 1,
      mate: { refName: 'chr2', start: 30, end: 40, strand: -1 },
    }),
  )
  expect(ends?.own).toEqual({ refName: 'chr1', pos: 10, keeps: 1 })
})

// PAF's strand is the query's orientation against the target, not a side of
// either block, and its mate states none.
test('a strand on one end only names no side, and the blocks face each other', () => {
  expect(
    junctionEnds(
      paired({ strand: -1, mate: { refName: 'chr1', start: 30, end: 40 } }),
    ),
  ).toEqual({
    own: { refName: 'chr1', pos: 19, keeps: 0 },
    mate: { refName: 'chr1', pos: 30, keeps: 0 },
  })
})

test('with no strands, two blocks on one contig spelled in different case face each other', () => {
  expect(
    junctionEnds(
      paired({
        start: 10,
        end: 20,
        mate: { refName: 'CHR1', start: 30, end: 40 },
      }),
    ),
  ).toEqual({
    own: { refName: 'chr1', pos: 19, keeps: 0 },
    mate: { refName: 'CHR1', pos: 30, keeps: 0 },
  })
})

test('with no strands, two blocks on different contigs each join at their start', () => {
  expect(
    junctionEnds(
      paired({
        start: 5000,
        end: 6000,
        mate: { refName: 'chr2', start: 30, end: 40 },
      }),
    ),
  ).toEqual({
    own: { refName: 'chr1', pos: 5000, keeps: 0 },
    mate: { refName: 'chr2', pos: 30, keeps: 0 },
  })
})

test('a record naming no other end has none', () => {
  expect(junctionEnds(vcf(['A']))).toBeUndefined()
  expect(junctionEnds(paired({}))).toBeUndefined()
})

test('an insertion names no other end, whether it writes END or SVLEN', () => {
  expect(junctionEnds(vcf(['<INS>'], { END: [1000] }))).toBeUndefined()
  expect(junctionEnds(vcf(['<INS>'], { SVLEN: [300] }))).toBeUndefined()
  expect(junctionEnds(vcf(['<INS:ME:ALU>'], { END: [1000] }))).toBeUndefined()
})

describe('svClassOfToken', () => {
  test.each([
    ['DEL:ME:ALU', 'DEL'],
    ['dup:tandem', 'DUP'],
    ['INS:ME', 'INS'],
    ['CNV:TR', 'TR'],
    ['STR12', 'TR'],
    ['VNTR', 'TR'],
    ['TRA', 'BND'],
    ['CTX', 'BND'],
    ['INVDUP', 'CPX'],
    ['INV:DUP', 'CPX'],
    ['h2hINV', 'INV'],
    ['CHROMOTHRIPSIS', 'CPX'],
    ['CN0', 'DEL'],
    ['CN1', 'CNV'],
    ['CN3', 'DUP'],
    ['DUP/INS', 'OTHER'],
    ['.', ''],
  ])('%s is %s', (token, cls) => {
    expect(svClassOfToken(token)).toBe(cls)
  })
})

describe('svClassOfAlt', () => {
  test('a symbolic allele names its own class over SVTYPE', () => {
    expect(svClassOfAlt('<DEL>', { info: { SVTYPE: ['DUP'] } })).toBe('DEL')
  })
  test('a breakend takes the event its record declares', () => {
    expect(svClassOfAlt('N[chr2:100[', { info: { SVTYPE: ['DEL'] } })).toBe(
      'DEL',
    )
    expect(svClassOfAlt('N[chr2:100[', { info: { SVTYPE: ['BND'] } })).toBe(
      'BND',
    )
    expect(
      svClassOfAlt('N[chr2:100[', {
        info: { EVENTTYPE: ['INV'], SVTYPE: ['BND'] },
      }),
    ).toBe('INV')
  })
  test('a sequence allele is structural by its length against REF', () => {
    expect(svClassOfAlt('A'.repeat(60), { ref: 'A' })).toBe('INS')
    expect(svClassOfAlt('A', { ref: 'A'.repeat(60) })).toBe('DEL')
    expect(svClassOfAlt('T', { ref: 'A' })).toBe('')
  })
  test('the allele its caller names reads its own entry of a per-allele field', () => {
    const info = { EVENTTYPE: ['DEL', 'INV'] }
    expect(svClassOfAlt('N[chr2:100[', { info, alleleIndex: 1 })).toBe('INV')
  })
  test('an allele standing for any other names nothing', () => {
    expect(svClassOfAlt('<NON_REF>')).toBe('')
  })
})

describe('svClassOf', () => {
  const record = (ALT: string[], INFO: Record<string, unknown[]> = {}) =>
    new SimpleFeature({
      uniqueId: 'r',
      refName: 'chr1',
      start: 0,
      end: 1,
      ALT,
      INFO,
      REF: 'A',
    })
  test('losses and gains of one segment are a copy-number variant', () => {
    expect(svClassOf(record(['<DEL>', '<DUP>']))).toBe('CNV')
    expect(svClassOf(record(['<CN0>', '<CN2>']))).toBe('CNV')
  })
  test('alleles that otherwise disagree are other', () => {
    expect(svClassOf(record(['<DEL>', '<INV>']))).toBe('OTHER')
  })
  test('a record with no allele reads its SVTYPE', () => {
    expect(svClassOf(record([], { SVTYPE: ['INV'] }))).toBe('INV')
  })
  test('a small variant is not structural', () => {
    expect(svClassOf(record(['T']))).toBe('')
    expect(svClassOf(record([`A${'C'.repeat(48)}`]))).toBe('')
  })
  test('a sequence allele takes its SVTYPE where its length says nothing', () => {
    const noRef = new SimpleFeature({
      uniqueId: 'r',
      refName: 'chr1',
      start: 0,
      end: 1,
      ALT: ['ACGT'],
      INFO: { SVTYPE: ['DEL'] },
    })
    expect(svClassOf(noRef)).toBe('DEL')
  })
  // a decomposed pangenome callset spells its SVs as plain sequence alleles
  // with no symbolic ALT and no SVTYPE
  test('two SV-sized insertions are one insertion', () => {
    expect(
      svClassOf(record([`A${'C'.repeat(60)}`, `A${'G'.repeat(60)}`])),
    ).toBe('INS')
  })
  test('an allele standing for any other leaves the record its others', () => {
    expect(svClassOf(record(['<NON_REF>']))).toBe('')
    expect(svClassOf(record(['<DEL>', '<*>']))).toBe('DEL')
  })
  test('a spanning deletion is no deletion of this record, however long its REF', () => {
    const REF = 'A'.repeat(60)
    const longRef = (ALT: string[], INFO = {}) =>
      new SimpleFeature({
        uniqueId: 'v',
        refName: 'chr1',
        start: 0,
        end: 60,
        REF,
        ALT,
        INFO,
      })
    expect(svClassOf(longRef(['*']))).toBe('')
    expect(svClassOf(longRef(['*'], { SVTYPE: ['DEL'] }))).toBe('')
    expect(svClassOf(longRef([`C${REF.slice(1)}`, '*']))).toBe('')
    expect(svClassOf(longRef(['<DUP>', '*']))).toBe('DUP')
    expect(svClassOf(longRef(['A', '*']))).toBe('DEL')
  })
})

describe('junctionRecordOf', () => {
  test('carries junctionEnds for every record that names another end', () => {
    for (const record of [
      vcf(['N[chr2:2000[']),
      vcf(['<TRA>'], { CHR2: ['chr5'], END: [300] }),
      vcf(['<DEL>'], { END: [1500] }),
      paired({ mate: { refName: 'chr2', start: 50, end: 60 } }),
    ]) {
      expect(junctionRecordOf(record)).toEqual({
        id: record.id(),
        refName: 'chr1',
        start: record.get('start'),
        end: record.get('end'),
        ...junctionEnds(record),
      })
    }
  })
  test('names the record at the other end by its MATEID', () => {
    expect(
      junctionRecordOf(vcf(['N[chr2:2000['], { MATEID: ['b2'] }))?.mateId,
    ).toBe('b2')
  })
  test('reads past a spanning deletion listed ahead of the SV', () => {
    const info = { SVLEN: ['.', -500] }
    const record = junctionRecordOf(vcf(['*', '<DEL>'], info))
    expect(record?.own).toEqual({ refName: 'chr1', pos: 999, keeps: -1 })
    expect(record?.mate).toEqual({ refName: 'chr1', pos: 1500, keeps: 1 })
    expect(junctionRecordOf(vcf(['*']))).toBeUndefined()
  })
  test('is undefined for a record with one end', () => {
    expect(junctionRecordOf(vcf(['T']))).toBeUndefined()
    expect(junctionRecordOf(vcf(['<INS>'], { SVLEN: [500] }))).toBeUndefined()
    expect(junctionRecordOf(vcf(['G.']))).toBeUndefined()
  })
})
