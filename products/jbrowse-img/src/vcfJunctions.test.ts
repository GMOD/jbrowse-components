import { recordAllele, recordFlank, recordSortColumn } from './batch.ts'
import { parseVcfJunctions } from './vcfJunctions.ts'

function vcf(...lines: string[]) {
  return [
    '##fileformat=VCFv4.2',
    '##contig=<ID=chr3,length=198295559>',
    '##contig=<ID=chr12,length=133275309>',
    '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
    ...lines,
  ].join('\n')
}

describe('parseVcfJunctions', () => {
  it('reads a breakend whose ALT carries inserted sequence', () => {
    // The case a regex over one base of context drops in silence, and the one
    // COLO829's own callset is mostly made of. Delegated to @gmod/vcf.
    const { records } = parseVcfJunctions(
      vcf(
        'chr3\t25359111\ta1\tG\tGTGATGGATTCA[chr12:72273112[\t.\tPASS\tSVTYPE=BND',
      ),
    )
    expect(records).toHaveLength(1)
    expect(records[0]!.loci).toEqual([
      { refName: 'chr3', start: 25359110, end: 25359111 },
      { refName: 'chr12', start: 72273111, end: 72273112 },
    ])
  })

  it('writes the mate contig in the file’s own spelling, not the ALT’s', () => {
    // Callers upper-case it in the bracket. `CHR12` is not a region the assembly
    // has, so the panel renders empty rather than failing.
    const { records } = parseVcfJunctions(
      vcf('chr3\t25359111\ta1\tG\tG[CHR12:72273112[\t.\tPASS\tSVTYPE=BND'),
    )
    expect(records[0]!.loci[1]!.refName).toBe('chr12')
  })

  it('collapses a reciprocal breakend pair into one junction', () => {
    const { records, merged } = parseVcfJunctions(
      vcf(
        'chr3\t25359111\ta1\tG\tGTGATGGATTCA[CHR12:72273112[\t.\tPASS\tSVTYPE=BND',
        'chr12\t72273112\ta0\tG\t]CHR3:25359111]TGAATCCATCAG\t.\tPASS\tSVTYPE=BND',
      ),
    )
    expect(records).toHaveLength(1)
    expect(merged).toEqual(['line 6 (a0) with line 5 (a1)'])
  })

  it('collapses a pair the caller disagrees with itself about by a base', () => {
    const { records } = parseVcfJunctions(
      vcf(
        'chr3\t25359111\ta1\tG\tG[CHR12:72273112[\t.\tPASS\tSVTYPE=BND',
        'chr12\t72273114\ta0\tG\t]CHR3:25359109]T\t.\tPASS\tSVTYPE=BND',
      ),
    )
    expect(records).toHaveLength(1)
  })

  it('pairs halves a homology sets apart by their MATEID', () => {
    const { records } = parseVcfJunctions(
      vcf(
        'chr3\t1000\ta1\tG\tG[chr12:5040[\t.\tPASS\tSVTYPE=BND;MATEID=a0',
        'chr12\t5000\ta0\tG\t]chr3:1040]G\t.\tPASS\tSVTYPE=BND;MATEID=a1',
      ),
    )
    expect(records.map(r => r.name)).toEqual(['a1'])
  })

  it('keeps records of two joined samples apart that reuse one pair of IDs', () => {
    // each sample's other half was filtered out
    const { records, merged } = parseVcfJunctions(
      vcf(
        'chr3\t100\tM:0\tG\tG[chr12:500[\t.\tPASS\tSVTYPE=BND;MATEID=M:1',
        'chr12\t700\tM:1\tG\t]chr3:9000]G\t.\tPASS\tSVTYPE=BND;MATEID=M:0',
      ),
    )
    expect(records.map(r => r.name)).toEqual(['M:0', 'M:1'])
    expect(merged).toEqual([])
  })

  it('keeps facing breakends apart whose MATEIDs name other records', () => {
    const { records } = parseVcfJunctions(
      vcf(
        'chr3\t300\ta\tG\tG[chr12:900[\t.\tPASS\tSVTYPE=BND;MATEID=x',
        'chr12\t900\tb\tG\t]chr3:300]G\t.\tPASS\tSVTYPE=BND;MATEID=y',
        'chr12\t905\tx\tG\t]chr3:300]G\t.\tPASS\tSVTYPE=BND;MATEID=a',
        'chr3\t305\ty\tG\tG[chr12:900[\t.\tPASS\tSVTYPE=BND;MATEID=b',
      ),
    )
    expect(records.map(r => r.name)).toEqual(['a', 'b'])
  })

  it.each(['new1', '.'])(
    'pairs halves by position once their IDs are rewritten to %s',
    id => {
      const { records } = parseVcfJunctions(
        vcf(
          `chr3\t300\t${id}\tG\tG[chr12:900[\t.\tPASS\tSVTYPE=BND;MATEID=x`,
          'chr12\t900\t.\tG\t]chr3:300]G\t.\tPASS\tSVTYPE=BND;MATEID=y',
        ),
      )
      expect(records).toHaveLength(1)
    },
  )

  it.each([
    [
      'a deletion and a duplication of one span',
      'chr3\t1000\ta\tN\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=2000',
      'chr3\t1000\tb\tN\t<DUP>\t.\tPASS\tSVTYPE=DUP;END=2000',
    ],
    [
      'two breakends leaving from one side',
      'chr3\t300\ta\tG\tG[chr12:1[\t.\tPASS\tSVTYPE=BND',
      'chr3\t308\tb\tG\tG[chr12:1[\t.\tPASS\tSVTYPE=BND',
    ],
    [
      'the two derivatives of a reciprocal translocation',
      'chr3\t300\ta\tG\tG[chr12:900[\t.\tPASS\tSVTYPE=BND',
      'chr12\t900\tb\tG\tG[chr3:300[\t.\tPASS\tSVTYPE=BND',
    ],
  ])('keeps %s as two calls', (_, a, b) => {
    const { records, merged } = parseVcfJunctions(vcf(a, b))
    expect(records.map(r => r.name)).toEqual(['a', 'b'])
    expect(merged).toEqual([])
  })

  it.each([
    ['<DEL>\t.\tPASS\tSVTYPE=DEL;SVLEN=-8000', 'chr3', 9000],
    ['<INV>\t.\tPASS\tSVTYPE=INV;SVLEN=8000', 'chr3', 9000],
    ['<DUP>\t.\tPASS\tSVLEN=8000', 'chr3', 9000],
    ['N[chr12:3000[\t.\tPASS\tMATEID=m2', 'chr12', 3000],
  ])(
    'draws both ends of %s, which has no END or no SVTYPE',
    (alt, ref, end) => {
      const { records, skipped } = parseVcfJunctions(
        vcf(`chr3\t1000\tv\tN\t${alt}`),
      )
      expect(skipped).toEqual([])
      expect(records[0]!.loci.map(l => [l.refName, l.end])).toEqual([
        ['chr3', 1000],
        [ref, end],
      ])
    },
  )

  it('reads a symbolic DEL/DUP/INV through INFO END', () => {
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\td\tN\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=2000'),
    )
    expect(records[0]!.loci).toEqual([
      { refName: 'chr3', start: 999, end: 1000 },
      { refName: 'chr3', start: 1999, end: 2000 },
    ])
  })

  it('matches END at the start of its own field, not inside CIEND', () => {
    // `END=(\d+)` unanchored also matches inside CIEND=5,10 and the first hit
    // wins, which puts the junction at position 5: a plausible locus, no
    // warning, wrong picture.
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\td\tN\t<DUP>\t.\tPASS\tSVTYPE=DUP;CIEND=5,10;END=9000'),
    )
    expect(records[0]!.loci[1]!.end).toBe(9000)
  })

  it('honours CHR2 when a caller writes an interchromosomal symbolic record', () => {
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\tt\tN\t<TRA>\t.\tPASS\tSVTYPE=INV;CHR2=chr12;END=9000'),
    )
    expect(records[0]!.loci[1]!.refName).toBe('chr12')
  })

  it('reads a Delly/LUMPY-style SVTYPE=TRA', () => {
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\tt\tN\t<TRA>\t.\tPASS\tSVTYPE=TRA;CHR2=chr12;END=9000'),
    )
    expect(records[0]!.loci).toEqual([
      { refName: 'chr3', start: 999, end: 1000 },
      { refName: 'chr12', start: 8999, end: 9000 },
    ])
  })

  it('keeps a record that names no second locus as the one it does name', () => {
    // half of a long-read germline callset is insertions
    const { records, skipped } = parseVcfJunctions(
      vcf(
        'chr3\t1000\ti\tN\t<INS>\t.\tPASS\tSVTYPE=INS',
        'chr3\t2000\ts\tN\tN.\t.\tPASS\tSVTYPE=BND',
      ),
    )
    expect(records.map(r => r.loci)).toEqual([
      [{ refName: 'chr3', start: 999, end: 1000 }],
      [{ refName: 'chr3', start: 1999, end: 2000 }],
    ])
    expect(skipped).toEqual([])
  })

  it('reads an insertion whose END is its own POS as one locus', () => {
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\ti\tN\t<INS>\t.\tPASS\tSVTYPE=INS;END=1000;SVLEN=312'),
    )
    expect(records[0]!.loci).toHaveLength(1)
  })

  it('keeps two insertions at one position as two calls', () => {
    const { records } = parseVcfJunctions(
      vcf(
        'chr3\t1000\ti1\tN\t<INS>\t.\tPASS\tSVTYPE=INS',
        'chr3\t1000\ti2\tN\t<INS>\t.\tPASS\tSVTYPE=INS',
      ),
    )
    expect(records.map(r => r.name)).toEqual(['i1', 'i2'])
  })

  it('does not mistake a symbolic mate placeholder for a contig', () => {
    // parseBreakend returns `<DEL>:1` for `G<DEL>`, i.e. a symbolic allele id
    // where a contig name belongs.
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\tp\tG\tG<DEL>\t.\tPASS\tSVTYPE=BND'),
    )
    expect(records[0]!.loci).toEqual([
      { refName: 'chr3', start: 999, end: 1000 },
    ])
  })

  it('draws a small variant over its REF, sorted at the variant', () => {
    const { records, skipped } = parseVcfJunctions(
      vcf(
        'chr3\t1000\tsnv\tA\tG\t.\tPASS\tDP=30',
        'chr3\t2000\t.\tACGT\tA\t.\tPASS\tDP=30',
        'chr3\t3000\t.\tA\tACC,<*>\t.\tPASS\tDP=30',
      ),
    )
    expect(skipped).toEqual([])
    expect(records).toEqual([
      {
        loci: [{ refName: 'chr3', start: 999, end: 1000 }],
        line: 5,
        name: 'snv',
        sort: { field: 'base', pos: 999 },
        alleleLength: 1,
        carried: { base: 'G' },
      },
      {
        loci: [{ refName: 'chr3', start: 1999, end: 2003 }],
        line: 6,
        sort: { field: 'base', pos: 2000 },
        alleleLength: 4,
        carried: { base: '*' },
      },
      {
        loci: [{ refName: 'chr3', start: 2999, end: 3000 }],
        line: 7,
        sort: { field: 'insertion', pos: 3000 },
        alleleLength: 3,
        carried: { minInsertion: 1, anywhere: false },
      },
    ])
  })

  it('sorts a symbolic deletion or insertion one panel holds as its spelled-out form', () => {
    const { records } = parseVcfJunctions(
      vcf(
        'chr3\t1000\td\tA\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=1072',
        'chr3\t3000\ti\tA\t<INS>\t.\tPASS\tSVTYPE=INS;END=3000;SVINSLEN=348',
        'chr3\t5000\tu\tA\t<DUP>\t.\tPASS\tSVTYPE=DUP;END=5900',
      ),
    )
    // no spelled-out allele to read base by base, so a junction's flank stands
    expect(records.map(r => recordFlank(r))).toEqual([500, 500, 500])
    expect(records.map(r => [r.sort, r.carried])).toEqual([
      // a deletion of SV size is a gap of half its length or more
      [
        { field: 'base', pos: 1000 },
        { base: '*', minDeletion: 36 },
      ],
      [
        { field: 'insertion', pos: 3000 },
        { minInsertion: 174, anywhere: true },
      ],
      [undefined, undefined],
    ])
    expect(records.map(r => recordAllele(r))).toEqual([
      { base: '*', minDeletion: 36 },
      { minInsertion: 174 },
      undefined,
    ])
    // an SV-sized insertion is counted and sorted across its window, and a
    // deletion inside its gap
    expect(records.map(r => recordSortColumn(r))).toEqual([
      { field: 'base', pos: 1018 },
      { field: 'insertion', pos: 3000, within: 500 },
      undefined,
    ])
    expect(recordSortColumn(records[1]!, 600)).toEqual({
      field: 'insertion',
      pos: 3000,
      within: 600,
    })
  })

  it('sorts a large deletion at a base its carriers cover when their gap starts late', () => {
    // COLO829's d_163: nanomonsv writes a delins at 105965875, and the three
    // tumor reads carrying it delete 1,496 bases from 105965878 (0-based)
    const { records } = parseVcfJunctions(
      vcf(
        'chr9	105965875	d_163	A	<DEL>	.	PASS	SVTYPE=DEL;END=105967374;SVLEN=-1499;SVINSLEN=5',
      ),
    )
    const { pos } = recordSortColumn(records[0]!, 600)!
    expect(pos).toBe(105965875 + 300)
    expect(pos).toBeGreaterThan(105965878)
    expect(pos).toBeLessThan(105965878 + 1496)
    expect(pos).toBeLessThan(105965875 + 600)
    expect(recordAllele(records[0]!)).toEqual({ base: '*', minDeletion: 750 })
  })

  it('reports a record with no SVTYPE and no bases in its ALT', () => {
    const { records, skipped } = parseVcfJunctions(
      vcf(
        'chr3\t1000\t.\tA\t<NON_REF>\t.\tPASS\tDP=30',
        'chr3\t2000\t.\tA\t.\t.\tPASS\tDP=30',
      ),
    )
    expect(records).toEqual([])
    expect(skipped).toHaveLength(2)
    expect(skipped[0]).toMatch(/no SVTYPE/)
  })

  it('keeps an SV spelling out its alleles on its two ends', () => {
    const { records } = parseVcfJunctions(
      vcf(
        `chr3\t1000\td\tA${'C'.repeat(900)}\tA\t.\tPASS\tSVTYPE=DEL;END=1900`,
      ),
    )
    expect(records[0]).toMatchObject({
      loci: [
        { refName: 'chr3', start: 999, end: 1000 },
        { refName: 'chr3', start: 1899, end: 1900 },
      ],
      sort: { field: 'base', pos: 1000 },
      alleleLength: 901,
    })
  })

  it('files a junction under the caller’s own ID', () => {
    // So an image traces back to the VCF row that produced it. The old
    // `junction_N` was outputName's leading index again, off by one from it.
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\tgridss12o\tN\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=2000'),
    )
    expect(records[0]!.name).toBe('gridss12o')
  })

  it('leaves a record with no ID unnamed, and joinable by its line', () => {
    const { records } = parseVcfJunctions(
      vcf('chr3\t1000\t.\tN\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=2000'),
    )
    expect(records[0]!.name).toBeUndefined()
    // four header lines in `vcf()`
    expect(records[0]!.line).toBe(5)
  })

  it('carries the caller’s EVENT, and the contig order its panels stack in', () => {
    const { records, refNames } = parseVcfJunctions(
      vcf(
        'chr12\t700\ta\tG\tG[chr3:900[\t.\tPASS\tSVTYPE=BND;EVENT=cluster_3',
        'chr3\t100\tb\tG\tG[chr10:500[\t.\tPASS\tSVTYPE=BND;EVENT=cluster_3',
        'chr3\t5000\tc\tN\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=9000',
      ),
    )
    expect(records.map(r => r.event)).toEqual([
      'cluster_3',
      'cluster_3',
      undefined,
    ])
    // the header's two; chr10 is only ever a mate, so no record files under it
    expect(refNames).toEqual(['chr3', 'chr12'])
  })

  it('canonicalizes a mate contig first seen before its own record', () => {
    // The map is filled WHILE the records are read, so reading it inside the
    // loop left `CHR12` uncanonical whenever it appeared before the record that
    // establishes `chr12` — and a header that names no contigs is what exposes
    // it. The panel then renders empty rather than failing.
    const { records } = parseVcfJunctions(
      [
        '##fileformat=VCFv4.2',
        '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
        'chr3\t100\ta\tG\tG[CHR12:200[\t.\tPASS\tSVTYPE=BND',
        'chr12\t900\tb\tG\tG[chr3:500[\t.\tPASS\tSVTYPE=BND',
      ].join('\n'),
    )
    expect(records.map(r => r.loci[1]!.refName)).toEqual(['chr12', 'chr3'])
  })

  it('drops a filtered record under passOnly, and reports it', () => {
    const { records, skipped } = parseVcfJunctions(
      vcf(
        'chr3\t1000\ta\tN\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=2000',
        'chr3\t5000\tb\tN\t<DEL>\t.\tLOW_QUAL\tSVTYPE=DEL;END=6000',
        // `.` is "no filter applied", which is a pass rather than a fail
        'chr3\t8000\tc\tN\t<DEL>\t.\t.\tSVTYPE=DEL;END=9000',
      ),
      { passOnly: true },
    )
    expect(records.map(r => r.name)).toEqual(['a', 'c'])
    expect(skipped[0]).toMatch(/FILTER is "LOW_QUAL"/)
  })
})
