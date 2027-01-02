import {
  diffTrackConfig,
  flattenTrackConfigDelta,
  mergeTrackConfig,
} from './trackConfigDelta.ts'

import type { DisplayForms } from './trackConfigDelta.ts'

interface Display {
  type?: string
  displayId: string
  [k: string]: unknown
}
interface Cfg {
  type?: string
  trackId: string
  name?: string
  category?: string[]
  filter?: string[]
  adapter?: {
    type: string
    vcfGzLocation: { locationType: string; uri: string }
  }
  displays: Display[]
  [k: string]: unknown
}

const asCfg = (v: Record<string, unknown>) => v as unknown as Cfg
const clone = (v: Cfg) => structuredClone(v)

const base: Cfg = {
  type: 'VariantTrack',
  trackId: 'vcf',
  name: 'my vcf',
  category: ['Variants'],
  adapter: {
    type: 'VcfTabixAdapter',
    vcfGzLocation: { locationType: 'UriLocation', uri: 'v.vcf.gz' },
  },
  displays: [
    { type: 'ChordVariantDisplay', displayId: 'vcf-Chord' },
    { type: 'LinearVariantDisplay', displayId: 'vcf-Linear' },
  ],
}

test('diff of an unchanged config is just the trackId', () => {
  expect(diffTrackConfig(base, clone(base))).toEqual({ trackId: 'vcf' })
})

test('a single display slot edit produces a minimal display-scoped delta', () => {
  const edited = clone(base)
  edited.displays[1]!.height = 250

  const delta = diffTrackConfig(base, edited)
  expect(delta).toEqual({
    trackId: 'vcf',
    displays: [
      { type: 'LinearVariantDisplay', displayId: 'vcf-Linear', height: 250 },
    ],
  })
  expect((delta.displays as unknown[]).length).toBe(1)
  expect(delta).not.toHaveProperty('adapter')
})

test('an edit outlives an admin giving its display another displayId', () => {
  const edited = clone(base)
  edited.displays[1]!.height = 250
  const delta = diffTrackConfig(base, edited)
  const renamed = clone(base)
  renamed.displays[1]!.displayId = 'my-variants'

  expect(mergeTrackConfig(renamed, delta).displays).toEqual([
    { type: 'ChordVariantDisplay', displayId: 'vcf-Chord' },
    {
      type: 'LinearVariantDisplay',
      displayId: 'my-variants',
      height: 250,
    },
  ])
  expect(flattenTrackConfigDelta(renamed, delta)).toEqual([
    {
      path: ['displays', 'LinearVariantDisplay', 'height'],
      from: undefined,
      to: 250,
    },
  ])
})

test('merge reconstructs the edited config from base + delta', () => {
  const edited = clone(base)
  edited.displays[1]!.height = 250
  edited.displays[1]!.color = '#f00'

  const delta = diffTrackConfig(base, edited)
  expect(mergeTrackConfig(base, delta)).toEqual(edited)
})

test('admin change to an untouched field flows through the delta', () => {
  const edited = clone(base)
  edited.displays[1]!.height = 250
  const delta = diffTrackConfig(base, edited)

  const newBase = clone(base)
  newBase.adapter!.vcfGzLocation.uri = 'corrected.vcf.gz'

  const effective = asCfg(mergeTrackConfig(newBase, delta))
  expect(effective.displays[1]!.height).toBe(250)
  expect(effective.adapter!.vcfGzLocation.uri).toBe('corrected.vcf.gz')
})

test('top-level scalar and value-array edits', () => {
  const edited = clone(base)
  edited.name = 'renamed'
  edited.category = ['Variants', 'Extra']

  const delta = diffTrackConfig(base, edited)
  expect(delta).toEqual({
    trackId: 'vcf',
    name: 'renamed',
    category: ['Variants', 'Extra'],
  })
  expect(mergeTrackConfig(base, delta)).toEqual(edited)
})

