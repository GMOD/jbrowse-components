import { methylated5mC } from '@jbrowse/core/ui/theme'
import { SimpleFeature } from '@jbrowse/core/util'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { cytosineContextLevelOf } from '@jbrowse/modifications-utils'

import { getModificationCallName } from '../../shared/modificationData.ts'
import { dropBisulfiteConversions, extractBisulfite } from './extract.ts'

import type {
  MismatchData,
  ModificationEntry,
} from '../../shared/webglRpcTypes.ts'
import type { CytosineContexts } from '@jbrowse/modifications-utils'

// reference (lowercase, as the worker lowercases it). Cytosine contexts:
//   index: 0 1 2 3 4 5 6 7 8 9 10 11
//   base:  a c g a c a g a c a t  t
//   pos1 C followed by G            -> CpG
//   pos4 C, A, then G (pos6)        -> CHG
//   pos8 C, A, then T              -> CHH
// On the bottom strand the G at pos2 is the CpG partner; the G at pos6 is a CHG.
const REF = 'acgacagacatt'

const METH_COLOR = cssColorToABGR(methylated5mC)
const isMeth = (e: ModificationEntry) => e.color === METH_COLOR

function run(
  opts: { strand: number; flags: number; seq: string },
  context: CytosineContexts,
  twoColor = true,
  callCounts = new Map<number, number>(),
) {
  const out: ModificationEntry[] = []
  const feature = new SimpleFeature({
    uniqueId: 'r1',
    refName: 'ctg',
    start: 0,
    end: REF.length,
    strand: opts.strand,
    CIGAR: `${REF.length}M`,
    seq: opts.seq,
    flags: opts.flags,
  })
  extractBisulfite(
    feature,
    0,
    0,
    opts.strand,
    { refName: 'ctg', start: 0, end: REF.length, assemblyName: 'a' },
    REF,
    0,
    context,
    twoColor,
    out,
    callCounts,
  )
  return out
}

describe('extractBisulfite forward read (examines reference C)', () => {
  // read C=methylated, T=unmethylated at each reference cytosine
  // pos1 C(meth), pos4 T(unmeth), pos8 C(meth)
  const fwd = { strand: 1, flags: 0, seq: 'ACGATAGACATT' }

  test('CpG: methylated call at pos1', () => {
    const out = run(fwd, 'CG')
    expect(out.map(e => e.position)).toEqual([1])
    expect(isMeth(out[0]!)).toBe(true)
  })

  test('CHG: unmethylated call at pos4', () => {
    const out = run(fwd, 'CHG')
    expect(out.map(e => e.position)).toEqual([4])
    expect(isMeth(out[0]!)).toBe(false)
  })

  test('CHH: methylated call at pos8', () => {
    const out = run(fwd, 'CHH')
    expect(out.map(e => e.position)).toEqual([8])
    expect(isMeth(out[0]!)).toBe(true)
  })

  test('all contexts: three calls', () => {
    expect(run(fwd, 'all').map(e => e.position)).toEqual([1, 4, 8])
  })

  test('a set of contexts calls each of its levels', () => {
    expect(run(fwd, ['CHG', 'CHH']).map(e => e.position)).toEqual([4, 8])
    expect(run(fwd, ['CG', 'CHH']).map(e => e.position)).toEqual([1, 8])
    expect(run(fwd, ['CG', 'CHG', 'CHH']).map(e => e.position)).toEqual([
      1, 4, 8,
    ])
  })
})

describe('reverse read (flip -> examines reference G)', () => {
  // examine genomic G: read G=methylated, A=unmethylated
  // pos2 G(meth, CpG partner), pos6 A(unmeth, CHG partner)
  const rev = { strand: -1, flags: 16, seq: 'ACGACAAACATT' }

  test('CpG: methylated call at the G of pos2', () => {
    const out = run(rev, 'CG')
    expect(out.map(e => e.position)).toEqual([2])
    expect(isMeth(out[0]!)).toBe(true)
  })

  test('CHG: unmethylated call at pos6', () => {
    const out = run(rev, 'CHG')
    expect(out.map(e => e.position)).toEqual([6])
    expect(isMeth(out[0]!)).toBe(false)
  })

  test('a set of contexts calls each of its levels on the bottom strand', () => {
    expect(run(rev, ['CHG', 'CHH']).map(e => e.position)).toEqual([6])
    expect(run(rev, ['CG', 'CHH']).map(e => e.position)).toEqual([2])
    expect(run(rev, ['CG', 'CHG']).map(e => e.position)).toEqual([2, 6])
  })
})

describe('second-of-pair forward read flips to reference G', () => {
  // forward strand but second-of-pair => flip (reverse XOR secondOfPair = true)
  // so it examines reference G just like a reverse read
  const r2 = { strand: 1, flags: 0x1 | 0x80, seq: 'ACGACAAACATT' }

  test('CpG: methylated call at pos2 despite forward strand', () => {
    const out = run(r2, 'CG')
    expect(out.map(e => e.position)).toEqual([2])
    expect(isMeth(out[0]!)).toBe(true)
  })
})

test('non-C/T read base at a reference C is not called', () => {
  // reference C at pos1, but the read shows G (a SNP) -> not informative
  const out = run({ strand: 1, flags: 0, seq: 'AGGATAGACATT' }, 'CG')
  expect(out).toHaveLength(0)
})

