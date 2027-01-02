import VcfParser from '@gmod/vcf'

import VcfFeature from './index.ts'
import {
  getMinimalDesc,
  getSOTermAndDescription,
  makeAlleleLabeler,
  makeSimpleAltString,
} from './util.ts'

const defaultHeader =
  '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tSAMPLE'

function createFeature(line: string) {
  const parser = new VcfParser({ header: defaultHeader })
  const variant = parser.parseLine(line)
  return new VcfFeature({ parser, variant, id: 'testid' })
}

function createParser() {
  return new VcfParser({ header: defaultHeader })
}

test('test usage of the VcfFeature', () => {
  const parser = new VcfParser({
    header:
      '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tBAMs/caudaus.sorted.sam',
  })
  const line =
    'lcl|Scaffald_1\t80465\trs118266897\tR\tA\t29\tPASS\tNS=3;0,14;AF=0.5;DB;112;PG2.1'
  const variant = parser.parseLine(line)
  const f = new VcfFeature({ parser, variant, id: 'myuniqueid' })

  expect(f.id()).toEqual('myuniqueid')
  expect(f.get('name')).toEqual('rs118266897')
})

test('INS feature with END less than start', () => {
  const f = createFeature('chr1\t100\trs123\tR\tA\t29\tPASS\tEND=1;SVTYPE=INS')

  expect(f.get('start')).toEqual(99)
  expect(f.get('end')).toEqual(100)
})

test('DEL feature with END info field', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DEL>\t29\tPASS\tEND=1000;SVTYPE=DEL',
  )

  expect(f.get('start')).toEqual(99)
  expect(f.get('end')).toEqual(1000)
  expect(f.get('description')).toEqual('<DEL>')
})

test('TRA feature with CHR2 and END info', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<TRA>\t29\tPASS\tCHR2=chr8;END=45000;SVTYPE=TRA',
  )

  expect(f.get('start')).toEqual(99)
  expect(f.get('description')).toEqual('<TRA> chr8:45,000')
  expect(f.get('type')).toEqual('translocation')
})

test('TRA feature without CHR2/END info', () => {
  const f = createFeature('chr1\t100\trs123\tR\t<TRA>\t29\tPASS\tSVTYPE=TRA')

  expect(f.get('start')).toEqual(99)
  expect(f.get('description')).toEqual('<TRA>')
  expect(f.get('type')).toEqual('translocation')
})

test('DEL feature with SVLEN when END not available', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DEL>\t29\tPASS\tSVLEN=500;SVTYPE=DEL',
  )

  expect(f.get('start')).toEqual(99)
  expect(f.get('end')).toEqual(600)
  expect(f.get('description')).toEqual('<DEL> 500bp')
})

describe('INFO.END on a record without a symbolic ALT', () => {
  test('a gVCF reference block with no ALT spans to END', () => {
    const f = createFeature(
      'chr1\t10001\t.\tT\t.\t0\tLowGQX\tEND=10003\tGT\t0/0',
    )
    expect(f.get('start')).toEqual(10000)
    expect(f.get('end')).toEqual(10003)
  })

  test('a plain sequence ALT keeps REF length whatever END says', () => {
    const f = createFeature('chr1\t100\t.\tA\tG\t.\t.\tEND=150')
    expect(f.get('end')).toEqual(100)
  })

  test('a record never draws shorter than its REF', () => {
    const reference = createFeature('chr1\t100\t.\tACG\t.\t.\t.\tEND=101')
    const symbolic = createFeature('chr1\t100\t.\tACG\t<INS>\t.\t.\tEND=101')
    expect(reference.get('end')).toEqual(102)
    expect(symbolic.get('end')).toEqual(102)
  })

  test('an END at or before POS is ignored', () => {
    const f = createFeature('chr1\t100\t.\tAC\t.\t.\t.\tEND=50')
    expect(f.get('end')).toEqual(101)
  })

  test('a breakend whose END names the mate stays at REF length', () => {
    const f = createFeature('chr1\t100\t.\tN\tN]chr2:5000]\t.\t.\tEND=5000')
    expect(f.get('end')).toEqual(100)
  })

  test('a single breakend keeps REF length', () => {
    const f = createFeature('chr1\t100\t.\tN\t.N\t.\t.\tEND=5000')
    expect(f.get('end')).toEqual(100)
  })

  test.each(['<TRA>', '<CTX>', '<BND>'])(
    'a %s stays at POS whatever END says',
    alt => {
      const f = createFeature(
        `chr1\t100\t.\tN\t${alt}\t.\t.\tEND=5000;CHR2=chr2`,
      )
      expect(f.get('end')).toEqual(100)
    },
  )

  test('a breakend beside a sequence allele keeps REF length', () => {
    const f = createFeature('chr1\t100\t.\tN\tG,N]chr2:5000]\t.\t.\tEND=500')
    expect(f.get('end')).toEqual(100)
  })
})

