import {
  ALIGNMENTS_FILTER_DEFAULTS,
  compileMapqFilter,
  compileRecordFilter,
  connectionEntries,
  drawnPredicatesOf,
  connectionFilterOf,
  filterProblems,
  flagEntries,
  flagMasksOf,
  junctionEntries,
  junctionFilterOf,
  mergeFilter,
  predicatesOfFilterObject,
  readFieldsEntries,
  readFieldsFormOf,
  readNameOf,
  readPredicatesOf,
  tagEntries,
  tagFiltersOf,
  withField,
  withFields,
  withRefNameSpellings,
} from './alignmentsFilter.ts'
import { DIMENSION_FIELDS } from './filterFields.ts'

import type { FilterableRead } from './alignmentsFilter.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'

const merged = (written: FieldPredicate[]) => mergeFilter(written)

// The defaults left the config schema for this list, so ConfigSlotDefaults no
// longer pins them: a changed default shows here instead
test('the defaults, spelled out', () => {
  expect(ALIGNMENTS_FILTER_DEFAULTS).toEqual([
    { field: 'flags.UNMAP', equal: false },
    { field: 'flags.QCFAIL', equal: false },
    { field: 'flags.DUP', equal: false },
    { field: 'junction.reads', gte: 2 },
    { field: 'junction.splitFraction', gte: 0.01 },
    { field: 'breakpoint.reads', gte: 2 },
  ])
})

describe('the merge by field', () => {
  test('nothing written is the defaults', () => {
    expect(merged([])).toEqual(ALIGNMENTS_FILTER_DEFAULTS)
  })

  test('an entry on another field keeps every default', () => {
    expect(merged([{ field: 'mapq', gte: 20 }])).toEqual([
      ...ALIGNMENTS_FILTER_DEFAULTS,
      { field: 'mapq', gte: 20 },
    ])
  })

  test("an entry replaces its own field's default", () => {
    const list = merged([{ field: 'flags.DUP', equal: true }])
    expect(list.filter(p => p.field === 'flags.DUP')).toEqual([
      { field: 'flags.DUP', equal: true },
    ])
    expect(flagMasksOf(list)).toEqual({ include: 1024, exclude: 4 | 512 })
  })

  test('a bare field removes its defaults and tests nothing', () => {
    const list = merged([{ field: 'flags.DUP' }])
    expect(list.some(p => p.field === 'flags.DUP')).toBe(false)
    expect(flagMasksOf(list).exclude).toBe(4 | 512)
  })

  test('every entry written on one field applies', () => {
    const written = [
      { field: 'mapq', gte: 20 },
      { field: 'mapq', lte: 50 },
    ]
    expect(merged(written).filter(p => p.field === 'mapq')).toEqual(written)
  })
})

describe('a write by field', () => {
  test('replaces the field in place and leaves the rest', () => {
    const written = [
      { field: 'mapq', gte: 20 },
      { field: 'name', equal: 'r1' },
    ]
    expect(withField(written, 'mapq', [{ field: 'mapq', gte: 30 }])).toEqual([
      { field: 'mapq', gte: 30 },
      { field: 'name', equal: 'r1' },
    ])
  })

  test('undefined returns a field to its defaults', () => {
    expect(
      withField([{ field: 'flags.DUP', equal: true }], 'flags.DUP', undefined),
    ).toEqual([])
  })

  test('an empty list over a defaulted field writes the bare field', () => {
    expect(withField([], 'flags.DUP', [])).toEqual([{ field: 'flags.DUP' }])
    expect(withField([{ field: 'mapq', gte: 2 }], 'mapq', [])).toEqual([])
  })

  test('the defaults written back are left unwritten', () => {
    expect(
      withField([{ field: 'junction.reads', gte: 5 }], 'junction.reads', [
        { field: 'junction.reads', gte: 2 },
      ]),
    ).toEqual([])
  })
})

