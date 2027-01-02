import {
  methylated5hmC,
  methylated5mC,
  unmethylated5mC,
} from '@jbrowse/core/ui/theme'
import { SimpleFeature } from '@jbrowse/core/util'
import { cssColorToABGR, packAbgr } from '@jbrowse/core/util/colorBits'
import {
  cytosineContextLevelOf,
  detectSimplexModifications,
} from '@jbrowse/modifications-utils'

import {
  DEFAULT_BASES_FILTER,
  basesFilterOf,
} from '../../shared/basesFilter.ts'
import { getModificationCallName } from '../../shared/modificationData.ts'
import { layerForTest } from '../../shared/splitField.fixture.ts'
import { isMethylationView } from '../../shared/types.ts'
import { getColorForModification } from '../../util.ts'
import { extractMethylation, extractModifications } from './extract.ts'

import type { LayerSpec } from '../../shared/splitField.fixture.ts'
import type { ModificationEntry } from '../../shared/webglRpcTypes.ts'
import type { Region } from '@jbrowse/core/util'
import type { ModificationType } from '@jbrowse/modifications-utils'

// Forward read with one high-confidence 5mC (read pos 0) and one
// low-confidence 6mA (read pos 2). ML 230 -> ~0.90, ML 50 -> ~0.20.
function makeFeature() {
  return new SimpleFeature({
    uniqueId: 'r1',
    refName: 'ctgA',
    start: 100,
    end: 104,
    strand: 1,
    CIGAR: '4M',
    seq: 'CGAG',
    tags: { MM: 'C+m,0;A+a,0;', ML: [230, 50] },
  })
}

// Both extractors, gated the way `extractFeatureArrays` gates them
function drive(
  feature: SimpleFeature,
  spec: LayerSpec,
  region: Region,
  detected = new Set<string>(),
  seenModTypes = new Map<string, ModificationType>(),
) {
  const layer = layerForTest(spec)
  const out: ModificationEntry[] = []
  const modData = extractModifications(
    feature,
    0,
    100,
    1,
    region,
    layer,
    detected,
    seenModTypes,
    out,
  )
  if (isMethylationView(layer) && modData) {
    extractMethylation(0, 100, 1, region, modData, out, layer.filter)
  }
  return out
}

function run(layer: LayerSpec) {
  const detected = new Set<string>()
  const seenModTypes = new Map<string, ModificationType>()
  const out = drive(
    makeFeature(),
    layer,
    { start: 0, end: Number.MAX_SAFE_INTEGER } as Region,
    detected,
    seenModTypes,
  )
  return { detected, seenModTypes, out }
}