test('SVLEN alone spans what the END the spec computes from it would', () => {
  const svlen = createFeature(
    'chr2\t321682\t.\tT\t<DEL>\t6\tPASS\tSVTYPE=DEL;SVLEN=-205',
  )
  const end = createFeature(
    'chr2\t321682\t.\tT\t<DEL>\t6\tPASS\tSVTYPE=DEL;END=321887;SVLEN=-205',
  )

  expect(svlen.get('start')).toEqual(end.get('start'))
  expect(svlen.get('end')).toEqual(end.get('end'))
  expect(svlen.get('end')).toEqual(321887)
})

test('one SVLEN shared by an insertion and a deletion spans the deletion', () => {
  const f = createFeature('chr1\t100\t.\tN\t<INS>,<DEL>\t29\tPASS\tSVLEN=500')
  expect(f.get('end')).toEqual(600)
})

test('an insertion beside <NON_REF> spans its one reference base', () => {
  const f = createFeature(
    'chr1\t100\t.\tN\t<INS>,<NON_REF>\t29\tPASS\tSVLEN=300',
  )
  expect(f.get('end')).toEqual(100)
})

test('DUP feature with SVLEN shows size', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DUP>\t29\tPASS\tSVLEN=1000;SVTYPE=DUP',
  )

  expect(f.get('description')).toEqual('<DUP> 1Kbp')
})

test('INS feature with SVLEN when END not available', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<INS>\t29\tPASS\tSVLEN=500;SVTYPE=INS',
  )

  expect(f.get('start')).toEqual(99)
  expect(f.get('end')).toEqual(100)
  expect(f.get('description')).toEqual('<INS> 500bp')
})

// VCF 4.5 makes a <CNV:TR> record's SVLEN the reference allele's length, the
// same for every ALT; each allele's own length is its runs' RB summed.
test('each tandem repeat allele is labelled by its own runs, not by SVLEN', () => {
  const f = createFeature(
    'chr6\t160616002\tKIV-2\tA\t<CNV:TR>,<CNV:TR>\t.\t.\tSVLEN=30751,30751;RN=2,1;RUS=ACGTACGTAC,ACGTTCGTAC,ACGTACGTAC;RUC=2,3,9;RB=20,29,90',
  )

  expect(f.get('end')).toEqual(160616002 + 30751)
  expect(f.get('description')).toEqual('<CNV:TR> 49bp,<CNV:TR> 90bp')
})

test('a tandem repeat allele that states no runs is left bare', () => {
  const f = createFeature(
    'chr6\t160616002\tKIV-2\tA\t<CNV:TR>,<CNV:TR>\t.\t.\tSVLEN=30751,30751',
  )

  expect(f.get('description')).toEqual('<CNV:TR>,<CNV:TR>')
})

test('DEL with missing SVLEN falls back to REF length instead of NaN end', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DEL>\t29\tPASS\tSVLEN=.;SVTYPE=DEL',
  )

  expect(f.get('start')).toEqual(99)
  expect(f.get('end')).toEqual(100)
})

test('DEL with missing END falls back to SVLEN', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DEL>\t29\tPASS\tEND=.;SVLEN=500;SVTYPE=DEL',
  )

  expect(f.get('end')).toEqual(600)
})

test('symbolic END at or before POS falls through instead of inverting the span', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DEL>\t29\tPASS\tEND=50;SVTYPE=DEL',
  )

  expect(f.get('start')).toEqual(99)
  expect(f.get('end')).toEqual(100)
})