test('value arrays are replaced wholesale, not element-merged', () => {
  const b: Cfg = {
    trackId: 't',
    displays: [],
    filter: ['jexl:a', 'jexl:b'],
  }
  const e: Cfg = { trackId: 't', displays: [], filter: ['jexl:c'] }
  const delta = diffTrackConfig(b, e)
  expect(delta).toEqual({ trackId: 't', filter: ['jexl:c'] })
  expect(asCfg(mergeTrackConfig(b, delta)).filter).toEqual(['jexl:c'])
})

test('editing one display leaves sibling displays following the base', () => {
  const edited = clone(base)
  edited.displays[1]!.height = 99
  const delta = diffTrackConfig(base, edited)

  const newBase = clone(base)
  newBase.displays[0]!.renderer = 'ChordRendererV2'

  const merged = asCfg(mergeTrackConfig(newBase, delta))
  expect(merged.displays[0]!.renderer).toBe('ChordRendererV2')
  expect(merged.displays[1]!.height).toBe(99)
})

test('a legacy full override collapses to just trackId against an equal base', () => {
  expect(diffTrackConfig(base, clone(base))).toEqual({ trackId: 'vcf' })
})

test('a legacy full override that differs keeps only the differing fields', () => {
  const fullOverride = clone(base)
  fullOverride.displays[1]!.height = 300
  fullOverride.name = 'edited'
  expect(diffTrackConfig(base, fullOverride)).toEqual({
    trackId: 'vcf',
    name: 'edited',
    displays: [
      { type: 'LinearVariantDisplay', displayId: 'vcf-Linear', height: 300 },
    ],
  })
})

test('a reset of an admin-set display slot is a null the merge removes', () => {
  const adminBase = clone(base)
  adminBase.displays[1]!.color = 'red'
  const userReset = clone(adminBase)
  delete userReset.displays[1]!.color

  const delta = diffTrackConfig(adminBase, userReset)
  expect(delta).toEqual({
    trackId: 'vcf',
    displays: [
      { type: 'LinearVariantDisplay', displayId: 'vcf-Linear', color: null },
    ],
  })
  expect(mergeTrackConfig(adminBase, delta)).toEqual(userReset)
})

test('a reset of an admin-set top-level slot is a null the merge removes', () => {
  const userReset = clone(base)
  delete userReset.category

  const delta = diffTrackConfig(base, userReset)
  expect(delta).toEqual({ trackId: 'vcf', category: null })
  expect(mergeTrackConfig(base, delta)).toEqual(userReset)
})

function manhattan(y: Record<string, unknown>) {
  return {
    trackId: 'fst',
    displays: [
      {
        type: 'LinearManhattanDisplay',
        displayId: 'fst-LinearManhattanDisplay',
        scales: { y },
      },
    ],
  }
}
const manhattanBase = manhattan({ domainMax: 50, rules: [{ value: 0.295 }] })

// `stripDefault` drops an emptied list from the snapshot, so the edited side
// holds the list's absence
test('emptying an admin-filled list is a null on the list', () => {
  const emptied = manhattan({ domainMax: 50 })
  const delta = diffTrackConfig(manhattanBase, emptied)
  expect(delta).toEqual({
    trackId: 'fst',
    displays: [
      {
        type: 'LinearManhattanDisplay',
        displayId: 'fst-LinearManhattanDisplay',
        scales: { y: { rules: null } },
      },
    ],
  })
  expect(mergeTrackConfig(manhattanBase, delta)).toEqual(emptied)
})