describe('the junction and connection tests', () => {
  test('the defaults floor both counts at two, and a split junction at 1% of its depth', () => {
    expect(junctionFilterOf(merged([]))).toEqual({
      minReads: 2,
      minSplitFraction: { min: 0.01, strict: false },
      nonCanonical: undefined,
    })
    expect(connectionFilterOf(merged([]))).toEqual({
      interchrom: undefined,
      offscreenMates: undefined,
      minInterchromReads: 2,
    })
  })

  test('a removed floor draws every row, and gt is one more than its bound', () => {
    expect(
      junctionFilterOf(merged([{ field: 'junction.reads' }])).minReads,
    ).toBe(1)
    expect(
      connectionFilterOf(merged([{ field: 'breakpoint.reads', gt: 4 }]))
        .minInterchromReads,
    ).toBe(5)
  })

  test.each([
    [{ minReads: 5 }],
    [{ minReads: 1 }],
    [{ nonCanonical: 'only' as const }],
    [{ nonCanonical: 'exclude' as const }],
  ])('a junction write reads back: %j', patch => {
    const list = merged(withFields([], junctionEntries(patch)))
    expect(junctionFilterOf(list)).toMatchObject(patch)
  })

  test.each([
    [
      [{ field: 'junction.class', equal: 'duplication' }],
      { classes: ['duplication'], sources: undefined },
    ],
    [
      [{ field: 'junction.class', oneOf: ['splice', 'inversion'] }],
      { classes: ['splice', 'inversion'], sources: undefined },
    ],
    [
      [{ field: 'junction.source', equal: 'split' }],
      { classes: undefined, sources: ['split'] },
    ],
    [
      [
        { field: 'junction.source', equal: 'gap' },
        { field: 'junction.class', equal: 'deletion' },
      ],
      { classes: ['deletion'], sources: ['gap'] },
    ],
    [[{ field: 'junction.class' }], { classes: undefined, sources: undefined }],
  ])(
    'junction.class lowers to classes and junction.source to sources: %j',
    (written, expected) => {
      const { classes, sources } = junctionFilterOf(merged(written))
      expect({ classes, sources }).toEqual(expected)
    },
  )

  test.each([
    [{ classes: ['splice' as const, 'duplication' as const] }],
    [{ classes: [] }],
  ])('a junction class write reads back: %j', patch => {
    const list = merged(withFields([], junctionEntries(patch)))
    expect(junctionFilterOf(list)).toMatchObject(patch)
  })

  test('a source write reads back and clears with every source', () => {
    const gapOnly = withFields([], junctionEntries({ sources: ['gap'] }))
    expect(gapOnly).toEqual([{ field: 'junction.source', oneOf: ['gap'] }])
    expect(junctionFilterOf(merged(gapOnly))).toMatchObject({
      classes: undefined,
      sources: ['gap'],
    })
    expect(
      withFields(gapOnly, junctionEntries({ sources: ['gap', 'split'] })),
    ).toEqual([])
  })

  test('a class write leaves junction.source alone', () => {
    const gapOnly = [{ field: 'junction.source', equal: 'gap' }]
    expect(
      withFields(gapOnly, junctionEntries({ classes: ['deletion'] })),
    ).toEqual([...gapOnly, { field: 'junction.class', oneOf: ['deletion'] }])
  })

  test('a class write of every class, or none, writes nothing', () => {
    expect(
      withFields(
        [{ field: 'junction.class', equal: 'splice' }],
        junctionEntries({ classes: undefined }),
      ),
    ).toEqual([])
    expect(
      withFields(
        [],
        junctionEntries({
          classes: [
            'splice',
            'deletion',
            'duplication',
            'inversion',
            'translocation',
          ],
        }),
      ),
    ).toEqual([])
  })

  test.each([
    [{ interchrom: 'exclude' as const }],
    [{ offscreenMates: 'only' as const }],
    [{ minInterchromReads: 1 }],
    [{ minInterchromReads: 6 }],
  ])('a connection write reads back: %j', patch => {
    const list = merged(withFields([], connectionEntries(patch)))
    expect(connectionFilterOf(list)).toMatchObject(patch)
  })
})