describe('single-color mode (twoColor false) draws methylated only', () => {
  // pos1 C(meth), pos4 T(unmeth), pos8 C(meth) across all contexts
  const fwd = { strand: 1, flags: 0, seq: 'ACGATAGACATT' }

  test('drops the unmethylated call, keeps the methylated ones', () => {
    const out = run(fwd, 'all', false)
    expect(out.map(e => e.position)).toEqual([1, 8])
    expect(out.every(isMeth)).toBe(true)
  })

  test('two-color keeps the unmethylated call for comparison', () => {
    expect(run(fwd, 'all', true).map(e => e.position)).toEqual([1, 4, 8])
  })

  test('the call tally counts the unmethylated site either way', () => {
    // The coverage denominator is a measurement, so pos4 is counted even though
    // single-color mode paints nothing there.
    const single = new Map<number, number>()
    run(fwd, 'all', false, single)
    const two = new Map<number, number>()
    run(fwd, 'all', true, two)
    expect([...single]).toEqual([
      [1, 1],
      [4, 1],
      [8, 1],
    ])
    expect([...single]).toEqual([...two])
  })
})

describe('each call carries the context of the cytosine it reads', () => {
  const TOP = 'ACGATAGACATT'
  const BOTTOM = 'ACGACAAACATT'
  const contextsOf = (opts: { strand: number; flags: number; seq: string }) =>
    run(opts, 'all').map(e => [
      e.position,
      cytosineContextLevelOf(e.context ?? 0),
    ])

  test('read 1 forward and both reads of a 97/145 pair read the top strand', () => {
    const top = [
      [1, 'CG'],
      [4, 'CHG'],
      [8, 'CHH'],
    ]
    expect(contextsOf({ strand: 1, flags: 0, seq: TOP })).toEqual(top)
    expect(contextsOf({ strand: 1, flags: 97, seq: TOP })).toEqual(top)
    expect(contextsOf({ strand: -1, flags: 145, seq: TOP })).toEqual(top)
  })

  test('a flag-16 read and a forward read 2 read the bottom strand', () => {
    const bottom = [
      [2, 'CG'],
      [6, 'CHG'],
    ]
    expect(contextsOf({ strand: -1, flags: 16, seq: BOTTOM })).toEqual(bottom)
    expect(contextsOf({ strand: 1, flags: 161, seq: BOTTOM })).toEqual(bottom)
  })

  const namesOf = (contexts: CytosineContexts) =>
    run({ strand: 1, flags: 0, seq: TOP }, contexts).map(e => [
      e.context,
      getModificationCallName(e.modType, e.noMod ?? false, e.context),
    ])

  test('the CpG default and a level alone ship no context, so hover reads as before', () => {
    expect(namesOf('CG')).toEqual([[0, '5mC']])
    expect(namesOf(['CHG'])).toEqual([[0, 'Unmodified C']])
  })

  test('Non-CpG names the level of each call', () => {
    expect(namesOf(['CHG', 'CHH']).map(([, name]) => name)).toEqual([
      'Unmodified C (CHG)',
      '5mC (CHH)',
    ])
  })

  test('a narrower set keeps the level of each call it admits', () => {
    expect(
      run({ strand: 1, flags: 0, seq: TOP }, ['CHG', 'CHH']).map(e =>
        cytosineContextLevelOf(e.context ?? 0),
      ),
    ).toEqual(['CHG', 'CHH'])
  })
})

describe('dropBisulfiteConversions', () => {
  const mismatch = (position: number, base: string): MismatchData => ({
    readIndex: 0,
    position,
    base: base.charCodeAt(0),
    strand: 1,
    qual: 30,
  })

  const readFeature = (strand: number, flags: number) =>
    new SimpleFeature({
      uniqueId: 'r1',
      refName: 'ctg',
      start: 0,
      end: REF.length,
      strand,
      flags,
    })

  function drop(strand: number, flags: number, mismatches: MismatchData[]) {
    dropBisulfiteConversions(
      readFeature(strand, flags),
      strand,
      mismatches,
      0,
      REF,
      0,
    )
    return mismatches.map(m => m.position)
  }

  // pos4 c->T is the forward read's conversion; pos2 g->A and pos0 a->T are
  // real differences on that strand
  const reads = () => [mismatch(0, 'T'), mismatch(2, 'A'), mismatch(4, 'T')]

  test('forward read 1 drops reference C read as T in every context', () => {
    expect(drop(1, 0, reads())).toEqual([0, 2])
  })

  test('reverse read 1 drops reference G read as A instead', () => {
    expect(drop(-1, 16, reads())).toEqual([0, 4])
  })

  test('forward read 2 converts the other strand, like a reverse read 1', () => {
    expect(drop(1, 128, reads())).toEqual([0, 4])
  })

  test('leaves the mismatches of earlier reads alone', () => {
    const mismatches = [mismatch(4, 'T'), ...reads()]
    dropBisulfiteConversions(readFeature(1, 0), 1, mismatches, 1, REF, 0)
    expect(mismatches.map(m => m.position)).toEqual([4, 0, 2])
  })
})
