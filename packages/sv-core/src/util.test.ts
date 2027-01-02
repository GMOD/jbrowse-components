import { parseBreakend } from '@gmod/vcf'
import { SimpleFeature } from '@jbrowse/core/util'
import { types } from '@jbrowse/mobx-state-tree'

import {
  breakendKeepsDirections,
  breakendTickPx,
  getBreakendCoveringRegions,
  getBreakendMateLocString,
  hasBreakpointSplitView,
  junctionFlipsPanel,
  navToLoc,
  pairedEndsLocString,
  parseSvAlt,
  readTranslocationMate,
  splitRegionAtPosition,
  svMateLocus,
  widgetAssemblyName,
} from './util.ts'

import type { Assembly } from '@jbrowse/core/assemblyManager/assembly'

function createMockFeature(data: Record<string, unknown>) {
  return {
    get: (key: string) => data[key],
  }
}

function createMockAssembly(): Assembly {
  return {
    getCanonicalRefName2: (ref: string) => ref,
  } as Assembly
}

describe('getBreakendCoveringRegions', () => {
  test('handles TRA alt allele', () => {
    const feature = createMockFeature({
      ALT: ['<TRA>'],
      start: 100,
      refName: 'chr1',
      INFO: {
        CHR2: ['chr2'],
        END: [201],
      },
    })
    const result = getBreakendCoveringRegions({
      feature: feature as any,
      assembly: createMockAssembly(),
    })

    expect(result.pos).toBe(100)
    expect(result.refName).toBe('chr1')
    expect(result.mateRefName).toBe('chr2')
    expect(result.matePos).toBe(200)
  })

  test('handles breakend notation with MatePosition', () => {
    const feature = createMockFeature({
      ALT: ['N[chr2:201['],
      start: 100,
      refName: 'chr1',
    })
    const result = getBreakendCoveringRegions({
      feature: feature as any,
      assembly: createMockAssembly(),
    })

    expect(result.pos).toBe(100)
    expect(result.refName).toBe('chr1')
    expect(result.mateRefName).toBe('chr2')
    expect(result.matePos).toBe(200)
  })

  test('handles mate property', () => {
    const feature = createMockFeature({
      ALT: undefined,
      start: 100,
      end: 150,
      refName: 'chr1',
      mate: {
        refName: 'chr2',
        start: 200,
      },
    })
    const result = getBreakendCoveringRegions({
      feature: feature as any,
      assembly: createMockAssembly(),
    })

    expect(result.pos).toBe(100)
    expect(result.refName).toBe('chr1')
    expect(result.mateRefName).toBe('chr2')
    expect(result.matePos).toBe(200)
  })

  // The base beside the join on the kept side of each block, decided by that
  // block's own strand: `+` is its last base and `-` its first, which is what a
  // BEDPE row means by `+ -` deletion, `- +` duplication and `+ +` / `- -`
  // inversion. A 6-8 column BEDPE states neither (`parseStrand` answers 0), and
  // a record with no orientation on two contigs joins each block at its start.
  test.each([
    {
      name: 'strandless (a 6-8 column bedpe)',
      strands: [0, 0],
      ends: [1000, 50000],
    },
    { name: 'a deletion (+ -)', strands: [1, -1], ends: [1999, 50000] },
    { name: 'a duplication (- +)', strands: [-1, 1], ends: [1000, 50999] },
    { name: 'an inversion (+ +)', strands: [1, 1], ends: [1999, 50999] },
    { name: 'an inversion (- -)', strands: [-1, -1], ends: [1000, 50000] },
  ])('faces the junction on $name', ({ strands, ends }) => {
    const feature = createMockFeature({
      ALT: undefined,
      refName: 'chr1',
      start: 1000,
      end: 2000,
      strand: strands[0],
      mate: { refName: 'chr5', start: 50000, end: 51000, strand: strands[1] },
    })
    const result = getBreakendCoveringRegions({
      feature: feature as any,
      assembly: createMockAssembly(),
    })

    expect([result.pos, result.matePos]).toEqual(ends)
  })

  // `BedpeAdapter` files a row under BOTH of its contigs and answers with the
  // half the query anchored on, so one record reaches here twice with its two
  // ends swapped. The edge rule used to read one end's strand for one edge and
  // the other end's for the other, which is order-dependent: an INV row opened
  // 6000+8000 from the left end and 9000+5000 from the right, two panels moving
  // a kilobase in opposite directions for the same call.
  test.each([
    { name: 'strandless', strands: [0, 0] },
    { name: 'a deletion (+ -)', strands: [1, -1] },
    { name: 'a duplication (- +)', strands: [-1, 1] },
    { name: 'an inversion (+ +)', strands: [1, 1] },
    { name: 'an inversion (- -)', strands: [-1, -1] },
  ])('both halves of $name open the same two panels', ({ strands }) => {
    const block1 = { refName: 'chr1', start: 5000, end: 6000 }
    const block2 = { refName: 'chr1', start: 8000, end: 9000 }
    const halfOf = (
      self: typeof block1,
      selfStrand: number,
      mate: typeof block1,
      mateStrand: number,
    ) =>
      getBreakendCoveringRegions({
        feature: createMockFeature({
          ALT: undefined,
          ...self,
          strand: selfStrand,
          mate: { ...mate, strand: mateStrand },
        }) as any,
        assembly: createMockAssembly(),
      })

    const first = halfOf(block1, strands[0]!, block2, strands[1]!)
    const second = halfOf(block2, strands[1]!, block1, strands[0]!)

    expect([second.matePos, second.pos]).toEqual([first.pos, first.matePos])
  })

  test('a mate without an end column still resolves a position', () => {
    const feature = createMockFeature({
      ALT: undefined,
      refName: 'chr1',
      start: 1000,
      end: 2000,
      strand: -1,
      mate: { refName: 'chr5', start: 50000, strand: -1 },
    })
    const result = getBreakendCoveringRegions({
      feature: feature as any,
      assembly: createMockAssembly(),
    })

    expect(result.matePos).toBe(50000)
  })

  test('falls back to feature end for non-breakend features', () => {
    const feature = createMockFeature({
      ALT: undefined,
      start: 100,
      end: 500,
      refName: 'chr1',
    })
    const result = getBreakendCoveringRegions({
      feature: feature as any,
      assembly: createMockAssembly(),
    })

    expect(result.pos).toBe(100)
    expect(result.refName).toBe('chr1')
    expect(result.mateRefName).toBe('chr1')
    expect(result.matePos).toBe(500)
  })
})