// The edit left the whole namespace at its default, so `stripDefault` dropped
// `scales` itself; the reset is still of the one member the base set
test('a reset that empties a namespace nulls only what the base set there', () => {
  const rulesOnly = manhattan({ rules: [{ value: 0.295 }] })
  const emptied = {
    trackId: 'fst',
    displays: [
      {
        type: 'LinearManhattanDisplay',
        displayId: 'fst-LinearManhattanDisplay',
      },
    ],
  }
  const delta = diffTrackConfig(rulesOnly, emptied)
  expect(delta).toEqual({
    trackId: 'fst',
    displays: [
      {
        type: 'LinearManhattanDisplay',
        displayId: 'fst-LinearManhattanDisplay',
        scales: { y: { rules: null } },
      },
    ],
  })
  const laterBase = manhattan({ rules: [{ value: 0.295 }], domainMin: 5 })
  expect(mergeTrackConfig(laterBase, delta)).toEqual(
    manhattan({ domainMin: 5 }),
  )
})

test('a null survives the JSON a share link carries', () => {
  const emptied = manhattan({ domainMax: 50 })
  const shared = JSON.parse(
    JSON.stringify(diffTrackConfig(manhattanBase, emptied)),
  ) as Record<string, unknown>
  expect(mergeTrackConfig(manhattanBase, shared)).toEqual(emptied)
})

test('null and an absent member are the same thing to the diff', () => {
  expect(
    diffTrackConfig({ trackId: 't', color: null }, { trackId: 't' }),
  ).toEqual({ trackId: 't' })
  expect(
    diffTrackConfig({ trackId: 't' }, { trackId: 't', color: null }),
  ).toEqual({ trackId: 't' })
})

// The admin can later drop what a user reset. The merge then has nothing to
// remove, and a null reaching `create` would fail the track's hydration.
test('a member the edit left undefined is not written over what the base later sets', () => {
  const base = { trackId: 't' }
  const delta = diffTrackConfig(base, {
    trackId: 't',
    textSearch: { adapter: undefined, attributes: ['product'] },
  })
  const indexed = { ...base, textSearch: { adapter: { type: 'Trix' } } }
  expect(mergeTrackConfig(indexed, delta)).toEqual({
    trackId: 't',
    textSearch: { adapter: { type: 'Trix' }, attributes: ['product'] },
  })
  expect(flattenTrackConfigDelta(indexed, delta).map(c => c.path)).toEqual([
    ['textSearch', 'attributes'],
  ])
})

test('a null over a member the base no longer has leaves no null behind', () => {
  const displays = [
    {
      displayId: 'fst-LinearManhattanDisplay',
      scales: { y: { domainMax: 20, rules: null } },
    },
    {
      type: 'LinearMarkDisplay',
      displayId: 'fst-LinearMarkDisplay',
      minWidthPx: null,
      height: 80,
    },
  ]
  const arc = {
    type: 'LinearMarkDisplay',
    displayId: 'fst-LinearMarkDisplay',
    height: 80,
  }
  expect(
    mergeTrackConfig(
      {
        trackId: 'fst',
        displays: [
          {
            type: 'LinearManhattanDisplay',
            displayId: 'fst-LinearManhattanDisplay',
          },
        ],
      },
      { trackId: 'fst', category: null, displays },
    ),
  ).toEqual({
    trackId: 'fst',
    displays: [
      {
        type: 'LinearManhattanDisplay',
        displayId: 'fst-LinearManhattanDisplay',
        scales: { y: { domainMax: 20 } },
      },
      arc,
    ],
  })
  expect(
    mergeTrackConfig({ trackId: 'fst' }, { trackId: 'fst', displays }),
  ).toEqual({
    trackId: 'fst',
    displays: [
      {
        displayId: 'fst-LinearManhattanDisplay',
        scales: { y: { domainMax: 20 } },
      },
      arc,
    ],
  })
})

test('a display added only by the user is carried whole into the delta', () => {
  const edited = clone(base)
  edited.displays.push({ type: 'LDDisplay', displayId: 'vcf-LD', foo: 1 })
  const delta = diffTrackConfig(base, edited)
  expect(delta.displays).toEqual([
    { type: 'LDDisplay', displayId: 'vcf-LD', foo: 1 },
  ])
  expect((mergeTrackConfig(base, delta).displays as unknown[]).length).toBe(3)
})