test('bogus END still falls back to SVLEN', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DEL>\t29\tPASS\tEND=50;SVLEN=500;SVTYPE=DEL',
  )

  expect(f.get('end')).toEqual(600)
})

test('zero SVLEN falls back to REF length', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<DEL>\t29\tPASS\tSVLEN=0;SVTYPE=DEL',
  )

  expect(f.get('end')).toEqual(100)
})

test('malformed breakend ALT does not throw', () => {
  const f = createFeature('chr1\t100\trs123\tG\tG[\t29\tPASS\tSVTYPE=BND')

  expect(f.get('type')).toEqual('breakend')
  expect(f.get('start')).toEqual(99)
})

test('multiple SVs', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\t<INVDUP>,<INV>\t29\tPASS\tEND=1000;SVTYPE=DEL',
  )

  expect(f.get('description')).toEqual('<INVDUP>,<INV>')
})

test('BND', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\tG[ctgA:34200[\t29\tPASS\tEND=1000;SVTYPE=BND',
  )

  expect(f.get('description')).toEqual('G[ctgA:34200[')
})

test('multiple BND', () => {
  const f = createFeature(
    'chr1\t100\trs123\tR\tG[ctgA:34200[,G[ctgA:44200[\t29\tPASS\tEND=1000;SVTYPE=BND',
  )

  expect(f.get('description')).toEqual('G[ctgA:34200[,G[ctgA:44200[')
})

test('multiple SNV', () => {
  const f = createFeature('chr1\t100\trs123\tG\tA,C\t29\tPASS\t.')

  expect(f.get('description')).toEqual('G -> A,C')
})

test('insertion with symbolic allele', () => {
  const f = createFeature('chr1\t100\trs123\tG\tAT,<*>\t29\tPASS\t.')

  expect(f.get('description')).toEqual('G -> AT,<*>')
})

test('mixed deletion and insertion', () => {
  const f = createFeature('chr1\t100\trs123\tATC\tT,ATCGGGG\t29\tPASS\t.')

  expect(f.get('description')).toEqual('ATC -> T,ATCGGGG')
})

// A sequence-resolved SV reads as a symbolic one, its class and size, rather
// than as an abbreviated REF -> ALT ("1.93Kbp -> T").
describe('a sequence-resolved structural allele', () => {
  const del = 'A'.repeat(1926)
  test('a deletion reads as its class and the bases it removes', () => {
    const f = createFeature(`chr1\t100\tdel1\t${del}\tA\t29\tPASS\t.`)
    expect(f.get('description')).toEqual('<DEL> 1.93Kbp')
  })
  test('an insertion reads as the bases it adds', () => {
    const f = createFeature(
      `chr1\t100\tins1\tA\tA${'C'.repeat(312)}\t29\tPASS\t.`,
    )
    expect(f.get('description')).toEqual('<INS> 312bp')
  })
  test('an inversion, which changes no length, reads as REF', () => {
    const inv = 'ACGT'.repeat(100)
    const rev = 'TGCA'.repeat(100)
    const f = createFeature(
      `chr1\t100\tinv1\t${inv}\t${rev}\t29\tPASS\tSVTYPE=INV`,
    )
    expect(f.get('description')).toEqual('<INV> 400bp')
  })
  test('a small allele beside one keeps its REF -> ALT', () => {
    const f = createFeature(`chr1\t100\tma1\t${del}\tA,${del}T\t29\tPASS\t.`)
    expect(f.get('description')).toEqual('<DEL> 1.93Kbp,1.93Kbp -> 1.93Kbp')
  })
})

test('mixed symbolic and SNV', () => {
  const f = createFeature('chr1\t100\trs123\tG\tA,T,<DEL>\t29\tPASS\t.')

  expect(f.get('description')).toEqual('G -> A,T,<DEL>')
})

test('multiple symbolic ALT', () => {
  const f = createFeature('chr1\t100\trs123\tG\t<DEL>,<INS>,<DUP>\t29\tPASS\t.')

  expect(f.get('description')).toEqual('<DEL>,<INS>,<DUP>')
})

test('multiple insertions of varying lengths', () => {
  const f = createFeature(
    'chr1\t100\trs123\tA\tAA,AAA,AAAA,AAAAA,AAAAAA\t29\tPASS\t.',
  )

  expect(f.get('description')).toMatchSnapshot()
})

