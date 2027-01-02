import { SimpleFeature } from '@jbrowse/core/util'

import { withRefNameSpellings } from '../shared/alignmentsFilter.ts'
import { filterChainFeatures } from './filterChainFeatures.ts'

import type { Feature } from '@jbrowse/core/util'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

const PAIRED = 0x1
const PROPER_PAIR = 0x2
const MATE_UNMAPPED = 0x8
const SECONDARY = 0x100
const SUPPLEMENTARY = 0x800

// The read categories and the MAPQ floor as the list's entries. The flag
// fields are irrelevant here: the adapters apply those, not this function.
function filt({
  minMapq,
  ...categories
}: { minMapq?: number } & Partial<
  Record<'svSignal' | 'alone' | 'split', 'only' | 'exclude'>
> = {}): FieldPredicate[] {
  return [
    ...Object.entries(categories).map(([field, value]) => ({
      field,
      equal: value === 'only',
    })),
    ...(minMapq === undefined ? [] : [{ field: 'mapq', gte: minMapq }]),
  ]
}

// A two-read chain sharing one QNAME with the given orientation/flags.
function pair(name: string, orientation: string, flags: number) {
  return [
    new SimpleFeature({
      uniqueId: `${name}-1`,
      refName: 'ctgA',
      start: 0,
      end: 100,
      name,
      flags,
      pair_orientation: orientation,
    }),
    new SimpleFeature({
      uniqueId: `${name}-2`,
      refName: 'ctgA',
      start: 300,
      end: 400,
      name,
      flags,
      pair_orientation: orientation,
    }),
  ]
}

function names(features: { get: (k: string) => unknown }[]) {
  return [...new Set(features.map(f => f.get('name') as string))].sort()
}