describe('getBreakendMateLocString', () => {
  const locStringOf = (alt: string) =>
    getBreakendMateLocString(parseBreakend(alt))

  test('bracket notation yields the mate locString', () => {
    expect(locStringOf('N[chr2:201[')).toBe('chr2:201')
    expect(locStringOf(']chr2:201]N')).toBe('chr2:201')
  })

  test('a single breakend has no mate', () => {
    expect(locStringOf('.A')).toBeUndefined()
    expect(locStringOf('G.')).toBeUndefined()
  })

  test('the symbolic-mate forms name no contig', () => {
    // parseBreakend answers these with a '<DEL>:1' placeholder
    expect(locStringOf('G<DEL>')).toBeUndefined()
    expect(locStringOf('<DEL>G')).toBeUndefined()
  })

  test('a plain allele is not a breakend', () => {
    expect(locStringOf('A')).toBeUndefined()
    expect(locStringOf('<DEL>')).toBeUndefined()
  })
})

describe('parseSvAlt tick directions', () => {
  // The four bracket forms of VCF 4.3 s5.4, for a record at 13:123456 REF C
  // with mate 2:321682, written out rather than remembered: the ALT's shape
  // says which side of each breakpoint the derivative KEEPS, and both
  // directions are that side (1 = right, -1 = left). The ref base's position in
  // the ALT gives this end -- leading C means the piece is joined after it, so
  // this end keeps its left -- and the bracket gives the mate's, `[` right and
  // `]` left.
  const forms = [
    { alt: 'C[2:321682[', joinDirection: -1, mateDirection: 1 },
    { alt: 'C]2:321682]', joinDirection: -1, mateDirection: -1 },
    { alt: ']2:321682]C', joinDirection: 1, mateDirection: -1 },
    { alt: '[2:321682[C', joinDirection: 1, mateDirection: 1 },
  ]

  test.each(forms)('$alt', ({ alt, joinDirection, mateDirection }) => {
    const feature = createMockFeature({
      ALT: [alt],
      start: 123455,
      refName: '13',
    })
    expect(parseSvAlt(feature as any, alt)).toEqual({
      mateRefName: '2',
      matePos: 321682,
      joinDirection,
      mateDirection,
    })
  })

  test('a symbolic allele states no direction', () => {
    const feature = createMockFeature({
      ALT: ['<DEL>'],
      start: 100,
      refName: 'chr1',
      INFO: { END: [200] },
    })
    const parsed = parseSvAlt(feature as any, '<DEL>')
    expect(parsed?.joinDirection).toBeUndefined()
    expect(parsed?.mateDirection).toBeUndefined()
  })
})