test('a delta display under an id the base lacks lands on the base display of its type', () => {
  const merged = mergeTrackConfig(base, {
    trackId: 'vcf',
    displays: [
      { type: 'LinearVariantDisplay', displayId: 'vcf-Retired', height: 80 },
      { displayId: 'vcf-Linear', color: 'red' },
    ],
  })
  expect(merged.displays).toEqual([
    { type: 'ChordVariantDisplay', displayId: 'vcf-Chord' },
    {
      type: 'LinearVariantDisplay',
      displayId: 'vcf-Linear',
      height: 80,
      color: 'red',
    },
  ])
})

// The edited badge and the changes table read the flattened list, so it has to
// pair a migrated id with the same base display the merge lands it on.
test('listing changes pairs a delta display by type as the merge does', () => {
  const withHeight = {
    ...base,
    displays: [
      { type: 'ChordVariantDisplay', displayId: 'vcf-Chord' },
      { type: 'LinearVariantDisplay', displayId: 'vcf-Linear', height: 50 },
    ],
  }
  const unchanged = {
    trackId: 'vcf',
    displays: [
      { type: 'LinearVariantDisplay', displayId: 'vcf-Retired', height: 50 },
    ],
  }
  expect(mergeTrackConfig(withHeight, unchanged)).toEqual(withHeight)
  expect(flattenTrackConfigDelta(withHeight, unchanged)).toEqual([])
  const changed = {
    trackId: 'vcf',
    displays: [
      { type: 'LinearVariantDisplay', displayId: 'vcf-Retired', height: 80 },
    ],
  }
  expect(flattenTrackConfigDelta(withHeight, changed)).toEqual([
    { path: ['displays', 'LinearVariantDisplay', 'height'], from: 50, to: 80 },
  ])
})

test('a delta display of a type the base does not hold is still added', () => {
  const merged = mergeTrackConfig(base, {
    trackId: 'vcf',
    displays: [{ type: 'LDDisplay', displayId: 'vcf-LD', foo: 1 }],
  })
  expect(merged.displays.map(d => d.displayId)).toEqual([
    'vcf-Chord',
    'vcf-Linear',
    'vcf-LD',
  ])
})

test('flatten lists a top-level scalar change as from/to', () => {
  const edited = clone(base)
  edited.name = 'renamed'
  const delta = diffTrackConfig(base, edited)
  expect(flattenTrackConfigDelta(base, delta)).toEqual([
    { path: ['name'], from: 'my vcf', to: 'renamed' },
  ])
})

test('flatten addresses a display edit by display type and omits identity keys', () => {
  const edited = clone(base)
  edited.displays[1]!.color = 'green'
  const delta = diffTrackConfig(base, edited)
  expect(flattenTrackConfigDelta(base, delta)).toEqual([
    {
      path: ['displays', 'LinearVariantDisplay', 'color'],
      from: undefined,
      to: 'green',
    },
  ])
})

test('flatten lists a reset as a change to the default', () => {
  const adminBase = clone(base)
  adminBase.displays[1]!.color = 'red'
  const userReset = clone(adminBase)
  delete userReset.displays[1]!.color
  expect(
    flattenTrackConfigDelta(adminBase, diffTrackConfig(adminBase, userReset)),
  ).toEqual([
    {
      path: ['displays', 'LinearVariantDisplay', 'color'],
      from: 'red',
      to: undefined,
    },
  ])
})

test('flatten recurses nested config objects', () => {
  const edited = clone(base)
  edited.adapter!.vcfGzLocation.uri = 'new.vcf.gz'
  const delta = diffTrackConfig(base, edited)
  expect(flattenTrackConfigDelta(base, delta)).toEqual([
    {
      path: ['adapter', 'vcfGzLocation', 'uri'],
      from: 'v.vcf.gz',
      to: 'new.vcf.gz',
    },
  ])
})