describe('filterChainFeatures svSignal', () => {
  const PAIRED_PROPER = PAIRED | PROPER_PAIR
  const only = filt({ svSignal: 'only' })
  const record = (name: string, id: string, fields: Record<string, unknown>) =>
    new SimpleFeature({
      uniqueId: `${name}-${id}`,
      refName: 'ctgA',
      start: 0,
      end: 100,
      name,
      CIGAR: '100M',
      ...fields,
    })

  const chains = {
    concordant: pair('concordant', 'F1R2', PAIRED_PROPER),
    mateSplit: [
      ...pair('mateSplit', 'F1R2', PAIRED_PROPER).slice(0, 1),
      record('mateSplit', '2', {
        flags: PAIRED_PROPER,
        pair_orientation: 'F1R2',
        CIGAR: '40S60M',
        tags: { SA: 'chr4,5000,+,60S40M,60,0;' },
      }),
    ],
    discordant: pair('discordant', 'R1F2', PAIRED_PROPER),
    unflagged: pair('unflagged', 'F1R2', PAIRED),
    interchrom: [record('interchrom', '1', { flags: PAIRED })],
    mateUnmapped: [
      record('mateUnmapped', '1', { flags: PAIRED | MATE_UNMAPPED }),
    ],
    deletion: [
      record('deletion', '1', {
        flags: PAIRED_PROPER,
        pair_orientation: 'F1R2',
        CIGAR: '50M60D50M',
      }),
      ...pair('deletion', 'F1R2', PAIRED_PROPER).slice(1),
    ],
    insertion: [
      record('insertion', '1', {
        flags: PAIRED_PROPER,
        pair_orientation: 'F1R2',
        CIGAR: '50M60I50M',
      }),
      ...pair('insertion', 'F1R2', PAIRED_PROPER).slice(1),
    ],
    smallIndels: [
      record('smallIndels', '1', {
        flags: PAIRED_PROPER,
        pair_orientation: 'F1R2',
        CIGAR: '50M49D20M49I50M',
      }),
      ...pair('smallIndels', 'F1R2', PAIRED_PROPER).slice(1),
    ],
    secondary: [record('secondary', '1', { flags: PAIRED | SECONDARY })],
    longRead: [record('longRead', '1', { flags: 0, CIGAR: '5000M' })],
    longReadSplit: [
      record('longReadSplit', '1', {
        flags: 0,
        CIGAR: '1000S4000M',
        tags: { SA: 'chr4,5000,+,4000S1000M,60,0;' },
      }),
    ],
    longReadIndel: [
      record('longReadIndel', '1', { flags: 0, CIGAR: '2000M80I3000M' }),
    ],
    // An Alu's poly-A tail: the clipped piece lands on Alus genome-wide at
    // MAPQ 0, so neither end of the split is placed twice
    aluTail: [
      record('aluTail', '1', {
        flags: PAIRED_PROPER,
        pair_orientation: 'F1R2',
        score: 48,
        CIGAR: '65S48M38S',
        tags: {
          SA: 'chr2,32916294,+,48S103M,0,4;chr12,66057590,-,103M48S,0,6;',
        },
      }),
      ...pair('aluTail', 'F1R2', PAIRED_PROPER).slice(1),
    ],
    ambiguousDeletion: [
      record('ambiguousDeletion', '1', {
        flags: 0,
        score: 0,
        CIGAR: '50M60D50M',
      }),
    ],
    ambiguousMate: [
      record('ambiguousMate', '1', {
        flags: PAIRED,
        score: 60,
        tags: { MQ: 0 },
      }),
    ],
    syntenyBlock: [record('syntenyBlock', '1', { CIGAR: '100M' })],
    syntenyBlockIndel: [
      record('syntenyBlockIndel', '1', { CIGAR: '100M500D100M' }),
    ],
  }
  const all = Object.values(chains).flat()
  const evidence = [
    'deletion',
    'discordant',
    'insertion',
    'interchrom',
    'longReadIndel',
    'longReadSplit',
    'mateSplit',
    'mateUnmapped',
    'syntenyBlockIndel',
    'unflagged',
  ]

  test('"only" keeps every chain carrying SV evidence, and nothing else', () => {
    expect(names(filterChainFeatures(all, only))).toEqual(evidence)
  })

  test('"exclude" keeps the rest', () => {
    expect(
      names(filterChainFeatures(all, filt({ svSignal: 'exclude' }))),
    ).toEqual(
      Object.keys(chains)
        .filter(n => !evidence.includes(n))
        .sort(),
    )
  })

  // The chain-wide judgement: the mate of a split read, or of a read carrying
  // an SV-size deletion, comes with it whatever its own flags
  test('"only" keeps the concordant mate of an evidence read', () => {
    for (const chain of [chains.mateSplit, chains.deletion]) {
      expect(filterChainFeatures(chain, only)).toHaveLength(2)
    }
  })

  test('keeps everything when the category is absent', () => {
    expect(filterChainFeatures(all, filt())).toHaveLength(all.length)
  })
})

describe('filterChainFeatures split', () => {
  test('"only" hides chains with no supplementary segment', () => {
    const features = pair('plain', 'F1R2', 0)
    expect(filterChainFeatures(features, filt({ split: 'only' }))).toHaveLength(
      0,
    )
  })

  test('"only" keeps chains containing a supplementary segment', () => {
    const chain = [
      ...pair('chimeric', 'F1R2', PROPER_PAIR),
      new SimpleFeature({
        uniqueId: 'chimeric-supp',
        refName: 'ctgA',
        start: 5000,
        end: 5100,
        name: 'chimeric',
        flags: SUPPLEMENTARY,
        pair_orientation: 'F1R2',
      }),
    ]
    expect(names(filterChainFeatures(chain, filt({ split: 'only' })))).toEqual([
      'chimeric',
    ])
  })

  test('"only" keeps a primary whose SA tag names an off-screen supplementary', () => {
    // Only the primary is in view (its supplementary maps outside the fetched
    // region), so no on-screen member carries the supplementary flag — but the
    // SA tag proves the read is split, so it must survive "only split".
    const features = [
      new SimpleFeature({
        uniqueId: 'saonly-1',
        refName: 'ctgA',
        start: 0,
        end: 100,
        name: 'saonly',
        flags: 0,
        pair_orientation: 'F1R2',
        tags: { SA: 'ctgB,5000,+,50S50M,60,0;' },
      }),
    ]
    expect(
      names(filterChainFeatures(features, filt({ split: 'only' }))),
    ).toEqual(['saonly'])
  })

  // The state the old `showOnlySplitAlignments` boolean could not express:
  // hiding the breakpoint evidence to read the background pileup on its own.
  test('"exclude" drops the split chains and keeps the plain ones', () => {
    const chain = [
      ...pair('plain', 'F1R2', 0),
      ...pair('chimeric', 'F1R2', PROPER_PAIR),
      new SimpleFeature({
        uniqueId: 'chimeric-supp',
        refName: 'ctgA',
        start: 5000,
        end: 5100,
        name: 'chimeric',
        flags: SUPPLEMENTARY,
        pair_orientation: 'F1R2',
      }),
    ]
    expect(
      names(filterChainFeatures(chain, filt({ split: 'exclude' }))),
    ).toEqual(['plain'])
  })

  test('keeps everything when the category is absent', () => {
    const features = pair('plain', 'F1R2', 0)
    expect(filterChainFeatures(features, filt())).toHaveLength(2)
  })
})