describe('extractModifications', () => {
  test('default mode renders all types above the threshold', () => {
    const { out, detected } = run({
      field: 'modifications',
      filter: basesFilterOf([{ field: 'probability', gte: 0.1 }]),
    })
    expect([...detected].sort()).toEqual(['a', 'm'])
    expect(out.map(m => m.modType).sort()).toEqual(['a', 'm'])
  })

  test('emits only the calls inside the region', () => {
    const out: ModificationEntry[] = []
    extractModifications(
      makeFeature(),
      0,
      100,
      1,
      { start: 101, end: 103 },
      layerForTest({
        field: 'modifications',
        filter: basesFilterOf([{ field: 'probability', gte: 0.1 }]),
      }),
      new Set<string>(),
      new Map<string, ModificationType>(),
      out,
    )
    expect(out.map(m => [m.position, m.modType])).toEqual([[102, 'a']])
  })

  test.each([false, true])(
    'a hard-clipped read with no MN draws and lists nothing, 2-color %s',
    unmodified => {
      const clipped = new SimpleFeature({
        ...makeFeature().toJSON(),
        CIGAR: '6H4M',
      })
      const detected = new Set<string>()
      const layer: LayerSpec = { field: 'modifications', unmodified }
      const region = { start: 0, end: Number.MAX_SAFE_INTEGER } as Region
      expect(drive(clipped, layer, region, detected)).toEqual([])
      expect([...detected]).toEqual([])
      expect(drive(makeFeature(), layer, region)).not.toEqual([])
    },
  )

  test('threshold hides low-probability calls', () => {
    const { out } = run({
      field: 'modifications',
      filter: basesFilterOf([{ field: 'probability', gte: 0.5 }]),
    })
    expect(out.map(m => m.modType)).toEqual(['m'])
  })

  test('a strict threshold hides the call at it, a non-strict one keeps it', () => {
    const feature = new SimpleFeature({
      ...makeFeature().toJSON(),
      tags: { MM: 'C+m,0;A+a,0;', ML: [230, 127] },
    })
    const atCall = (127 + 0.5) / 2.56
    const drawn = (thresholdStrict: boolean) =>
      drive(
        feature,
        {
          field: 'modifications',
          filter: basesFilterOf([
            {
              field: 'probability',
              [thresholdStrict ? 'gt' : 'gte']: atCall / 100,
            },
          ]),
        },
        { start: 0, end: Number.MAX_SAFE_INTEGER } as Region,
      ).map(m => m.modType)
    expect(drawn(false)).toEqual(['m', 'a'])
    expect(drawn(true)).toEqual(['m'])
  })

  test('a code filter renders only the listed type but still detects all', () => {
    const { out, detected } = run({
      field: 'modifications',
      filter: basesFilterOf([
        { field: 'probability', gte: 0.1 },
        { field: 'code', oneOf: ['a'] },
      ]),
    })
    expect(out.map(m => m.modType)).toEqual(['a'])
    // detection is unaffected — the menu still offers every detected type
    expect([...detected].sort()).toEqual(['a', 'm'])
  })

  test('seenModTypes collects strand/type pairs for global simplex resolution', () => {
    // The read carries C+m and A+a, both on '+' with no '-' partner, so both
    // resolve to simplex once detectSimplexModifications runs over the pairs.
    const { seenModTypes } = run({
      field: 'modifications',
      filter: basesFilterOf([{ field: 'probability', gte: 0.1 }]),
    })
    expect([...seenModTypes.keys()].sort()).toEqual(['+a', '+m'])
    const simplex = detectSimplexModifications([...seenModTypes.values()])
    expect([...simplex].sort()).toEqual(['a', 'm'])
  })

  test('an MN tag disagreeing with the read length ignores MM entirely', () => {
    const detected = new Set<string>()
    const out: ModificationEntry[] = []
    const clipped = new SimpleFeature({
      ...makeFeature().toJSON(),
      tags: { MM: 'C+m,0;A+a,0;', ML: [230, 50], MN: 10 },
    })
    extractModifications(
      clipped,
      0,
      100,
      1,
      { start: 0, end: Number.MAX_SAFE_INTEGER },
      layerForTest({
        field: 'modifications',
        filter: basesFilterOf([{ field: 'probability', gte: 0.1 }]),
      }),
      detected,
      new Map<string, ModificationType>(),
      out,
    )
    expect(detected.size).toBe(0)
    expect(out).toEqual([])
  })

  test('methylation mode picks one state per CpG; never paints unmethylated 5hmC', () => {
    // Forward read, 4 CpGs (C at read pos 0,2,4,6). ONT 5mCG_5hmCG models emit
    // a 5hmC probability at every CpG, so the read carries both C+m and C+h.
    // ML byte -> prob = (v+0.5)/256.
    //   CpG0: m=230(.90) h=10(.04)  -> 5mC methylated (red)
    //   CpG1: m=10(.04)  h=10(.04)  -> unmodified     (blue)
    //   CpG2: m=20(.08)  h=220(.86) -> 5hmC           (magenta)
    //   CpG3: m=200(.78) h=5(.02)   -> 5mC methylated (red)
    const feature = new SimpleFeature({
      uniqueId: 'meth1',
      refName: 'ctgA',
      start: 100,
      end: 108,
      strand: 1,
      CIGAR: '8M',
      seq: 'CGCGCGCG',
      tags: {
        MM: 'C+m?,0,0,0,0;C+h?,0,0,0,0;',
        ML: [230, 10, 20, 200, 10, 10, 220, 5],
      },
    })
    const layer = layerForTest({ field: 'modifications', unmodified: true })
    const out: ModificationEntry[] = []
    const region = { refName: 'ctgA', start: 100, end: 108 } as Region
    const modData = extractModifications(
      feature,
      0,
      100,
      1,
      region,
      layer,
      new Set<string>(),
      new Map<string, ModificationType>(),
      out,
    )!
    extractMethylation(0, 100, 1, region, modData, out, DEFAULT_BASES_FILTER)

    // exactly one mark per CpG, no purple unmethylated-5hmC flooding
    expect(out.map(m => m.position)).toEqual([100, 102, 104, 106])
    expect(out[0]!.color).toBe(cssColorToABGR(methylated5mC))
    expect(out[1]!.color).toBe(cssColorToABGR(unmethylated5mC))
    expect(out[2]!.color).toBe(cssColorToABGR(methylated5hmC))
    expect(out[3]!.color).toBe(cssColorToABGR(methylated5mC))
    // unmethylated cytosine reports the no-mod confidence, not 1-hProb purple
    expect(out[1]!.modType).toBe('m')
    expect(out[1]!.prob).toBeCloseTo(1 - (10.5 + 10.5) / 256, 5)
  })

  test('5hmC packs one color in the by-type and the two-color views', () => {
    const feature = new SimpleFeature({
      uniqueId: 'hmc1',
      refName: 'ctgA',
      start: 100,
      end: 102,
      strand: 1,
      CIGAR: '2M',
      seq: 'CG',
      tags: { MM: 'C+m?,0;C+h?,0;', ML: [20, 220] },
    })
    const region = { refName: 'ctgA', start: 100, end: 102 } as Region
    const colorAt100 = (unmodified: boolean) =>
      drive(feature, { field: 'modifications', unmodified }, region).find(
        m => m.position === 100,
      )?.color
    expect(colorAt100(false)).toBe(colorAt100(true))
    expect(colorAt100(true)).toBe(cssColorToABGR(methylated5hmC))
  })

  test('twoColor draws a non-cytosine call as by type, never blue', () => {
    const above = run({
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'probability', gte: 0.1 }]),
    }).out
    const a = above.find(m => m.modType === 'a')!
    expect(a.color).toBe(cssColorToABGR(getColorForModification('a')))
    expect(a.noMod).toBe(false)
    expect(a.prob).toBeCloseTo((50 + 0.5) / 256, 5)

    const below = run({ field: 'modifications', unmodified: true }).out
    expect(below.map(m => m.modType)).toEqual(['m'])
    expect(below[0]!.color).toBe(packAbgr(255, 0, 0, 255))
  })
})

