import {
  admitsSeveralCytosineContexts,
  cytosineContextBit,
  cytosineContextLevelOf,
  cytosineContextMask,
  matchesCytosineContext,
  matchesCytosineContextMask,
} from './cytosineContext.ts'

import type {
  CytosineContextLevel,
  CytosineContexts,
} from './cytosineContext.ts'

const matches = (
  seq: string,
  pos: number,
  isReverse: boolean,
  contexts: CytosineContexts,
) =>
  matchesCytosineContextMask(seq, pos, isReverse, cytosineContextMask(contexts))

const COMPLEMENT: Record<string, string> = { A: 'T', T: 'A', C: 'G', G: 'C' }

// Reads the level's letters off the template one character at a time, sharing
// no code with the mask matcher it checks.
const spelledOut = (
  seq: string,
  pos: number,
  isReverse: boolean,
  level: CytosineContextLevel,
) =>
  level.split('').every((letter, i) => {
    const stored = (seq[isReverse ? pos - i : pos + i] ?? '').toUpperCase()
    const base = isReverse ? (COMPLEMENT[stored] ?? '') : stored
    return letter === 'H'
      ? 'ACT'.includes(base) && base !== ''
      : base === letter
  })

describe('matchesCytosineContext forward strand', () => {
  // seq index:  0123456
  //             A C G C A C T  -> 'ACGCACT'
  const seq = 'ACGCACT'

  test('CpG matches C followed by G', () => {
    expect(matchesCytosineContext(seq, 1, false, 'CG')).toBe(true) // C@1,G@2
    expect(matchesCytosineContext(seq, 3, false, 'CG')).toBe(false) // C@3,A@4
  })

  test('CHG matches C, H (A/C/T), then G', () => {
    // C@3, A@4 (H), C@5 ... not G -> false; build a CHG explicitly
    expect(matchesCytosineContext('CAG', 0, false, 'CHG')).toBe(true)
    expect(matchesCytosineContext('CGG', 0, false, 'CHG')).toBe(false) // 2nd is G, not H
    expect(matchesCytosineContext('CAA', 0, false, 'CHG')).toBe(false) // 3rd not G
  })

  test('CHH matches C then two H', () => {
    expect(matchesCytosineContext('CAT', 0, false, 'CHH')).toBe(true)
    expect(matchesCytosineContext('CAG', 0, false, 'CHH')).toBe(false) // 3rd is G
    expect(matchesCytosineContext('CGT', 0, false, 'CHH')).toBe(false) // 2nd is G
  })

  test('all matches any cytosine regardless of neighbours', () => {
    expect(matchesCytosineContext('CAA', 0, false, 'all')).toBe(true)
    expect(matchesCytosineContext('GAA', 0, false, 'all')).toBe(false)
  })

  test('runs off the end of the sequence -> no match', () => {
    expect(matchesCytosineContext('AC', 1, false, 'CG')).toBe(false) // no base after C
  })
})

describe('matchesCytosineContext reverse strand', () => {
  // Reverse reads are matched in stored-sequence space: read backwards from pos
  // and complement. A template CpG (C-G) appears as G@pos preceded by C@pos-1.
  test('CpG: G preceded by C', () => {
    expect(matchesCytosineContext('CG', 1, true, 'CG')).toBe(true) // compl(G)=C, compl(C)=G
    expect(matchesCytosineContext('AG', 1, true, 'CG')).toBe(false)
  })

  test('CHG: stored C, H-complement, G reading backwards', () => {
    // template C-H-G  -> stored (revcomp space) reads pos,pos-1,pos-2 complemented
    // pick stored 'CAG' read at pos=2: compl(G)=C(✓C), compl(A)=T(H ✓), compl(C)=G(✓G)
    expect(matchesCytosineContext('CAG', 2, true, 'CHG')).toBe(true)
    // stored 'CCG' at pos2: compl(G)=C, compl(C)=G -> not H -> false
    expect(matchesCytosineContext('CCG', 2, true, 'CHG')).toBe(false)
  })

  test('CHH: stored, two H complements reading backwards', () => {
    // stored 'AAG' at pos2: compl(G)=C(✓), compl(A)=T(H✓), compl(A)=T(H✓)
    expect(matchesCytosineContext('AAG', 2, true, 'CHH')).toBe(true)
    // stored 'CAG' at pos2: 3rd compl(C)=G -> not H -> false
    expect(matchesCytosineContext('CAG', 2, true, 'CHH')).toBe(false)
  })

  test('runs off the start of the sequence -> no match', () => {
    expect(matchesCytosineContext('CG', 0, true, 'CG')).toBe(false) // no base before pos 0
  })
})

// Both callers hand this a different case: `getMethBins` passes the read's SEQ,
// which BAM stores upper-case, while `extractBisulfite` passes the LOWER-cased
// reference. Every case above is upper-case, so the mixed-case rule was
// unpinned — and the predicate now folds case arithmetically rather than
// through `toLowerCase`.
describe('matchesCytosineContext case folding', () => {
  test('lower-case sequence matches exactly as upper-case does', () => {
    expect(matchesCytosineContext('cg', 0, false, 'CG')).toBe(true)
    expect(matchesCytosineContext('ca', 0, false, 'CG')).toBe(false)
    expect(matchesCytosineContext('cag', 0, false, 'CHG')).toBe(true)
    expect(matchesCytosineContext('cat', 0, false, 'CHH')).toBe(true)
    expect(matchesCytosineContext('cg', 1, true, 'CG')).toBe(true)
    expect(matchesCytosineContext('cag', 2, true, 'CHG')).toBe(true)
  })

  test('mixed case matches', () => {
    expect(matchesCytosineContext('cG', 0, false, 'CG')).toBe(true)
    expect(matchesCytosineContext('Cg', 0, false, 'CG')).toBe(true)
  })
})