test('flatten reports only real slots of a user-added display, not its stub', () => {
  const edited = clone(base)
  edited.displays.push({ type: 'LDDisplay', displayId: 'vcf-LD', foo: 1 })
  const delta = diffTrackConfig(base, edited)
  expect(flattenTrackConfigDelta(base, delta)).toEqual([
    { path: ['displays', 'LDDisplay', 'foo'], from: undefined, to: 1 },
  ])
})

test('flatten ignores content-free display stubs (only type/displayId)', () => {
  // a base track that omits displays; the edited snapshot gains stub displays
  // plus one real height edit (mirrors baseTrackConfig display injection)
  const noDisplayBase = { trackId: 't', type: 'FeatureTrack' }
  const delta = {
    trackId: 't',
    displays: [
      { type: 'LinearBasicDisplay', displayId: 't-basic', height: 200 },
      { type: 'LinearMarkDisplay', displayId: 't-marks' },
    ],
  }
  expect(flattenTrackConfigDelta(noDisplayBase, delta)).toEqual([
    {
      path: ['displays', 'LinearBasicDisplay', 'height'],
      from: undefined,
      to: 200,
    },
  ])
})

// `type` is identity on a display element and a real edit anywhere else. Skipping
// it by bare key name at every depth hid an adapter/renderer swap from the edited
// badge, from the Reset menu, and from the desktop web export's ship gate — which
// is this same list, so such an edit reached the recipient not at all.
test('flatten reports a nested type change but not a display stub type', () => {
  const noDisplayBase = {
    trackId: 't',
    type: 'FeatureTrack',
    adapter: { type: 'BamAdapter' },
  }
  const delta = {
    trackId: 't',
    adapter: { type: 'CramAdapter' },
    displays: [{ type: 'LinearBasicDisplay', displayId: 't-basic' }],
  }
  expect(flattenTrackConfigDelta(noDisplayBase, delta)).toEqual([
    { path: ['adapter', 'type'], from: 'BamAdapter', to: 'CramAdapter' },
  ])
})

test('flatten reports a renderer type swap inside a display', () => {
  const trackBase = {
    trackId: 't',
    displays: [
      {
        type: 'LinearBasicDisplay',
        displayId: 't-basic',
        renderer: { type: 'SvgFeatureRenderer' },
      },
    ],
  }
  const delta = diffTrackConfig(trackBase, {
    trackId: 't',
    displays: [
      {
        type: 'LinearBasicDisplay',
        displayId: 't-basic',
        renderer: { type: 'PileupRenderer' },
      },
    ],
  })
  expect(flattenTrackConfigDelta(trackBase, delta)).toEqual([
    {
      path: ['displays', 'LinearBasicDisplay', 'renderer', 'type'],
      from: 'SvgFeatureRenderer',
      to: 'PileupRenderer',
    },
  ])
})