describe('splitRegionAtPosition', () => {
  test('splits region at position correctly', () => {
    const region = { refName: 'chr1', start: 0, end: 1000 }
    const [left, right] = splitRegionAtPosition(region, 500)

    expect(left.start).toBe(0)
    expect(left.end).toBe(501)
    expect(right.start).toBe(500)
    expect(right.end).toBe(1000)
  })

  test('both regions include the breakend position', () => {
    const region = { refName: 'chr1', start: 0, end: 1000 }
    const pos = 500
    const [left, right] = splitRegionAtPosition(region, pos)

    expect(left.end).toBeGreaterThan(pos)
    expect(right.start).toBeLessThanOrEqual(pos)
  })

  test('preserves refName from original region', () => {
    const region = { refName: 'chr2', start: 100, end: 200 }
    const [left, right] = splitRegionAtPosition(region, 150)

    expect(left.refName).toBe('chr2')
    expect(right.refName).toBe('chr2')
  })

  test('adds assemblyName when provided', () => {
    const region = { refName: 'chr1', start: 0, end: 1000 }
    const [left, right] = splitRegionAtPosition(region, 500, 'hg38')

    expect(left.assemblyName).toBe('hg38')
    expect(right.assemblyName).toBe('hg38')
  })

  test('does not add assemblyName when not provided', () => {
    const region = { refName: 'chr1', start: 0, end: 1000 }
    const [left, right] = splitRegionAtPosition(region, 500)

    expect(left.assemblyName).toBeUndefined()
    expect(right.assemblyName).toBeUndefined()
  })

  test('preserves additional properties from original region', () => {
    const region = { refName: 'chr1', start: 0, end: 1000, reversed: true }
    const [left, right] = splitRegionAtPosition(region, 500)

    expect(left.reversed).toBe(true)
    expect(right.reversed).toBe(true)
  })

  test('handles position at start of region', () => {
    const region = { refName: 'chr1', start: 0, end: 1000 }
    const [left, right] = splitRegionAtPosition(region, 0)

    expect(left.start).toBe(0)
    expect(left.end).toBe(1)
    expect(right.start).toBe(0)
    expect(right.end).toBe(1000)
  })

  test('handles position at end of region', () => {
    const region = { refName: 'chr1', start: 0, end: 1000 }
    const [left, right] = splitRegionAtPosition(region, 999)

    expect(left.start).toBe(0)
    expect(left.end).toBe(1000)
    expect(right.start).toBe(999)
    expect(right.end).toBe(1000)
  })
})

// Every launch site calls this from a display or widget — a node *inside* the
// session — except the spreadsheet's FeatureMenu, which already holds the
// session and passes that. Resolving through `getSession` served the first
// group and threw `no session model found!` for the second, during render, so
// the gate meant to remove one menu item removed the menu.
describe('hasBreakpointSplitView', () => {
  function tree(viewTypes: string[]) {
    const Child = types.model('Child', {
      id: types.optional(types.string, 'c'),
    })
    const Session = types
      .model('Session', {
        // half of what core's isSessionModel keys off; `rpcManager` is the
        // other half and is a view, since a session's is not a property
        configuration: types.optional(types.frozen(), {}),
        child: types.optional(Child, {}),
      })
      .views(() => ({
        get rpcManager() {
          return {}
        },
      }))
    const session = Session.create(
      {},
      { pluginManager: { viewTypes: new Map(viewTypes.map(v => [v, {}])) } },
    )
    return { session, child: session.child }
  }

  test('resolves from a node inside the session', () => {
    const { child } = tree(['BreakpointSplitView'])
    expect(hasBreakpointSplitView(child)).toBe(true)
  })

  test('resolves from the session itself, which has no session ancestor', () => {
    const { session } = tree(['BreakpointSplitView'])
    expect(hasBreakpointSplitView(session)).toBe(true)
  })

  test('is false when the view type is not registered', () => {
    const { session, child } = tree(['LinearGenomeView'])
    expect(hasBreakpointSplitView(session)).toBe(false)
    expect(hasBreakpointSplitView(child)).toBe(false)
  })
})