// N is a base the reference and the read both carry, and it complements to
// nothing — so it matches neither the cytosine nor an H, on either strand.
describe('matchesCytosineContext ambiguous bases', () => {
  test('N never satisfies a pattern position', () => {
    expect(matchesCytosineContext('NG', 0, false, 'CG')).toBe(false)
    expect(matchesCytosineContext('CN', 0, false, 'CG')).toBe(false)
    expect(matchesCytosineContext('CNG', 0, false, 'CHG')).toBe(false)
    expect(matchesCytosineContext('nn', 0, false, 'all')).toBe(false)
    expect(matchesCytosineContext('CN', 1, true, 'CG')).toBe(false)
    expect(matchesCytosineContext('NG', 1, true, 'CG')).toBe(false)
  })
})

describe('a set of contexts', () => {
  test('CHG + CHH matches both and not CpG, on either strand', () => {
    const nonCpg = ['CHG', 'CHH'] as const
    expect(matches('CAG', 0, false, nonCpg)).toBe(true)
    expect(matches('CAT', 0, false, nonCpg)).toBe(true)
    expect(matches('CGT', 0, false, nonCpg)).toBe(false)
    expect(matches('CAG', 2, true, nonCpg)).toBe(true)
    expect(matches('AAG', 2, true, nonCpg)).toBe(true)
    expect(matches('CG', 1, true, nonCpg)).toBe(false)
  })

  test('CHG + CHH drops a C,H the sequence ends or Ns before the third base', () => {
    expect(matches('CA', 0, false, ['CHG', 'CHH'])).toBe(false)
    expect(matches('CAN', 0, false, ['CHG', 'CHH'])).toBe(false)
    expect(matches('AG', 1, true, ['CHG', 'CHH'])).toBe(false)
  })

  test('all three take every cytosine, as all does, the unsettled ones included', () => {
    const every = ['CG', 'CHG', 'CHH'] as const
    expect(matches('CA', 0, false, every)).toBe(true)
    expect(matches('CN', 0, false, every)).toBe(true)
    expect(matches('C', 0, false, every)).toBe(true)
    expect(matches('G', 0, true, every)).toBe(true)
    expect(matches('NA', 0, false, every)).toBe(false)
    expect(cytosineContextMask(every)).toBe(cytosineContextMask('all'))
  })

  test('a subset matches the union of its levels at every position', () => {
    const seq = 'CGCAGCATCAcgcagcatCNCANCGNcA'
    const subsets = [
      ['CG'],
      ['CHG'],
      ['CHH'],
      ['CG', 'CHG'],
      ['CG', 'CHH'],
      ['CHG', 'CHH'],
    ] as const
    for (const subset of subsets) {
      for (const isReverse of [false, true]) {
        for (let pos = 0; pos < seq.length; pos++) {
          expect(matches(seq, pos, isReverse, subset)).toBe(
            subset.some(level => spelledOut(seq, pos, isReverse, level)),
          )
        }
      }
    }
  })

  test('an empty set matches nothing', () => {
    expect(matches('CG', 0, false, [])).toBe(false)
  })
})

test('a mask admits several contexts only past one level', () => {
  const several = (contexts: CytosineContexts) =>
    admitsSeveralCytosineContexts(cytosineContextMask(contexts))
  expect(several('CG')).toBe(false)
  expect(several(['CHG'])).toBe(false)
  expect(several('CHH')).toBe(false)
  expect(several([])).toBe(false)
  expect(several(['CHG', 'CHH'])).toBe(true)
  expect(several(['CG', 'CHG'])).toBe(true)
  expect(several('all')).toBe(true)
})

describe('cytosineContextBit', () => {
  const LEVELS = ['CG', 'CHG', 'CHH'] as const
  const seq = 'CGCAGCATCAcgcagcatCNCANCGNcAGC'

  test('names the level the template spells, under every set admitting it, on both strands', () => {
    const sets: readonly (readonly CytosineContextLevel[] | 'all')[] = [
      ['CG'],
      ['CHG'],
      ['CHH'],
      ['CG', 'CHG'],
      ['CHG', 'CHH'],
      'all',
    ]
    for (const contexts of sets) {
      const mask = cytosineContextMask(contexts)
      for (const isReverse of [false, true]) {
        for (let pos = 0; pos < seq.length; pos++) {
          const spelled = LEVELS.find(level =>
            spelledOut(seq, pos, isReverse, level),
          )
          const admitted =
            spelled !== undefined &&
            (contexts === 'all' || contexts.includes(spelled))
          expect(
            cytosineContextLevelOf(
              cytosineContextBit(seq, pos, isReverse, mask),
            ),
          ).toBe(admitted ? spelled : undefined)
        }
      }
    }
  })

  test('an unsettled cytosine under all is a match that names no level', () => {
    const all = cytosineContextMask('all')
    for (const [s, pos, isReverse] of [
      ['CA', 0, false],
      ['CN', 0, false],
      ['AG', 1, true],
    ] as const) {
      const bit = cytosineContextBit(s, pos, isReverse, all)
      expect(bit).not.toBe(0)
      expect(cytosineContextLevelOf(bit)).toBeUndefined()
    }
  })

  test('a base that is no cytosine is 0', () => {
    expect(cytosineContextBit('GA', 0, false, cytosineContextMask('all'))).toBe(
      0,
    )
    expect(cytosineContextLevelOf(0)).toBeUndefined()
  })
})