test('impact is the most severe SnpEff or VEP tier, read on demand', () => {
  const annotated = createFeature(
    'chr1\t100\t.\tG\tA\t29\tPASS\tANN=A|missense_variant|MODERATE|GENE,A|stop_gained|HIGH|GENE',
  )
  const plain = createFeature('chr1\t100\t.\tG\tA\t29\tPASS\t.')

  expect(annotated.get('impact')).toBe('HIGH')
  expect(plain.get('impact')).toBeUndefined()
  expect('impact' in annotated.toJSON()).toBe(false)
})

test('svType is the structural class, carried through toJSON', () => {
  const del = createFeature('chr1\t100\t.\tG\t<DEL:ME:ALU>\t29\tPASS\t.')
  const snv = createFeature('chr1\t100\t.\tG\tA\t29\tPASS\t.')

  expect(del.get('svType')).toBe('DEL')
  expect(del.toJSON().svType).toBe('DEL')
  expect(snv.get('svType')).toBeUndefined()
  expect('svType' in snv.toJSON()).toBe(false)
})

// VCF 4.3 spec example 1.1: . in ALT field indicates monomorphic reference
test('null ALT', () => {
  const f = createFeature('chr1\t100\trs123\tG\t.\t29\tPASS\t.')

  expect(f.toJSON()).toMatchSnapshot()
})

test('getSOTermAndDescription returns correct SO term for symbolic alleles', () => {
  const parser = createParser()
  const soTerm = (alt: string) => getSOTermAndDescription('N', [alt], parser)[0]

  expect(soTerm('<DEL>')).toBe('deletion')
  expect(soTerm('<INS>')).toBe('insertion')
  expect(soTerm('<DUP>')).toBe('duplication')
  expect(soTerm('<INV>')).toBe('inversion')
  expect(soTerm('<CNV>')).toBe('copy_number_variation')
  expect(soTerm('<TRA>')).toBe('translocation')
  expect(soTerm('<DUP:TANDEM>')).toBe('tandem_duplication')
  expect(soTerm('<INS:ME>')).toBe('insertion')
  expect(soTerm('<UNKNOWN>')).toBe('variant')
  expect(soTerm('<UNKNOWN:FOO>')).toBe('variant')
})

test('getSOTermAndDescription uses header-declared ALT ids', () => {
  const parser = new VcfParser({
    header: `##ALT=<ID=FOO,Description="custom class">\n${defaultHeader}`,
  })

  // ##ALT is keyed by the bare id, so the lookup has to strip the brackets
  expect(getSOTermAndDescription('N', ['<FOO>'], parser)[0]).toBe(
    'sequence_variant',
  )
  // a declared subtype still prefers the parent term over the vaguer fallback
  expect(getSOTermAndDescription('N', ['<INS:ME>'], parser)[0]).toBe(
    'insertion',
  )
})

test('getSOTermAndDescription - spanning deletion allele is not an SNV', () => {
  const parser = createParser()

  expect(getSOTermAndDescription('A', ['*'], parser)).toEqual([
    'sequence_variant',
    'A -> *',
  ])
  expect(getSOTermAndDescription('A', ['T', '*'], parser)[0]).toBe(
    'SNV,sequence_variant',
  )
})

test('getSOTermAndDescription maps integer copy-number alleles', () => {
  const parser = createParser()
  const soTerm = (alt: string) => getSOTermAndDescription('N', [alt], parser)[0]

  expect(soTerm('<CN0>')).toBe('copy_number_variation')
  expect(soTerm('<CN3>')).toBe('copy_number_variation')
  expect(soTerm('<CN12>')).toBe('copy_number_variation')
})

test('getMinimalDesc - SNV returns just alt', () => {
  expect(getMinimalDesc('A', 'T')).toEqual('T')
})

test('getMinimalDesc - a spanning deletion is named, whatever the REF', () => {
  expect(getMinimalDesc('A', '*')).toEqual('spanning deletion')
  expect(getMinimalDesc('ACGT', '*')).toEqual('spanning deletion')
})

test('getMinimalDesc - short indel shows bases', () => {
  expect(getMinimalDesc('ACGT', 'A')).toEqual('ACGT -> A')
})