// The fill view, driven the way `extractFeatureArrays` drives it: the MM/ML
// paint and the cytosine walk are two calls that between them cover a read's
// types once each. Both bugs below were in the seam between them.
function runFill(feature: SimpleFeature, layer: LayerSpec) {
  return drive(feature, layer, {
    refName: 'ctgA',
    start: 100,
    end: 120,
  } as Region)
}

// Forward read, 4 CpGs at read pos 0,2,4,6, called by both C+m and C+h.
//   CpG0: m=230(.90) h=10(.04)  -> 5mC
//   CpG1: m=10(.04)  h=10(.04)  -> unmodified
//   CpG2: m=20(.08)  h=220(.86) -> 5hmC
//   CpG3: m=200(.78) h=5(.02)   -> 5mC
function makeMethFeature() {
  return new SimpleFeature({
    uniqueId: 'meth2',
    refName: 'ctgA',
    start: 100,
    end: 108,
    strand: 1,
    CIGAR: '8M',
    seq: 'CGCGCGCG',
    tags: {
      MM: 'C+m?,0,0,0,0;C+h?,0,0,0,0;',
      ML: [230, 10, 20, 200, 10, 10, 220, 5],
    },
  })
}

// The ML tag is optional: a listed call is a modification, of a likelihood the
// file does not give.
describe('a read with MM calls and no ML tag', () => {
  // CpGs at 100, 102, 104 and 106, the first and third called
  const read = (MM: string) =>
    new SimpleFeature({
      uniqueId: 'noMl',
      refName: 'ctgA',
      start: 100,
      end: 108,
      strand: 1,
      CIGAR: '8M',
      seq: 'CGCGCGCG',
      tags: { MM },
    })

  test.each([undefined, 0.1, 0.99])(
    'draws its calls as modified, over a threshold of %s',
    gte => {
      const out = runFill(read('C+m,0,1;'), {
        field: 'modifications',
        filter:
          gte === undefined
            ? undefined
            : basesFilterOf([{ field: 'probability', gte }]),
      })
      expect(out.map(m => [m.position, m.modType, m.prob, m.noMod])).toEqual([
        [100, 'm', 1, false],
        [104, 'm', 1, false],
      ])
    },
  )

  // no flag and '.' say the skipped cytosines are unmodified, '?' that nothing
  // is known of them
  test.each([
    ['C+m,0,1;', [102, 106]],
    ['C+m.,0,1;', [102, 106]],
    ['C+m?,0,1;', []],
  ])('%s in the 2-color view', (MM, unmodified) => {
    const out = runFill(read(MM), { field: 'modifications', unmodified: true })
    expect(out.filter(m => !m.noMod).map(m => m.position)).toEqual([100, 104])
    expect(out.filter(m => m.noMod).map(m => m.position)).toEqual(unmodified)
    expect(out.find(m => m.position === 100)!.color).toBe(
      cssColorToABGR(methylated5mC),
    )
  })
})