describe('an object the display writes whole', () => {
  const forms: DisplayForms = {
    wholeAt: (type, path) =>
      type === 'LinearVariantDisplay' && path.join('.') === 'color',
    keyedAt: () => undefined,
    canonical: (_, display) => display,
  }
  const withColor = (color: Record<string, unknown>) => {
    const conf = clone(base)
    conf.displays[1]!.color = color
    return conf
  }
  const typeColors = withColor({ field: 'type', domain: ['SNV', 'INDEL'] })
  const strandPick = withColor({ field: 'strand' })

  test('a pick stores the object whole, and replaces the base', () => {
    const delta = diffTrackConfig(typeColors, strandPick, forms)
    expect(asCfg(delta).displays).toEqual([
      {
        type: 'LinearVariantDisplay',
        displayId: 'vcf-Linear',
        color: { field: 'strand' },
      },
    ])
    expect(mergeTrackConfig(typeColors, delta, forms)).toEqual(strandPick)
  })

  test("an admin's later member stays out of the user's pick", () => {
    const delta = diffTrackConfig(typeColors, strandPick, forms)
    const adminAddsRange = withColor({
      field: 'type',
      domain: ['SNV', 'INDEL'],
      range: ['red', 'blue'],
    })
    expect(
      asCfg(mergeTrackConfig(adminAddsRange, delta, forms)).displays[1]!.color,
    ).toEqual({ field: 'strand' })
  })

  test('a reset is one null, and the change list names each member it moved', () => {
    const reset = clone(typeColors)
    delete reset.displays[1]!.color
    const delta = diffTrackConfig(typeColors, reset, forms)
    expect(asCfg(delta).displays).toEqual([
      { type: 'LinearVariantDisplay', displayId: 'vcf-Linear', color: null },
    ])
    expect(
      flattenTrackConfigDelta(
        typeColors,
        diffTrackConfig(typeColors, strandPick, forms),
        forms,
      ).map(c => [c.path.join('.'), c.to]),
    ).toEqual([
      ['displays.LinearVariantDisplay.color.field', 'strand'],
      ['displays.LinearVariantDisplay.color.domain', undefined],
    ])
  })

  test('a member delta written before the object was whole drops its nulls', () => {
    expect(
      asCfg(
        mergeTrackConfig(
          typeColors,
          {
            trackId: 'vcf',
            displays: [
              {
                displayId: 'vcf-Linear',
                color: { field: 'strand', domain: null },
              },
            ],
          },
          forms,
        ),
      ).displays[1]!.color,
    ).toEqual({ field: 'strand' })
  })
})

describe('a stored delta in a spelling the base does not use', () => {
  const asType = (display: Record<string, unknown>) =>
    typeof display.mark === 'string'
      ? { ...display, mark: { type: display.mark } }
      : display
  const seen: string[] = []
  const forms: DisplayForms = {
    wholeAt: () => false,
    keyedAt: () => undefined,
    canonical: (type, display) => {
      seen.push(type)
      return asType(display)
    },
  }
  const wiggle = {
    trackId: 'w',
    displays: [
      {
        type: 'LinearWiggleDisplay',
        displayId: 'w-LinearWiggleDisplay',
        mark: { type: 'bar', extent: 'none' },
      },
    ],
  }
  const bareLine = {
    trackId: 'w',
    displays: [{ displayId: 'w-LinearWiggleDisplay', mark: 'line' }],
  }

  test('a bare name merges as the member it names', () => {
    expect(mergeTrackConfig(wiggle, bareLine, forms).displays).toEqual([
      {
        type: 'LinearWiggleDisplay',
        displayId: 'w-LinearWiggleDisplay',
        mark: { type: 'line', extent: 'none' },
      },
    ])
    expect(seen).toContain('LinearWiggleDisplay')
  })

  test('the change list names the member, not the object', () => {
    expect(
      flattenTrackConfigDelta(wiggle, bareLine, forms).map(c => [
        c.path.join('.'),
        c.from,
        c.to,
      ]),
    ).toEqual([['displays.LinearWiggleDisplay.mark.type', 'bar', 'line']])
  })
})