describe('filterChainFeatures alone', () => {
  const lone = new SimpleFeature({
    uniqueId: 'lone-1',
    refName: 'ctgA',
    start: 0,
    end: 100,
    name: 'lone',
    flags: 0,
    pair_orientation: 'F1R2',
  })

  test('"exclude" drops chains of one and keeps the paired ones', () => {
    const features = [lone, ...pair('mated', 'F1R2', 0)]
    expect(
      names(filterChainFeatures(features, filt({ alone: 'exclude' }))),
    ).toEqual(['mated'])
  })

  test('"only" keeps the chains of one', () => {
    const features = [lone, ...pair('mated', 'F1R2', 0)]
    expect(
      names(filterChainFeatures(features, filt({ alone: 'only' }))),
    ).toEqual(['lone'])
  })

  // A multimapper's secondary alignments come as a pair naming each other's
  // position. Each keys a chain of its own, so every one read as a read alone
  // and "Hide reads without a mate" hid secondary pairs with both mates shown.
  test('a secondary pair with both mates in the window has a mate', () => {
    const secondary = (id: string, start: number, nextPos: number) =>
      new SimpleFeature({
        uniqueId: id,
        refName: 'ctgA',
        start,
        end: start + 100,
        name: 'multi',
        flags: 0x1 | 0x100,
        next_pos: nextPos,
      })
    const features = [
      lone,
      secondary('multi-1', 1000, 1300),
      secondary('multi-2', 1300, 1000),
      secondary('multi-3', 5000, 9000),
    ]
    const kept = filterChainFeatures(features, filt({ alone: 'exclude' }))
    expect(kept.map(f => f.id())).toEqual(['multi-1', 'multi-2'])
  })
})

// Every category is AND-ed.
test('filterChainFeatures ANDs the categories', () => {
  const [lone] = pair('loneDiscordant', 'F1F2', PAIRED | PROPER_PAIR)
  const features = [
    ...pair('plainProper', 'F1R2', PAIRED | PROPER_PAIR),
    ...pair('plainDiscordant', 'F1F2', PAIRED | PROPER_PAIR),
    lone!,
  ]
  // svSignal:only drops plainProper; alone:exclude drops the lone read
  expect(
    names(
      filterChainFeatures(
        features,
        filt({ svSignal: 'only', alone: 'exclude' }),
      ),
    ),
  ).toEqual(['plainDiscordant'])
})

describe('filterChainFeatures dedup guard', () => {
  test('collapses records sharing an id (duplicate index-chunk emit)', () => {
    const [a, b] = pair('dup', 'F1R2', 0)
    // b reuses a's uniqueId → same id(); guard must drop the second
    const dup = new SimpleFeature({ ...b!.toJSON(), uniqueId: a!.id() })
    const out = filterChainFeatures([a!, dup], filt())
    expect(out).toHaveLength(1)
  })

  test('returns the input array unchanged when there are no duplicates', () => {
    const features = pair('uniq', 'F1R2', 0)
    // no-dup fast path: same reference back, no copy
    expect(filterChainFeatures(features, filt())).toBe(features)
  })
})