test.each([false, true])(
  'an ML one short of its MM leaves the call without a value the unlikely one, 2-color %s',
  unmodified => {
    const read = new SimpleFeature({
      uniqueId: 'shortMl',
      refName: 'ctgA',
      start: 100,
      end: 102,
      strand: 1,
      CIGAR: '2M',
      seq: 'CG',
      tags: { MM: 'C+m?,0;C+h?,0;', ML: [200] },
    })
    const out = runFill(read, { field: 'modifications', unmodified })
    expect(out.map(m => [m.modType, m.noMod])).toEqual([['m', false]])
    expect(out[0]!.prob).toBeCloseTo(200.5 / 256, 5)
  },
)

describe('the fill view honours the modification-type filter', () => {
  test('every type ticked draws the same marks as no filter at all', () => {
    const unfiltered = runFill(makeMethFeature(), {
      field: 'modifications',
      unmodified: true,
    })
    const allTicked = runFill(makeMethFeature(), {
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'code', oneOf: ['m', 'h'] }]),
    })
    expect(allTicked).toEqual(unfiltered)
    expect(unfiltered.map(m => m.modType)).toEqual(['m', 'm', 'h', 'm'])
  })

  // The bug: extractMethylation read no layer settings, so the checkboxes were inert
  // here while the legend read the same predicate and dropped the swatch — a
  // magenta mark on screen with nothing keying it.
  test('unticking 5hmC leaves no 5hmC mark', () => {
    const out = runFill(makeMethFeature(), {
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'code', oneOf: ['m'] }]),
    })
    expect(out.map(m => m.modType)).not.toContain('h')
  })

  // ...and the cytosine it won at still reads 5mC-or-not rather than going
  // blank, which is what "untick 5hmC to read gene-body 5mC" asks for.
  test('a cytosine 5hmC won falls back to the 5mC-vs-unmodified call', () => {
    const out = runFill(makeMethFeature(), {
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'code', oneOf: ['m'] }]),
    })
    expect(out.map(m => m.position)).toEqual([100, 102, 104, 106])
    // CpG2 was 5hmC; with only 5mC ticked its m=20(.08) loses to 1-.08
    const cpg2 = out.find(m => m.position === 104)!
    expect(cpg2.color).toBe(cssColorToABGR(unmethylated5mC))
    expect(cpg2.noMod).toBe(true)
    // blue is now 1 - P(5mC) alone: the hidden channel leaves the no-mod sum
    expect(cpg2.prob).toBeCloseTo(1 - 20.5 / 256, 5)
  })

  // The limit of "excluded from the competition, not from the output". A
  // cytosine reaches the walk through a ticked type's bins, and on an m-only
  // modBAM the h channel has none — so unticking 5mC empties the view rather
  // than turning every cytosine blue. There is nothing left to read
  // 5hmC-or-not against, and the docstring says so.
  test('unticking the only type a read declares empties the channel', () => {
    const mOnly = new SimpleFeature({
      uniqueId: 'meth-m-only',
      refName: 'ctgA',
      start: 100,
      end: 108,
      strand: 1,
      CIGAR: '8M',
      seq: 'CGCGCGCG',
      tags: { MM: 'C+m?,0,0,0,0;', ML: [230, 10, 20, 200] },
    })
    const fill = (codes: string[]) =>
      runFill(mOnly, {
        field: 'modifications',
        unmodified: true,
        filter: basesFilterOf([{ field: 'code', oneOf: codes }]),
      })
    expect(fill(['m']).map(m => m.position)).toEqual([100, 102, 104, 106])
    expect(fill(['h'])).toEqual([])
  })

  // The by-type and calls views pick one winner per position too. An unticked
  // type leaves before that pick, so CpG2, where the hidden 5hmC outscores
  // 5mC, still draws its 5mC call.
  test('by-type: a cytosine 5hmC won still draws its 5mC call', () => {
    const out = runFill(makeMethFeature(), {
      field: 'modifications',
      filter: basesFilterOf([
        { field: 'probability', gte: 0.05 },
        { field: 'code', oneOf: ['m'] },
      ]),
    })
    expect(out.map(m => [m.position, m.modType])).toEqual([
      [100, 'm'],
      [104, 'm'],
      [106, 'm'],
    ])
    expect(out[1]!.prob).toBeCloseTo(20.5 / 256, 5)
  })

  test('calls: a cytosine 5hmC won reads 5mC-or-not', () => {
    const out = runFill(makeMethFeature(), {
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'code', oneOf: ['m'] }]),
    })
    expect(out.map(m => m.position)).toEqual([100, 102, 104, 106])
    const cpg2 = out.find(m => m.position === 104)!
    expect(cpg2.noMod).toBe(true)
    expect(cpg2.prob).toBeCloseTo(1 - 20.5 / 256, 5)
  })

  test('an empty allow-list is the default: every type draws', () => {
    const all = runFill(makeMethFeature(), {
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'code', oneOf: [] }]),
    })
    expect(all).toEqual(
      runFill(makeMethFeature(), {
        field: 'modifications',
        unmodified: true,
      }),
    )
    expect(all.length).toBeGreaterThan(0)
  })
})