describe('an object the display keys by its field', () => {
  const forms: DisplayForms = {
    wholeAt: () => false,
    keyedAt: (type, path) =>
      type === 'LinearWiggleDisplay' && path.join('.') === 'rows'
        ? { keyedBy: 'field', keyed: ['sort', 'labels', 'colors'] }
        : undefined,
    canonical: (_, display) => display,
  }
  const track = (rows: Record<string, unknown>) => ({
    trackId: 't',
    type: 'QuantitativeTrack',
    displays: [{ type: 'LinearWiggleDisplay', displayId: 't-wig', rows }],
  })

  test('a reorder stores the field beside the order', () => {
    const delta = diffTrackConfig(
      track({ field: 'source' }),
      track({ field: 'source', sort: ['b', 'a'] }),
      forms,
    )
    expect(delta.displays).toEqual([
      {
        type: 'LinearWiggleDisplay',
        displayId: 't-wig',
        rows: { field: 'source', sort: ['b', 'a'] },
      },
    ])
  })

  test("a base that changes field keeps the user's field and order, and drops its own arrangement", () => {
    const delta = diffTrackConfig(
      track({ field: 'source' }),
      track({ field: 'source', sort: ['b', 'a'] }),
      forms,
    )
    const merged = mergeTrackConfig(
      track({ field: 'tissue', sort: ['liver'], labels: { liver: 'L' } }),
      delta,
      forms,
    )
    expect(merged.displays[0]!.rows).toEqual({
      field: 'source',
      sort: ['b', 'a'],
    })
  })

  test("a field change leaves the base's arrangement to the merge", () => {
    const delta = diffTrackConfig(
      track({ field: 'source', sort: ['b', 'a'] }),
      track({ field: 'tissue' }),
      forms,
    )
    expect(delta.displays).toEqual([
      {
        type: 'LinearWiggleDisplay',
        displayId: 't-wig',
        rows: { field: 'tissue' },
      },
    ])
    const merged = mergeTrackConfig(
      track({ field: 'tissue', sort: ['liver', 'lung'] }),
      delta,
      forms,
    )
    expect(merged.displays[0]!.rows).toEqual({
      field: 'tissue',
      sort: ['liver', 'lung'],
    })
  })

  test('a field change clears the pins the base keys by the old field', () => {
    const delta = diffTrackConfig(
      track({ field: 'source', colors: { a: '#f00' } }),
      track({ field: 'tissue' }),
      forms,
    )
    expect(delta.displays).toEqual([
      {
        type: 'LinearWiggleDisplay',
        displayId: 't-wig',
        rows: { field: 'tissue' },
      },
    ])
    const merged = mergeTrackConfig(
      track({ field: 'source', sort: ['b', 'a'], colors: { a: '#f00' } }),
      delta,
      forms,
    )
    expect(merged.displays[0]!.rows).toEqual({ field: 'tissue' })
  })

  test("a base that changes field drops its pins under the user's", () => {
    const delta = diffTrackConfig(
      track({ field: 'source' }),
      track({ field: 'source', colors: { a: '#f00' } }),
      forms,
    )
    const merged = mergeTrackConfig(
      track({ field: 'tissue', colors: { liver: '#0f0' } }),
      delta,
      forms,
    )
    expect(merged.displays[0]!.rows).toEqual({
      field: 'source',
      colors: { a: '#f00' },
    })
  })

  test('a member outside the keyed ones stores alone', () => {
    const delta = diffTrackConfig(
      track({ field: 'source' }),
      track({ field: 'source', step: 8 }),
      forms,
    )
    expect(delta.displays).toEqual([
      { type: 'LinearWiggleDisplay', displayId: 't-wig', rows: { step: 8 } },
    ])
  })
})