describe('the read fields the dialog edits', () => {
  test('flag masks write and read back, the defaults unwritten', () => {
    expect(withFields([], flagEntries(0, 1540))).toEqual([])
    const written = withFields([], flagEntries(2, 1540 | 256))
    expect(written).toEqual([
      { field: 'flags.PROPER_PAIR', equal: true },
      { field: 'flags.SECONDARY', equal: false },
    ])
    expect(flagMasksOf(merged(written))).toEqual({
      include: 2,
      exclude: 1540 | 256,
    })
  })

  test('tags replace the tag fields written before', () => {
    const before = [
      { field: 'tags.HP', equal: '1' },
      { field: 'mapq', gte: 20 },
    ]
    const after = withFields(before, tagEntries(before, [{ tag: 'RG' }]))
    expect(after).toEqual([
      { field: 'mapq', gte: 20 },
      { field: 'tags.RG', valid: true },
    ])
    expect(tagFiltersOf(after)).toEqual([{ tag: 'RG' }])
  })

  test('an untouched Submit writes nothing, so entries the dialog cannot show survive', () => {
    const written: FieldPredicate[] = [
      { field: 'tags.HP', oneOf: ['1', '2'] },
      { field: 'tags.NM', lte: 2 },
      { field: 'mapq', gt: 0 },
      { field: 'name', oneOf: ['r1', 'r2'] },
    ]
    const form = readFieldsFormOf(written)
    expect(withFields(written, readFieldsEntries(written, form))).toEqual(
      written,
    )
  })

  test('an edited section keeps the entries the dialog cannot show', () => {
    const written: FieldPredicate[] = [
      { field: 'tags.HP', oneOf: ['1', '2'] },
      { field: 'tags.RG', equal: 'a' },
      { field: 'name', oneOf: ['r1', 'r2'] },
      { field: 'name', equal: 'r1' },
      { field: 'mapq', gt: 0 },
    ]
    const form = readFieldsFormOf(written)
    const after = withFields(
      written,
      readFieldsEntries(written, {
        ...form,
        tags: [{ tag: 'XS' }],
        readName: '',
      }),
    )
    expect(after).toEqual([
      { field: 'tags.HP', oneOf: ['1', '2'] },
      { field: 'name', oneOf: ['r1', 'r2'] },
      { field: 'mapq', gt: 0 },
      { field: 'tags.XS', valid: true },
    ])
  })

  test('a strict MAPQ floor stays strict when its number is edited', () => {
    const written: FieldPredicate[] = [{ field: 'mapq', gt: 20 }]
    const form = readFieldsFormOf(written)
    expect(
      withFields(written, readFieldsEntries(written, { ...form, minMapq: 30 })),
    ).toEqual([{ field: 'mapq', gt: 30 }])
  })

  test('the read name', () => {
    expect(readNameOf([{ field: 'name', equal: 'r1' }])).toBe('r1')
    expect(readNameOf([])).toBeUndefined()
  })
})

describe('the record test', () => {
  const read = (
    flags: number,
    tags: Record<string, unknown> = {},
  ): FilterableRead => ({
    flags,
    getTag: tag => tags[tag],
  })
  const reads = [
    read(0),
    read(4),
    read(1024),
    read(2 | 16),
    read(256),
    read(0, { HP: 1 }),
    read(0, { HP: '2' }),
    read(0, { RG: 'a' }),
  ]
  const T = true
  const F = false

  test.each([
    [{}, [T, F, F, T, T, T, T, T]],
    [{ flagInclude: 2, flagExclude: 1540 | 256 }, [F, F, F, T, F, F, F, F]],
    [{ flagInclude: 0, flagExclude: 0 }, [T, T, T, T, T, T, T, T]],
    [{ tags: [{ tag: 'HP', value: '1' }] }, [F, F, F, F, F, T, F, F]],
    [{ tags: [{ tag: 'HP' }] }, [F, F, F, F, F, T, T, F]],
  ])('%j', (object, kept) => {
    const keeps = compileRecordFilter(
      mergeFilter(predicatesOfFilterObject(object)),
    )
    expect(reads.map(r => keeps?.(r) ?? true)).toEqual(kept)
  })

  test('a tag value is the read’s, and no value passes any read carrying the tag', () => {
    const keeps = compileRecordFilter([
      { field: 'tags.HP', equal: '1' },
      { field: 'tags.RG', valid: true },
    ])!
    expect(keeps(read(0, { HP: 1, RG: 'lib1' }))).toBe(true)
    expect(keeps(read(0, { HP: 2, RG: 'lib1' }))).toBe(false)
    expect(keeps(read(0, { HP: 1 }))).toBe(false)
  })

  // they pick which counted reads are drawn, so the worker applies them after
  // coverage has counted every read (filterChainFeatures.ts)
  test('the read name and the spliced category are not the adapters’', () => {
    expect(
      compileRecordFilter([
        { field: 'name', equal: 'r2' },
        { field: 'spliced', equal: true },
      ]),
    ).toBeUndefined()
  })

  test('a tag row naming no tag tests nothing', () => {
    expect(predicatesOfFilterObject({ tags: [{ tag: '' }] })).toEqual([])
  })
})