describe('the 2-color view weighs 5mC and 5hmC per cytosine', () => {
  // m = h = 115 (~0.45 each) leaves unmodified at ~0.10, so the cytosine
  // paints 5mC at 0.45
  test('unmodified is 1 - m - h, not 1 - max', () => {
    const out = runFill(
      new SimpleFeature({
        uniqueId: 'mh',
        refName: 'ctgA',
        start: 100,
        end: 102,
        strand: 1,
        CIGAR: '2M',
        seq: 'CG',
        tags: { MM: 'C+m?,0;C+h?,0;', ML: [115, 115] },
      }),
      { field: 'modifications', unmodified: true },
    )
    expect(out).toHaveLength(1)
    expect(out[0]!.noMod).toBe(false)
    expect(out[0]!.modType).toBe('m')
    expect(out[0]!.prob).toBeCloseTo(115.5 / 256, 5)
  })

  // 'C+m' without '?' lets the fill paint the uncalled CpG at 102; the by-type
  // view draws the call alone
  test('only the 2-color view fills the cytosines the tag left implicit', () => {
    const feature = () =>
      new SimpleFeature({
        uniqueId: 'implicit',
        refName: 'ctgA',
        start: 100,
        end: 104,
        strand: 1,
        CIGAR: '4M',
        seq: 'CGCG',
        tags: { MM: 'C+m,0;', ML: [230] },
      })
    const positions = (unmodified: boolean) =>
      runFill(feature(), { field: 'modifications', unmodified }).map(
        m => m.position,
      )
    expect(positions(false)).toEqual([100])
    expect(positions(true)).toEqual([100, 102])
  })
})