describe('filterChainFeatures minMapq', () => {
  // a SAM record, whose `score` is its MAPQ
  const read = (name: string, fields: Record<string, unknown>) =>
    new SimpleFeature({
      uniqueId: name,
      refName: 'ctgA',
      start: 0,
      end: 100,
      name,
      flags: 0,
      ...fields,
    })

  test('keeps a read at or over the minimum, record by record', () => {
    const features = [
      read('high', { score: 60 }),
      read('edge', { score: 20 }),
      read('low', { score: 3 }),
      read('zero', { score: 0 }),
    ]
    expect(names(filterChainFeatures(features, filt({ minMapq: 20 })))).toEqual(
      ['edge', 'high'],
    )
    expect(names(filterChainFeatures(features, filt()))).toHaveLength(4)
  })

  test('an unavailable mapping quality passes any minimum, and a synteny block is read by mappingQual', () => {
    const features = [
      read('unavailable', {}),
      read('block', { flags: undefined, mappingQual: 40 }),
      read('weakBlock', { flags: undefined, mappingQual: 5 }),
    ]
    expect(names(filterChainFeatures(features, filt({ minMapq: 1 })))).toEqual([
      'block',
      'unavailable',
      'weakBlock',
    ])
    expect(names(filterChainFeatures(features, filt({ minMapq: 10 })))).toEqual(
      ['block', 'unavailable'],
    )
  })
})