test('navToLoc reports a failed navigation as an error', async () => {
  const consoleError = jest.spyOn(console, 'error').mockImplementation()
  const failure = new Error('no such locus')
  const notify = jest.fn()
  const notifyError = jest.fn()
  const Widget = types.model('Widget', {}).views(() => ({
    get view() {
      return { navToLocString: () => Promise.reject(failure) }
    },
  }))
  const Session = types
    .model('Session', {
      configuration: types.optional(types.frozen(), {}),
      widget: types.optional(Widget, {}),
    })
    .views(() => ({
      get rpcManager() {
        return {}
      },
      notify,
      notifyError,
    }))
  navToLoc('chr1:1..100', Session.create({}).widget)
  await new Promise(resolve => setTimeout(resolve, 0))
  expect(notifyError).toHaveBeenCalledWith(`${failure}`, failure)
  expect(notify).not.toHaveBeenCalled()
  consoleError.mockRestore()
})

test("a widget in a view of two genomes navigates on its track's own", () => {
  const navToLocString = jest.fn(() => Promise.resolve(true))
  const Widget = types
    .model('Widget', { assemblyNames: types.array(types.string) })
    .views(self => ({
      get view() {
        return { assemblyNames: ['hg38', 'mm10'], navToLocString }
      },
      get trackConfiguration() {
        return { trackId: 'reads', assemblyNames: [...self.assemblyNames] }
      },
    }))
  const Session = types
    .model('Session', {
      configuration: types.optional(types.frozen(), {}),
      widgets: types.array(Widget),
    })
    .views(() => ({
      get rpcManager() {
        return {}
      },
      get assemblyManager() {
        return {
          getCanonicalAssemblyName: (name: string) =>
            name === 'GRCm38' ? 'mm10' : name,
        }
      },
    }))
  const { widgets } = Session.create({
    widgets: [
      { assemblyNames: ['mm10'] },
      { assemblyNames: ['GRCm38'] },
      { assemblyNames: [] },
    ],
  })
  expect(widgets.map(w => widgetAssemblyName(w))).toEqual([
    'mm10',
    'mm10',
    'hg38',
  ])
  navToLoc('chr1:1..100', widgets[0]!, 0.2)
  expect(navToLocString).toHaveBeenCalledWith('chr1:1..100', 'mm10', 0.2)
})

// A refName may contain a colon, so the separator is the LAST one. GRCh38's
// full analysis set names its HLA contigs `HLA-A*01:01:01:01`, which reaches
// here as `HLA-A*01:01:01:01:1000` — split at the first colon that read as
// `HLA-A*01` at position 1, a contig-and-locus a panel then opened on.
describe('parseSvAlt with a colon in the mate refName', () => {
  test('keeps the whole contig name and the real position', () => {
    const alt = 'C[HLA-A*01:01:01:01:1000['
    const feature = createMockFeature({
      ALT: [alt],
      start: 123455,
      refName: '13',
    })
    expect(parseSvAlt(feature as any, alt)).toEqual({
      mateRefName: 'HLA-A*01:01:01:01',
      matePos: 1000,
      joinDirection: -1,
      mateDirection: 1,
    })
  })

  test('refuses a mate position that is not a number', () => {
    // A NaN here reaches a fetch region and a panel's `centerAt`, neither of
    // which says anything about it.
    const alt = 'C[chr2:notaposition['
    const feature = createMockFeature({
      ALT: [alt],
      start: 123455,
      refName: '13',
    })
    expect(parseSvAlt(feature as any, alt)).toBeUndefined()
  })

  // `Number` is too generous to screen a position on, and screening on
  // `Number.isFinite` alone let all four of these through as real locations —
  // `''` parses to 0, which reaches `svMateLocus` as -1.
  test.each([
    ['an empty position', 'C[chr2:['],
    ['a negative position', 'C[chr2:-5['],
    ['a fractional position', 'C[chr2:100.7['],
    ['a hexadecimal position', 'C[chr2:0x10['],
    ['position zero, which is not 1-based', 'C[chr2:0['],
  ])('refuses %s', (_, alt) => {
    const feature = createMockFeature({
      ALT: [alt],
      start: 123455,
      refName: '13',
    })
    expect(parseSvAlt(feature as any, alt)).toBeUndefined()
  })
})