describe('the 2-color view weighs a cytosine’s other types too', () => {
  // dorado's 4mC_5mC model, one CpG
  const calls = (
    ml: number[],
    spec: Partial<LayerSpec> = {},
    MM = 'C+21839?,0;C+m?,0;',
    seq = 'CG',
  ) =>
    runFill(
      new SimpleFeature({
        uniqueId: '4mC',
        refName: 'ctgA',
        start: 100,
        end: 102,
        strand: 1,
        CIGAR: '2M',
        seq,
        tags: { MM, ML: ml },
      }),
      { field: 'modifications', unmodified: true, ...spec },
    ).map(m => [m.modType, m.noMod])

  test('a likely 4mC is the cytosine’s one mark, with no blue over it', () => {
    expect(calls([230, 10])).toEqual([['21839', false]])
  })

  test('a likely 5mC beside an unlikely 4mC is red', () => {
    expect(calls([10, 230])).toEqual([['m', false]])
  })

  test('both unlikely is blue', () => {
    expect(calls([10, 10])).toEqual([['m', true]])
  })

  test.each([0, 0.1, 0.5, 0.9])(
    'at a floor of %s the likeliest state is what paints, or nothing',
    gte => {
      const filter = basesFilterOf([{ field: 'probability', gte }])
      // 4mC 0.80, 5mC 0.15: under the floor it is bare, never the runner-up
      expect(calls([204, 38], { filter })).toEqual(
        gte > 0.8 ? [] : [['21839', false]],
      )
      // 4mC 0.20, 5mC 0.70
      expect(calls([51, 179], { filter })).toEqual([['m', false]])
      // 4mC 0.20, 5mC 0.04
      expect(calls([51, 10], { filter })).toEqual([['m', true]])
    },
  )

  test('a tie with 5mC is red, whichever group the tag lists first', () => {
    for (const MM of ['C+21839?,0;C+m?,0;', 'C+m?,0;C+21839?,0;']) {
      expect(calls([127, 127], {}, MM)).toEqual([['m', false]])
    }
  })

  test('outside the context a less likely 4mC draws over no 5mC', () => {
    expect(
      calls(
        [51, 179],
        { filter: basesFilterOf([{ field: 'probability', gte: 0.1 }]) },
        undefined,
        'CA',
      ),
    ).toEqual([])
  })

  test('an unticked 4mC leaves the cytosine to 5mC-or-not', () => {
    expect(
      calls([230, 10], {
        filter: basesFilterOf([{ field: 'code', oneOf: ['m'] }]),
      }),
    ).toEqual([['m', true]])
  })
})

describe('the fill view under mixed skip flags', () => {
  const positions = (mm: string, codes?: string[]) =>
    runFill(
      new SimpleFeature({
        uniqueId: 'mixed',
        refName: 'ctgA',
        start: 100,
        end: 104,
        strand: 1,
        CIGAR: '4M',
        seq: 'CGCG',
        tags: { MM: mm, ML: [230, 100] },
      }),
      {
        field: 'modifications',
        unmodified: true,
        filter: basesFilterOf([{ field: 'code', oneOf: codes }]),
      },
    ).map(m => m.position)

  test("a visible '?' 5hmC group leaves the uncalled CpG unpainted", () => {
    expect(positions('C+m.,0;C+h?,0;')).toEqual([100])
  })

  test("an unticked '?' 5hmC group lets the 5mC fill paint it", () => {
    expect(positions('C+m.,0;C+h?,0;', ['m'])).toEqual([100, 102])
  })

  test("'.' on both groups fills", () => {
    expect(positions('C+m.,0;C+h.,0;')).toEqual([100, 102])
  })
})