test('MAPQ 255, none reported, passes a floor', () => {
  const keeps = compileMapqFilter<number>([{ field: 'mapq', gte: 20 }], q => q)!
  expect([0, 19, 20, 60, 255].map(keeps)).toEqual([
    false,
    false,
    true,
    true,
    true,
  ])
})

describe('problems', () => {
  test('an unknown field and a misused row field', () => {
    expect(
      filterProblems([
        { field: 'mapq', gte: 20 },
        { field: 'tags.HP', equal: '1' },
        { field: 'flags.DUP', equal: true },
        { field: 'flags.NOPE', equal: true },
        { field: 'junction.reads', lte: 4 },
        { field: 'junction.reads', noneOf: [1] },
        { field: 'connection.interchrom', equal: 'yes' },
        { field: 'breakpoint.reads' },
        { field: 'junction.class', oneOf: ['splice', 'duplication'] },
        { field: 'junction.class', equal: 'backsplice' },
        { field: 'junction.class', noneOf: ['splcie'] },
        { field: 'flags.DUP', noneOf: ['yes'] },
        { field: 'connection.interchrom', equal: true, noneOf: [true] },
        { field: 'junction.source', gte: 1 },
        { field: 'svSignal', equal: true },
        { field: 'svSignal', equal: 'only' },
        { field: 'spliced', oneOf: [true] },
      ]).map(p => p.split(',')[0]),
    ).toEqual([
      'no field "flags.NOPE" on an alignment',
      'junction.reads takes a floor (gte or gt)',
      'junction.reads takes a floor (gte or gt)',
      'connection.interchrom takes equal: true or false',
      'junction.class takes equal or oneOf of splice',
      'junction.class takes equal or oneOf of splice',
      'flags.DUP takes true or false',
      'connection.interchrom takes equal: true or false',
      'junction.source takes equal or oneOf of gap',
      'svSignal takes equal: true or false',
      'spliced takes equal: true or false',
    ])
  })
})

test('an entry writing equal beside oneOf is named', () => {
  expect(
    filterProblems([
      { field: 'tags.HP', equal: '1', oneOf: ['1', '2'] },
      { field: 'tags.HP', oneOf: ['1', '2'] },
    ]),
  ).toEqual([
    'tags.HP: equal "1" and a oneOf listing it must both pass, so the oneOf adds nothing; write equal alone',
  ])
  expect(
    filterProblems([{ field: 'tags.NM', equal: 1, oneOf: ['1', '2'] }]),
  ).toEqual([
    'tags.NM: equal 1 and a oneOf listing "1" must both pass, and a number and text compare apart, so only a value reading as the text "1" passes; write that alone',
  ])
})

describe('a flag field', () => {
  test('takes true or false by equal or oneOf, and no bound', () => {
    expect(
      filterProblems([
        { field: 'flags.DUP', equal: false },
        { field: 'flags.UNMAP', equal: true },
        { field: 'flags.DUP', equal: 0 },
        { field: 'flags.UNMAP', gte: 1 },
        { field: 'flags.SECONDARY', oneOf: [true] },
        { field: 'flags.SECONDARY', oneOf: [true, false] },
        { field: 'flags.QCFAIL', oneOf: [1] },
      ]).map(p => p.split(',')[0]),
    ).toEqual([
      'flags.DUP takes true or false',
      'flags.UNMAP takes true or false',
      'flags.QCFAIL takes true or false',
    ])
  })
})