describe('filterChainFeatures read dimensions', () => {
  const FIRST = 0x40
  const SECOND = 0x80
  const PROPER = PAIRED | PROPER_PAIR

  // read1 on `strand` and read2 on the other, so both name one fragment strand
  function mates(
    name: string,
    orientation: string,
    flags: number,
    {
      strand = 1,
      mate = 'ctgA',
      tlen = 400,
    }: { strand?: number; mate?: string; tlen?: number } = {},
  ) {
    const common = {
      refName: 'ctgA',
      name,
      pair_orientation: orientation,
      next_ref: mate,
      template_length: tlen,
      CIGAR: '100M',
    }
    return [
      new SimpleFeature({
        ...common,
        uniqueId: `${name}-1`,
        start: 0,
        end: 100,
        strand,
        flags: flags | FIRST,
      }),
      new SimpleFeature({
        ...common,
        uniqueId: `${name}-2`,
        start: 300,
        end: 400,
        strand: -strand,
        flags: flags | SECOND,
      }),
    ]
  }

  const reads = [
    ...mates('normal', 'F1R2', PROPER),
    ...mates('outward', 'R1F2', PAIRED),
    ...mates('forward', 'F1F2', PAIRED),
    ...mates('reverse', 'R1R2', PAIRED, { strand: -1 }),
    ...mates('fragmentReverse', 'F2R1', PROPER, { strand: -1 }),
    ...mates('elsewhere', '', PAIRED, { mate: 'ctgB' }),
    new SimpleFeature({
      uniqueId: 'single',
      refName: 'ctgA',
      start: 500,
      end: 600,
      name: 'single',
      strand: 1,
      flags: 0,
      CIGAR: '100M',
    }),
  ]
  const kept = (filter: FieldPredicate[]) =>
    names(filterChainFeatures(reads, filter))

  test('pairOrientation keeps the pairs a facet by read files under its values', () => {
    expect(kept([{ field: 'pairOrientation', oneOf: ['LL', 'RR'] }])).toEqual([
      'forward',
      'reverse',
    ])
    expect(kept([{ field: 'pairOrientation', valid: false }])).toEqual([
      'elsewhere',
      'single',
    ])
  })

  test('pairing keeps each record by where it stands in its pair', () => {
    expect(kept([{ field: 'pairing', equal: 'concordant' }])).toEqual([
      'fragmentReverse',
      'normal',
    ])
    expect(kept([{ field: 'pairing', equal: 'unpaired' }])).toEqual(['single'])
    expect(kept([{ field: 'pairing', equal: 'discordant' }])).toEqual([
      'elsewhere',
      'forward',
      'outward',
      'reverse',
    ])
  })

  test('firstOfPairStrand keeps both mates of a reverse fragment', () => {
    const drawn = filterChainFeatures(reads, [
      { field: 'firstOfPairStrand', equal: -1 },
    ])
    expect(drawn.map(f => f.id())).toEqual([
      'reverse-1',
      'reverse-2',
      'fragmentReverse-1',
      'fragmentReverse-2',
    ])
  })

  test('mateRefName keeps the reads whose mate is on the named reference', () => {
    expect(kept([{ field: 'mateRefName', equal: 'ctgB' }])).toEqual([
      'elsewhere',
    ])
    expect(kept([{ field: 'mateRefName', valid: false }])).toEqual(['single'])
  })

  // SAM has such a read's RNEXT name the read's own reference
  test('mateRefName is absent where the mate is unmapped', () => {
    const [mapped] = mates('mapped', '', PAIRED)
    const [lost] = mates('lost', '', PAIRED | MATE_UNMAPPED)
    const keptOf = (filter: FieldPredicate) =>
      names(filterChainFeatures([mapped!, lost!], [filter]))
    expect(keptOf({ field: 'mateRefName', equal: 'ctgA' })).toEqual(['mapped'])
    expect(keptOf({ field: 'mateRefName', valid: false })).toEqual(['lost'])
  })

  test('svKind judges a read by its chain', () => {
    const splitMate = [
      mates('splitMate', 'F1R2', PROPER)[0]!,
      new SimpleFeature({
        uniqueId: 'splitMate-2',
        refName: 'ctgA',
        start: 300,
        end: 400,
        name: 'splitMate',
        strand: -1,
        flags: PROPER | SECOND,
        pair_orientation: 'F1R2',
        CIGAR: '40S60M',
        tags: { SA: 'chr4,5000,+,60S40M,60,0;' },
      }),
    ]
    const features = [...reads, ...splitMate]
    expect(
      names(
        filterChainFeatures(features, [
          { field: 'svKind', equal: 'inversion' },
        ]),
      ),
    ).toEqual(['forward', 'reverse'])
    expect(
      filterChainFeatures(features, [
        { field: 'svKind', equal: 'elsewhere' },
      ]).map(f => f.id()),
    ).toEqual(['elsewhere-1', 'elsewhere-2', 'splitMate-1', 'splitMate-2'])
  })

  test('svKind files a too-close LR pair by the pinned band over the sampled one', () => {
    const library = [90, 95, 100, 105, 110, 98, 102].flatMap((tlen, i) =>
      mates(`proper${i}`, 'F1R2', PROPER, { tlen }),
    )
    const features = [
      ...library,
      ...mates('tooClose', 'F1R2', PAIRED, { tlen: 100 }),
    ]
    const insertion = [{ field: 'svKind', equal: 'insertion' }]
    expect(names(filterChainFeatures(features, insertion))).toEqual([])
    expect(
      names(
        filterChainFeatures(features, insertion, { lower: 150, upper: 600 }),
      ),
    ).toEqual(['tooClose'])
  })

  test('the entries on one dimension read each record once', () => {
    const get = jest.spyOn(SimpleFeature.prototype, 'get')
    const drawn = kept([
      { field: 'pairOrientation', oneOf: ['LL', 'RR'] },
      { field: 'pairOrientation', equal: 'LL' },
    ])
    const orientationReads = get.mock.calls.filter(
      ([field]) => field === 'pair_orientation',
    ).length
    get.mockRestore()
    expect(drawn).toEqual(['forward'])
    expect(orientationReads).toBe(reads.length)
  })
})