// The four ALT forms with, stated independently of the implementation, which
// screen side each end's tick must point at. `keeps` is VCF 4.3 §5.4: the piece
// a `t[q[` record keeps runs LEFT from its breakpoint, and its mate's runs
// RIGHT. On an unflipped view genomic-right is screen-right; a reversed region
// mirrors the axis, so every expectation below inverts with it — which is the
// whole content of the claim.
const TICK_FORMS = [
  { alt: 'C[2:321682[', thisKeeps: 'left', mateKeeps: 'right' },
  { alt: 'C]2:321682]', thisKeeps: 'left', mateKeeps: 'left' },
  { alt: ']2:321682]C', thisKeeps: 'right', mateKeeps: 'left' },
  { alt: '[2:321682[C', thisKeeps: 'right', mateKeeps: 'right' },
] as const

describe('breakendTickPx', () => {
  const X = 100

  // `C[2:321682[` and `]2:321682]C` are the asymmetric forms — their two ends
  // keep opposite sides. A symmetric-only table would pass an implementation
  // that negated both ends, since negating a symmetric pair is a no-op.
  test.each(TICK_FORMS)(
    '$alt points each end at the side it keeps',
    ({ alt, thisKeeps, mateKeeps }) => {
      const bnd = parseBreakend(alt)!
      const { joinDirection, mateDirection } = breakendKeepsDirections(bnd)

      for (const [dir, keeps] of [
        [joinDirection, thisKeeps],
        [mateDirection, mateKeeps],
      ] as const) {
        expect(breakendTickPx(X, dir, false) - X).toBe(
          keeps === 'right' ? 20 : -20,
        )
        // The same end, on a horizontally flipped view.
        expect(breakendTickPx(X, dir, true) - X).toBe(
          keeps === 'right' ? -20 : 20,
        )
      }
    },
  )

  test('agrees with what parseSvAlt reports for the same record', () => {
    for (const { alt } of TICK_FORMS) {
      const feature = createMockFeature({ ALT: [alt], start: 1, refName: '13' })
      const parsed = parseSvAlt(feature as any, alt)!
      expect(breakendKeepsDirections(parseBreakend(alt)!)).toEqual({
        joinDirection: parsed.joinDirection,
        mateDirection: parsed.mateDirection,
      })
    }
  })
})

// STRANDS names the strand a translocation end is ON; a `+` end keeps the
// sequence to its left, so the keeps-direction is the negation. Getting this
// backwards points both ticks at the pieces the record discards.
describe('readTranslocationMate keeps-directions', () => {
  test.each([
    ['+-', -1, 1],
    ['-+', 1, -1],
    ['++', -1, -1],
    ['--', 1, 1],
  ])('STRANDS %s', (strands, myKeepsDir, mateKeepsDir) => {
    expect(
      readTranslocationMate({
        CHR2: ['chr2'],
        END: [100],
        STRANDS: [strands],
      }),
    ).toMatchObject({ myKeepsDir, mateKeepsDir })
  })

  test('an unknown strand char keeps neither side', () => {
    expect(readTranslocationMate({ CHR2: ['chr2'], END: [100] })).toMatchObject(
      { myKeepsDir: 0, mateKeepsDir: 0 },
    )
  })
})