describe('a keyed object whose field refines another, variant rows', () => {
  const forms: DisplayForms = {
    wholeAt: () => false,
    keyedAt: (_, path) =>
      path.join('.') === 'rows'
        ? {
            keyedBy: 'field',
            keyed: ['sort', 'labels', 'colors'],
            refines: { haplotype: 'sample' },
          }
        : undefined,
    canonical: (_, display) => display,
  }
  const track = (rows: Record<string, unknown>) => ({
    trackId: 'v',
    type: 'VariantTrack',
    displays: [{ type: 'LinearVariantDisplay', displayId: 'v-var', rows }],
  })
  const hosted = { sort: ['NA12878', 'NA12891'], labels: { NA12878: 'Child' } }

  test.each([
    ['sample', 'haplotype'],
    ['haplotype', 'sample'],
  ])('a switch from %s to %s keeps the base arrangement', (from, to) => {
    const delta = diffTrackConfig(
      track({ field: from }),
      track({ field: to }),
      forms,
    )
    expect(delta.displays).toEqual([
      { type: 'LinearVariantDisplay', displayId: 'v-var', rows: { field: to } },
    ])
    expect(
      mergeTrackConfig(track({ field: from, ...hosted }), delta, forms)
        .displays[0]!.rows,
    ).toEqual({ field: to, ...hosted })
  })

  test('a reorder at the refining field stays over a base at the refined one', () => {
    const delta = diffTrackConfig(
      track({ field: 'sample' }),
      track({ field: 'haplotype', sort: ['NA12891 HP2', 'NA12878 HP1'] }),
      forms,
    )
    expect(
      mergeTrackConfig(track({ field: 'sample', ...hosted }), delta, forms)
        .displays[0]!.rows,
    ).toEqual({
      ...hosted,
      field: 'haplotype',
      sort: ['NA12891 HP2', 'NA12878 HP1'],
    })
  })

  test('a default field the merge ignores is not listed as a change', () => {
    const withDefault: DisplayForms = {
      ...forms,
      keyedAt: (type, path) => {
        const keyed = forms.keyedAt(type, path)
        return keyed && { ...keyed, unwritten: 'sample' }
      },
    }
    const sort = ['NA12891', 'NA12878']
    const delta = diffTrackConfig(track({}), track({ sort }), withDefault)
    expect(asCfg(delta).displays[0]!.rows).toEqual({ field: 'sample', sort })

    const base = track({ field: 'haplotype' })
    expect(
      mergeTrackConfig(base, delta, withDefault).displays[0]!.rows,
    ).toEqual({ field: 'haplotype', sort })
    expect(flattenTrackConfigDelta(base, delta, withDefault)).toEqual([
      {
        path: ['displays', 'LinearVariantDisplay', 'rows', 'sort'],
        from: undefined,
        to: sort,
      },
    ])
  })

  test('a switch to an unrelated field still drops the arrangement', () => {
    const delta = diffTrackConfig(
      track({ field: 'haplotype' }),
      track({ field: 'tissue' }),
      forms,
    )
    expect(
      mergeTrackConfig(track({ field: 'haplotype', ...hosted }), delta, forms)
        .displays[0]!.rows,
    ).toEqual({ field: 'tissue' })
  })
})

describe('a keyed object whose empty value is a change, rows.tree', () => {
  const forms: DisplayForms = {
    wholeAt: () => false,
    keyedAt: (_, path) =>
      path.join('.') === 'rows'
        ? { keyedBy: 'field', keyed: ['sort', 'tree'] }
        : path.join('.') === 'rows.tree'
          ? { keyedBy: 'newick', keyed: ['provenance'], emptyChanges: true }
          : undefined,
    canonical: (_, display) => display,
  }
  const PROVENANCE = { regions: [{ refName: 'chr1', start: 0, end: 9 }] }
  const track = (tree: Record<string, unknown>) => ({
    trackId: 't',
    type: 'QuantitativeTrack',
    displays: [
      {
        type: 'LinearWiggleDisplay',
        displayId: 't-wig',
        rows: { field: 'source', tree },
      },
    ],
  })
  const clustered = track({ newick: '(a,b);', provenance: PROVENANCE })

  test('a delta emptying the newick drops the provenance', () => {
    const merged = mergeTrackConfig(
      clustered,
      {
        trackId: 't',
        displays: [{ displayId: 't-wig', rows: { tree: { newick: null } } }],
      },
      forms,
    )
    expect(merged.displays[0]!.rows).toEqual({ field: 'source', tree: {} })
  })

  test('a newick emptied, then written again, carries no provenance', () => {
    const emptied = mergeTrackConfig(
      clustered,
      diffTrackConfig(clustered, track({}), forms),
      forms,
    )
    expect(emptied.displays[0]!.rows).toEqual({ field: 'source', tree: {} })
    const rewritten = mergeTrackConfig(
      clustered,
      diffTrackConfig(clustered, track({ newick: '(c,(a,b));' }), forms),
      forms,
    )
    expect(rewritten.displays[0]!.rows).toEqual({
      field: 'source',
      tree: { newick: '(c,(a,b));' },
    })
  })
})