describe('the fill view keeps a read’s non-cytosine modifications', () => {
  // Fiber-seq shape: 5mC on C and 6mA on A in one read. getMethBins is
  // cytosine-only, so handing it the whole paint dropped every 6mA call —
  // the 2-color radio, which writes `unmodified.show`,
  // silently threw the adenine channel away.
  function makeFiberseqFeature() {
    return new SimpleFeature({
      uniqueId: 'fs1',
      refName: 'ctgA',
      start: 100,
      end: 108,
      strand: 1,
      CIGAR: '8M',
      seq: 'CGACGATA',
      tags: { MM: 'C+m?,0,0;A+a,0,0,0;', ML: [230, 200, 240, 250, 245] },
    })
  }

  test('6mA is drawn in the fill view, at the same positions as by-type', () => {
    const byType = runFill(makeFiberseqFeature(), { field: 'modifications' })
    const fill = runFill(makeFiberseqFeature(), {
      field: 'modifications',
      unmodified: true,
    })
    const adenine = (out: ModificationEntry[]) =>
      out.filter(m => m.modType === 'a').map(m => m.position)
    expect(adenine(byType)).toEqual([102, 105, 107])
    expect(adenine(fill)).toEqual(adenine(byType))
  })

  test('the cytosines are still painted once, by the fill walk', () => {
    const fill = runFill(makeFiberseqFeature(), {
      field: 'modifications',
      unmodified: true,
    })
    // C at read pos 0 and 3, each drawn exactly once — the MM/ML paint skips
    // 5mC precisely so the cytosine walk owns it
    expect(fill.filter(m => m.modType === 'm').map(m => m.position)).toEqual([
      100, 103,
    ])
  })

  test('the type filter reaches the non-cytosine half too', () => {
    const out = runFill(makeFiberseqFeature(), {
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'code', oneOf: ['m'] }]),
    })
    expect(out.map(m => m.modType)).not.toContain('a')
  })

  test('a read with only cytosine types is unchanged', () => {
    const before = runFill(makeMethFeature(), {
      field: 'modifications',
      unmodified: true,
    })
    expect(before.map(m => [m.position, m.modType])).toEqual([
      [100, 'm'],
      [102, 'm'],
      [104, 'h'],
      [106, 'm'],
    ])
  })
})

describe('each methylation call carries the context of its cytosine', () => {
  // template CAGCATCGAA: CHG at 0, CHH at 3, CpG at 6; the tag calls the CHG,
  // and the fill paints the other two unmethylated
  function callsOf(
    seq: string,
    strand: -1 | 1,
    mm: string,
    spec: LayerSpec = {
      field: 'modifications',
      unmodified: true,
      filter: basesFilterOf([{ field: 'context' }]),
    },
  ) {
    const layer = layerForTest(spec)
    const region = { refName: 'ctgA', start: 100, end: 110 } as Region
    const out: ModificationEntry[] = []
    const modData = extractModifications(
      new SimpleFeature({
        uniqueId: 'ctx',
        refName: 'ctgA',
        start: 100,
        end: 110,
        strand,
        CIGAR: '10M',
        seq,
        tags: { MM: mm, ML: [230, 240] },
      }),
      0,
      100,
      strand,
      region,
      layer,
      new Set<string>(),
      new Map<string, ModificationType>(),
      out,
    )
    if (isMethylationView(layer) && modData) {
      extractMethylation(0, 100, strand, region, modData, out, layer.filter)
    }
    return out
  }

  const contextsOf = (...args: Parameters<typeof callsOf>) =>
    callsOf(...args).map(m => [
      m.position,
      m.modType,
      m.noMod,
      m.context === undefined ? undefined : cytosineContextLevelOf(m.context),
    ])

  const namesOf = (...args: Parameters<typeof callsOf>) =>
    callsOf(...args).map(m => [
      m.context,
      getModificationCallName(m.modType, m.noMod ?? false, m.context),
    ])

  const twoColor = (contexts?: string[]): LayerSpec => ({
    field: 'modifications',
    unmodified: true,
    filter: basesFilterOf(
      contexts ? [{ field: 'context', oneOf: contexts }] : [],
    ),
  })

  test('the CpG default ships no context, so the hover reads as before', () => {
    expect(namesOf('CGAACGAAAA', 1, 'C+m,0;', twoColor())).toEqual([
      [0, '5mC'],
      [0, 'Unmodified C'],
    ])
  })

  test('one non-CpG level alone ships none either', () => {
    expect(namesOf('CAGCATCGAA', 1, 'C+m,0;', twoColor(['CHG']))).toEqual([
      [0, '5mC'],
    ])
  })

  test('Non-CpG names the level of each call', () => {
    expect(
      namesOf('CAGCATCGAA', 1, 'C+m,0;', twoColor(['CHG', 'CHH'])).map(
        ([, name]) => name,
      ),
    ).toEqual(['5mC (CHG)', 'Unmodified C (CHH)'])
  })

  test('forward read: called and filled cytosines alike', () => {
    expect(contextsOf('CAGCATCGAA', 1, 'C+m,0;')).toEqual([
      [100, 'm', false, 'CHG'],
      [103, 'm', true, 'CHH'],
      [106, 'm', true, 'CG'],
    ])
  })

  test('reverse read: the context is read on the template', () => {
    expect(contextsOf('TTCGATGCTG', -1, 'C+m,0;')).toEqual([
      [103, 'm', true, 'CG'],
      [106, 'm', true, 'CHH'],
      [109, 'm', false, 'CHG'],
    ])
  })

  test('a 5hmC call at a cytosine no 5mC call names carries it too', () => {
    expect(contextsOf('CAGCATCGAA', 1, 'C+h?,0;')).toEqual([
      [100, 'h', false, 'CHG'],
    ])
  })

  test('a 6mA call beside them, and the by-type view, carry none', () => {
    expect(contextsOf('CAGCATCGAA', 1, 'C+m?,0;A+a,0;')).toEqual([
      [101, 'a', false, undefined],
      [100, 'm', false, 'CHG'],
    ])
    expect(
      contextsOf('CAGCATCGAA', 1, 'C+m?,0;', {
        field: 'modifications',
        filter: basesFilterOf([{ field: 'context' }]),
      }),
    ).toEqual([[100, 'm', false, undefined]])
  })
})