test('getMinimalDesc - mid-length allele under threshold still shows bases', () => {
  expect(getMinimalDesc('ACGTACGT', 'A')).toEqual('ACGTACGT -> A')
})

test('getMinimalDesc - long indel shows bp counts per side', () => {
  expect(getMinimalDesc('ACGTACGTACGT', 'A')).toEqual('12bp -> A')
  expect(getMinimalDesc('ACGTACGTACGT', 'ACGTACGTACGT')).toEqual('12bp -> 12bp')
})

test('getMinimalDesc - symbolic returns alt as-is', () => {
  expect(getMinimalDesc('A', '<DEL>')).toEqual('<DEL>')
})

const altString = (genotype: string, ref: string, alt: string[]) =>
  makeSimpleAltString(genotype, makeAlleleLabeler(ref, alt))

test('makeSimpleAltString - phased heterozygous', () => {
  expect(altString('0|1', 'A', ['T'])).toEqual('ref(A)|T')
})

test('makeSimpleAltString - a reference call with no REF bases', () => {
  expect(altString('0', '', ['<DEL>'])).toEqual('ref')
})

test('makeSimpleAltString - unphased ref/ref', () => {
  expect(altString('0/0', 'A', ['T'])).toEqual('ref(A)/ref(A)')
})

test('makeSimpleAltString - missing allele', () => {
  expect(altString('./1', 'A', ['T'])).toEqual('./T')
})

test('makeSimpleAltString - multi-allelic', () => {
  expect(altString('1/2', 'A', ['T', 'G'])).toEqual('T/G')
})

test('makeSimpleAltString - ref/alt under threshold consistently shown as bases', () => {
  expect(altString('0/1', 'ACGTACGT', ['T'])).toEqual(
    'ref(ACGTACGT)/ACGTACGT -> T',
  )
})

test('makeSimpleAltString - long ref shown as bp count on both sides', () => {
  expect(altString('0/1', 'ACGTACGTACGT', ['T'])).toEqual('ref(12bp)/12bp -> T')
})

test('makeSimpleAltString - two ALTs of one length are told apart', () => {
  const alt = ['CAG', 'CAA'].map(unit => `A${unit.repeat(5)}`)
  expect(altString('0/1', 'A', alt)).toEqual('ref(A)/A -> 16bp (ALT 1)')
  expect(altString('1/2', 'A', alt)).toEqual(
    'A -> 16bp (ALT 1)/A -> 16bp (ALT 2)',
  )
})

test('makeSimpleAltString - ref 10+ chars shown as bp count', () => {
  expect(altString('0/0', 'ACGTACGTAC', [])).toEqual('ref(10bp)/ref(10bp)')
})

test('a record with a sequence ALT beside a symbolic one spans its REF', () => {
  const f = createFeature(
    'chr1\t100\t.\tACGTACGT\tA,<INS>\t29\tPASS\tSVLEN=.,300',
  )
  expect(f.get('end')).toEqual(107)
})

describe('the site fields every display reads', () => {
  const header =
    '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tS1\tS2\tS3\tS4'
  const feature = (genotypes: string) => {
    const parser = new VcfParser({ header })
    const variant = parser.parseLine(
      `chr1\t100\t.\tA\tG\t50\tPASS\t.\tGT\t${genotypes}`,
    )
    return new VcfFeature({ parser, variant, id: 'v' })
  }

  test('minorAlleleFrequency and missingness count every sample', () => {
    const f = feature('0/0\t0/1\t1/1\t./.')
    expect(f.get('minorAlleleFrequency')).toBeCloseTo(0.5)
    expect(f.get('missingness')).toBeCloseTo(0.25)
  })

  test('a site with no called allele has no frequency', () => {
    const f = feature('./.\t./.\t./.\t./.')
    expect(f.get('minorAlleleFrequency')).toBeUndefined()
    expect(f.get('missingness')).toBe(1)
  })

  test('a sites-only record answers neither', () => {
    const parser = new VcfParser({
      header: '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
    })
    const variant = parser.parseLine('chr1\t100\t.\tA\tG\t50\tPASS\t.')
    const f = new VcfFeature({ parser, variant, id: 'v' })
    expect(f.get('minorAlleleFrequency')).toBeUndefined()
    expect(f.get('missingness')).toBeUndefined()
  })
})