describe('filterChainFeatures by aligned references', () => {
  const longRead = (name: string, refName: string, SA?: string) =>
    new SimpleFeature({
      uniqueId: `${name}:${refName}`,
      refName,
      start: 1000,
      end: 2000,
      name,
      flags: 0,
      CIGAR: SA ? '1000M500S' : '1000M',
      ...(SA ? { tags: { SA } } : {}),
    })
  const reads = [
    longRead(
      'fusion',
      'chr9',
      'chr19,7000,+,1200S300M,60,0;chr22,5000,+,1000S200M300S,60,0;',
    ),
    longRead(
      'fusion',
      'chr22',
      'chr9,1001,+,1000M500S,60,0;chr19,7000,+,1200S300M,60,0;',
    ),
    longRead('withinChr9', 'chr9', 'chr9,9000,+,1000S500M,60,0;'),
    longRead('toChr19', 'chr9', 'chr19,7000,+,1000S500M,60,0;'),
    longRead('unsplit', 'chr9'),
  ]
  const onBoth: FieldPredicate[] = [
    { field: 'split', equal: true },
    { field: 'alignedRefNames', equal: 'chr9' },
    { field: 'alignedRefNames', equal: 'chr22' },
  ]

  test('keeps both pieces of a split read aligned to chr9 and chr22', () => {
    expect(
      filterChainFeatures(reads, onBoth).map(f => f.get('uniqueId')),
    ).toEqual(['fusion:chr9', 'fusion:chr22'])
  })

  test('a reference a noneOf excludes is excluded in the adapter spelling too', () => {
    expect(
      withRefNameSpellings([{ field: 'mateRefName', noneOf: ['chr9'] }], name =>
        name.replace('chr', ''),
      ),
    ).toEqual([{ field: 'mateRefName', noneOf: ['chr9', '9'] }])
  })

  test('a reference in the adapter spelling matches its own name', () => {
    const fileSpelled = withRefNameSpellings(onBoth, refName =>
      refName.replace('chr', ''),
    )
    const spelled = (name: string) =>
      new SimpleFeature({
        uniqueId: name,
        refName: '9',
        start: 1000,
        end: 2000,
        name,
        flags: 0,
        CIGAR: '1000M500S',
        tags: { SA: '19,7000,+,1200S300M,60,0;22,5000,+,1000S200M300S,60,0;' },
      })
    expect(
      names(filterChainFeatures([spelled('fusion')], fileSpelled)),
    ).toEqual(['fusion'])
  })

  const mate = (
    name: string,
    flags: number,
    refName: string,
    nextRef: string,
    SA?: string,
  ) =>
    new SimpleFeature({
      uniqueId: `${name}:${flags}`,
      refName,
      start: 1000,
      end: 1100,
      name,
      flags,
      next_ref: nextRef,
      CIGAR: SA ? '60M40S' : '100M',
      ...(SA ? { tags: { SA } } : {}),
    })
  const onChr9AndChr22: FieldPredicate[] = [
    { field: 'alignedRefNames', equal: 'chr9' },
    { field: 'alignedRefNames', equal: 'chr22' },
  ]

  test('keeps both mates of a pair whose read2 alone is split to chr22', () => {
    const pair = [
      mate('pair', 0x41, 'chr9', 'chr9'),
      mate('pair', 0x81, 'chr9', 'chr9', 'chr22,500,+,60S40M,60,0;'),
    ]
    expect(
      filterChainFeatures(pair, [
        { field: 'split', equal: true },
        ...onChr9AndChr22,
      ]).map(f => f.get('uniqueId')),
    ).toEqual(['pair:65', 'pair:129'])
  })

  // A fetch covers one region, so no call holds both mates of such a pair
  test("keeps an unsplit discordant pair with a mate on each, in each region's fetch", () => {
    const chr9Region = [
      mate('pair', 0x41, 'chr9', 'chr22'),
      mate('withinChr9', 0x41, 'chr9', 'chr9'),
      mate('withinChr9', 0x81, 'chr9', 'chr9'),
      // mate unmapped, its RNEXT naming no alignment
      mate('halfMapped', 0x49, 'chr9', 'chr22'),
    ]
    const chr22Region = [mate('pair', 0x81, 'chr22', 'chr9')]
    const kept = (reads: Feature[]) =>
      filterChainFeatures(reads, onChr9AndChr22).map(f => f.get('uniqueId'))
    expect(kept(chr9Region)).toEqual(['pair:65'])
    expect(kept(chr22Region)).toEqual(['pair:129'])
  })
})