describe('pairedEndsLocString', () => {
  // K562's BCR--ABL1 as the STAR-Fusion parser emits it: both genes on +, the donor
  // keeping its lower coordinates (-1) and the acceptor its higher ones (+1),
  // so neither panel turns
  test('a fusion on two + strand genes opens donor then acceptor, unturned', () => {
    const f = new SimpleFeature({
      uniqueId: 'f',
      refName: 'chr22',
      start: 23_290_412,
      end: 23_290_413,
      mateDirection: -1,
      mate: {
        refName: 'chr9',
        start: 130_854_063,
        end: 130_854_064,
        mateDirection: 1,
      },
    })
    expect(pairedEndsLocString(f, 1000)).toBe(
      'chr22:23,289,413..23,291,412 chr9:130,853,064..130,855,063',
    )
  })

  // NUP214--XKR3: the acceptor is on -, so it keeps its LOWER coordinates and
  // the right panel is reversed for the transcript to read across the seam
  test('an acceptor keeping its left is reversed on the right panel', () => {
    const f = new SimpleFeature({
      uniqueId: 'f',
      refName: 'chr9',
      start: 131_199_014,
      end: 131_199_015,
      mateDirection: -1,
      mate: {
        refName: 'chr22',
        start: 16_808_082,
        end: 16_808_083,
        mateDirection: -1,
      },
    })
    expect(pairedEndsLocString(f, 1000)).toBe(
      'chr9:131,198,015..131,200,014 chr22:16,807,083..16,809,082[rev]',
    )
  })

  test('a donor keeping its right is reversed on the left panel', () => {
    const f = new SimpleFeature({
      uniqueId: 'f',
      refName: 'chr1',
      start: 10_000,
      end: 10_001,
      mateDirection: 1,
      mate: { refName: 'chr2', start: 20_000, end: 20_001, mateDirection: 1 },
    })
    expect(pairedEndsLocString(f, 500)).toBe(
      'chr1:9,501..10,500[rev] chr2:19,501..20,500',
    )
  })

  test('a VCF breakend takes both ends and directions from its ALT', () => {
    // N[chr2:2000[ keeps its left (-1) and the mate keeps its right (+1)
    const f = new SimpleFeature({
      uniqueId: 'f',
      refName: 'chr1',
      start: 999,
      end: 1_000,
      ALT: ['N[chr2:2000['],
    })
    expect(pairedEndsLocString(f, 100)).toBe(
      'chr1:900..1,099 chr2:1,900..2,099',
    )
  })

  test('two ends of one contig within a window are one span', () => {
    const f = new SimpleFeature({
      uniqueId: 'f',
      refName: 'chr1',
      start: 5000,
      end: 5_001,
      ALT: ['<DEL>'],
      INFO: { END: [5600] },
    })
    expect(pairedEndsLocString(f, 1000)).toBe('chr1:4,001..6,600')
  })

  test('two far ends of one contig run in genome order, unturned', () => {
    const windows = 'chr1:4,501..5,500 chr1:89,501..90,500'
    const end = (start: number, ALT: string, INFO?: { END: number[] }) =>
      pairedEndsLocString(
        new SimpleFeature({
          uniqueId: 'f',
          refName: 'chr1',
          start,
          end: start + 1,
          ALT: [ALT],
          INFO,
        }),
        500,
      )
    expect(end(4999, '<DUP>', { END: [90_001] })).toBe(windows)
    expect(end(90_000, 'N]chr1:5001]')).toBe(windows)
  })

  // nanomonsv spells CHROM chr3 and the bracket's contig CHR3
  test('two ends of one contig spelled in different case are one span', () => {
    const record = (alt: string) =>
      new SimpleFeature({
        uniqueId: 'f',
        refName: 'chr3',
        start: 999,
        end: 1000,
        ALT: [alt],
      })
    expect(pairedEndsLocString(record('N]CHR3:3000]'), 5000)).toBe(
      'chr3:1..7,999',
    )
    expect(pairedEndsLocString(record('N]chr3:3000]'), 5000)).toBe(
      'chr3:1..7,999',
    )
  })

  test('a record with one end has no pair to open', () => {
    expect(
      pairedEndsLocString(
        new SimpleFeature({
          uniqueId: 'f',
          refName: 'chr1',
          start: 5,
          end: 6,
          ALT: ['A'],
        }),
        100,
      ),
    ).toBeUndefined()
  })

  test('a window is clipped at the start of the contig', () => {
    const f = new SimpleFeature({
      uniqueId: 'f',
      refName: 'chr1',
      start: 50,
      end: 51,
      mate: { refName: 'chr2', start: 5000, end: 5_001 },
    })
    expect(pairedEndsLocString(f, 1000)).toBe('chr1:1..1,050 chr2:4,001..6,000')
  })
})

// a mate block's junction is the edge its strand names, the one the split
// view opens at
test('svMateLocus puts a stranded BEDPE mate at its junction edge', () => {
  const f = new SimpleFeature({
    uniqueId: 'r',
    refName: 'chr1',
    start: 5000,
    end: 8000,
    strand: 1,
    mate: { refName: 'chr5', start: 50_000, end: 53_000, strand: 1 },
  })
  expect(svMateLocus(f)).toEqual({ refName: 'chr5', pos: 52_999 })
})

describe('junctionFlipsPanel', () => {
  test.each([
    [-1, 1, false],
    [1, -1, false],
    [-1, -1, true],
    [1, 1, true],
    [0, -1, false],
    [0, 1, false],
    [-1, 0, false],
    [1, 0, false],
  ])('ends keeping %i and %i flip the panel: %s', (l, r, flipped) => {
    expect(junctionFlipsPanel(l, r)).toBe(flipped)
  })
})