describe('the read dimensions', () => {
  const ENTRIES: FieldPredicate[] = [
    { field: 'pairOrientation', oneOf: ['LL', 'RR'] },
    { field: 'pairing', equal: 'discordant' },
    { field: 'svKind', equal: 'inversion' },
    { field: 'firstOfPairStrand', equal: -1 },
    { field: 'mateRefName', equal: 'chr9' },
  ]

  test('are every facet dimension the filter reads no other way', () => {
    expect([...DIMENSION_FIELDS].sort()).toEqual([
      'alignedRefNames',
      'firstOfPairStrand',
      'mateAssembly',
      'mateRefName',
      'pairOrientation',
      'pairing',
      'svKind',
    ])
  })

  test('reach the worker at the drawn tier, past the adapters', () => {
    expect(readPredicatesOf(ENTRIES)).toEqual(ENTRIES)
    expect(drawnPredicatesOf(ENTRIES)).toEqual(ENTRIES)
    expect(compileRecordFilter(ENTRIES)).toBeUndefined()
    expect(filterProblems(ENTRIES)).toEqual([])
  })

  test('take their own levels and no bound, and valid for the reads with none', () => {
    expect(
      filterProblems([
        { field: 'pairOrientation', equal: 'FR' },
        { field: 'svKind', oneOf: ['inversion', 'inversions'] },
        { field: 'pairing', equal: true },
        { field: 'firstOfPairStrand', gte: 0 },
        { field: 'mateRefName', lt: 3 },
        { field: 'pairOrientation', valid: false },
        { field: 'mateRefName', oneOf: ['chr9', 1] },
      ]).map(p => p.split(', not')[0]),
    ).toEqual([
      'pairOrientation takes equal or oneOf of LR, RL, RR, LL, or valid',
      'svKind takes equal or oneOf of deletionType, duplicationType, inversion, elsewhere, insertion, none, or valid',
      'pairing takes equal or oneOf of concordant, discordant, unpaired, nonPrimary, or valid',
      'firstOfPairStrand takes equal or oneOf of 1, -1, or valid',
      'mateRefName takes equal or oneOf, or valid',
    ])
  })

  // strand is SAM flag 0x10, which the adapters answer and coverage counts by
  test('strand names the flag that asks it', () => {
    expect(filterProblems([{ field: 'strand', equal: -1 }])).toEqual([
      'no field "strand" to filter by; flags.REVERSE asks the same',
    ])
    expect(readPredicatesOf([{ field: 'strand', equal: -1 }])).toEqual([])
  })

  test('a mate or aligned reference is listed beside its other spelling', () => {
    const fileName = (name: string) => (name === 'chr9' ? '9' : name)
    expect(
      withRefNameSpellings(
        [
          { field: 'mateRefName', equal: 'chr9' },
          { field: 'mateRefName', oneOf: ['9', 'ctgB', true] },
          { field: 'mateRefName', valid: false },
          { field: 'pairing', equal: 'chr9' },
          { field: 'alignedRefNames', oneOf: ['chr9', 'chr22'] },
        ],
        fileName,
      ),
    ).toEqual([
      { field: 'mateRefName', oneOf: ['chr9', '9'] },
      { field: 'mateRefName', oneOf: ['9', 'ctgB', true] },
      { field: 'mateRefName', valid: false },
      { field: 'pairing', equal: 'chr9' },
      { field: 'alignedRefNames', oneOf: ['chr9', '9', 'chr22'] },
    ])
  })

  test('an entry writing equal and oneOf keeps the names both admit', () => {
    const fileName = (name: string) => (name === 'chr9' ? '9' : name)
    expect(
      withRefNameSpellings(
        [
          { field: 'mateRefName', equal: 'chr9', oneOf: ['chr9', 'chr22'] },
          { field: 'mateRefName', equal: 'chr9', oneOf: ['chr22'] },
        ],
        fileName,
      ),
    ).toEqual([
      { field: 'mateRefName', oneOf: ['chr9', '9'] },
      { field: 'mateRefName', oneOf: [] },
    ])
    const fileChr = (name: string) => (name === '9' ? 'chr9' : name)
    expect(
      withRefNameSpellings(
        [{ field: 'mateRefName', equal: 9, oneOf: ['9'] }],
        fileChr,
      ),
    ).toEqual([{ field: 'mateRefName', oneOf: ['9', 'chr9'] }])
  })
})

test('the object form lifts member by member', () => {
  expect(
    predicatesOfFilterObject({
      minMapq: 20,
      svSignal: 'only',
      junctions: {
        minReads: 5,
        nonCanonical: 'exclude',
        classes: ['splice', 'duplication'],
      },
      connections: { interchrom: 'exclude', minInterchromReads: 1 },
    }),
  ).toEqual([
    { field: 'mapq', gte: 20 },
    { field: 'svSignal', equal: true },
    { field: 'junction.reads', gte: 5 },
    { field: 'junction.canonical', equal: true },
    { field: 'junction.class', oneOf: ['splice', 'duplication'] },
    { field: 'connection.interchrom', equal: false },
    { field: 'breakpoint.reads' },
  ])
})