// The region is cut before the MM and CIGAR walks rather than after, so each
// window edge below has to land exactly where the whole-read walk would have
// cut: in the leading and trailing clips, in the two insertions, inside the
// deletion and the skip, and past either end of the read.
describe('an extract cut to a region matches the whole-read extract cut after', () => {
  const CIGAR = '3S8M2I6M3D7M1I5M4N6M2S'
  const ML = Array.from({ length: 16 }, (_, i) => (i * 67 + 13) % 256)
  const whole = { start: 0, end: Number.MAX_SAFE_INTEGER }

  function extract(
    mm: string,
    strand: -1 | 1,
    region: { start: number; end: number },
    spec: LayerSpec,
  ) {
    const layer = layerForTest(spec)
    const feature = new SimpleFeature({
      uniqueId: 'cut',
      refName: 'ctgA',
      start: 100,
      end: 139,
      strand,
      CIGAR,
      seq: 'CAGTCGAT'.repeat(5),
      tags: { MM: mm, ML },
    })
    const out: ModificationEntry[] = []
    const modData = extractModifications(
      feature,
      0,
      100,
      strand,
      region,
      layer,
      new Set<string>(),
      new Map<string, ModificationType>(),
      out,
    )
    if (isMethylationView(layer) && modData) {
      extractMethylation(
        0,
        100,
        strand,
        { refName: 'ctgA', ...region } as Region,
        modData,
        out,
        layer.filter,
      )
    }
    return out
  }

  test.each([
    ['C+h?,0,1,0,2,1,0;C+m?,0,1,0,2,1,0;A+a,1,0,2,0;', 1],
    ['C+h?,0,1,0,2,1,0;C+m?,0,1,0,2,1,0;A+a,1,0,2,0;', -1],
    ['C+mh,0,1,0,2,1,0;A+a,1,0,2,0;', 1],
    ['C+mh,0,1,0,2,1,0;A+a,1,0,2,0;', -1],
  ] as const)('%s on strand %d', (mm, strand) => {
    const modes: LayerSpec[] = [
      {
        field: 'modifications',
        filter: basesFilterOf([{ field: 'probability', gte: 0 }]),
      },
      { field: 'modifications', unmodified: true },
    ]
    for (const layer of modes) {
      const all = extract(mm, strand, whole, layer)
      expect(new Set(all.map(m => m.modType)).size).toBeGreaterThan(1)
      for (let start = 97; start < 143; start++) {
        for (let end = start + 1; end <= 143; end++) {
          expect(extract(mm, strand, { start, end }, layer)).toEqual(
            all.filter(m => m.position >= start && m.position < end),
          )
        }
      }
    }
  })
})
