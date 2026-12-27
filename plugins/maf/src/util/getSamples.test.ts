import { parseNewick } from '@gmod/newick'

import {
  collectLeafNames,
  getSamplesFromConfig,
  normalizeSamples,
  resolveSamplesFromTree,
} from './getSamples.ts'

import type { NewickNode } from '@gmod/newick'

const noTree = undefined

describe('getSamplesFromConfig sample-set resolution', () => {
  test('no tree → samples config is the set, in listed order', async () => {
    const { samples } = await getSamplesFromConfig(noTree, ['b', 'a'])
    expect(samples.map(s => s.name)).toEqual(['b', 'a'])
  })

  test('no tree, no samples → empty (caller discovers from data)', async () => {
    const { samples } = await getSamplesFromConfig(noTree, [])
    expect(samples).toEqual([])
  })
})

test('says which of the samples slot the guide tree leaves out', async () => {
  const { samples, warnings } = await getSamplesFromConfig(
    {
      uri: `data:text/plain,${encodeURIComponent('((hg38,mm10),panTro6);')}`,
      locationType: 'UriLocation',
    },
    ['hg38', 'mm39', 'panTro6', { id: 'rn7' }],
  )
  expect(samples.map(s => s.name)).toEqual(['hg38', 'mm10', 'panTro6'])
  expect(warnings).toEqual([
    '2 of the 4 species in the samples slot are not in the guide tree, which sets the rows, and are not shown: mm39,rn7',
  ])
})

describe('getSamplesFromConfig with samplesTsvLocation', () => {
  const local = (file: string) => ({
    localPath: require.resolve(file),
    locationType: 'LocalPathLocation' as const,
  })
  const tsv = local('./test_data/species.tsv')

  test('with no samples of its own, the table is the set, in its order', async () => {
    const { samples } = await getSamplesFromConfig(noTree, [], tsv)
    expect(samples).toEqual([
      {
        name: 'c',
        label: 'Species C',
        color: '#f00',
        assemblyName: 'cAsm',
        clade: 'x',
      },
      { name: 'a', label: 'Species A', assemblyName: 'aAsm', clade: 'y' },
    ])
  })

  test('the table narrows a tree, keeps its order and wins over samples', async () => {
    const { samples, treeNewick } = await getSamplesFromConfig(
      local('./test_data/species.nh'),
      [
        {
          id: 'a',
          label: 'Config A',
          color: 'blue',
          clade: 'config',
          size: 3,
        },
      ],
      tsv,
    )
    expect(samples).toEqual([
      {
        name: 'a',
        label: 'Species A',
        color: 'blue',
        assemblyName: 'aAsm',
        clade: 'y',
        size: 3,
      },
      {
        name: 'c',
        label: 'Species C',
        color: '#f00',
        assemblyName: 'cAsm',
        clade: 'x',
      },
    ])
    expect(collectLeafNames(parseNewick(treeNewick!))).toEqual(['a', 'c'])
  })

  test('says which of the set the table leaves out', async () => {
    const { warnings } = await getSamplesFromConfig(
      local('./test_data/species.nh'),
      [],
      tsv,
    )
    expect(warnings).toEqual([
      expect.stringContaining('1 of the 3 samples in the guide tree'),
    ])
  })
})

test('a table column named assemblyConfigLocation leaves the samples entry its location', async () => {
  const { samples } = await getSamplesFromConfig(
    noTree,
    [{ id: 'a', assemblyConfigLocation: { uri: 'a.json' } as never }],
    {
      uri: `data:text/plain,${encodeURIComponent('name\tassemblyConfigLocation\tclade\na\tb.json\ty\n')}`,
      locationType: 'UriLocation',
    },
  )
  expect(samples).toEqual([
    {
      name: 'a',
      label: 'a',
      clade: 'y',
      assemblyConfigLocation: { uri: 'a.json' },
    },
  ])
})

test.each([['((a,b),c));'], ['((a,b),c;'], ['<html>not found</html>']])(
  'a tree file reading %s names itself as the problem',
  async tree => {
    await expect(
      getSamplesFromConfig(
        {
          uri: `data:text/plain,${encodeURIComponent(tree)}`,
          locationType: 'UriLocation',
        },
        [],
      ),
    ).rejects.toThrow('The guide tree (treeLocation) does not read as newick')
  },
)

describe('collectLeafNames', () => {
  test('depth-first leaf order from a Newick tree', () => {
    const tree = parseNewick(
      '((microvolvox:0.5,minivolvox:0.3):0.2,(simvolvox:0.2,volvox:0.1):0.4);',
    )
    expect(collectLeafNames(tree)).toEqual([
      'microvolvox',
      'minivolvox',
      'simvolvox',
      'volvox',
    ])
  })

  test('preserves haplotype-suffixed leaf names', () => {
    const tree = parseNewick('(Species1.1:0.1,Species1.2:0.2,Species2.1:0.3);')
    expect(collectLeafNames(tree)).toEqual([
      'Species1.1',
      'Species1.2',
      'Species2.1',
    ])
  })

  test('single leaf', () => {
    expect(collectLeafNames(parseNewick('(A);'))).toEqual(['A'])
  })
  // Left-to-right order is row order, and a guide tree promises no depth bound.
  // Recursion threw here past a few thousand tips, during sample resolution —
  // so it failed the whole track, not one drawing pass.
  test('a caterpillar deeper than the call stack keeps its leaf order', () => {
    let deep: NewickNode = { name: 'l0' }
    for (let i = 1; i < 20_000; i++) {
      deep = { name: `i${i}`, children: [deep, { name: `l${i}` }] }
    }
    const names = collectLeafNames(deep)
    expect(names).toHaveLength(20_000)
    expect(names.slice(0, 3)).toEqual(['l0', 'l1', 'l2'])
    expect(names.at(-1)).toBe('l19999')
  })
})

test('string array — id used as label fallback', () => {
  expect(normalizeSamples(['hg38', 'mm10'])).toEqual([
    { name: 'hg38', label: 'hg38' },
    { name: 'mm10', label: 'mm10' },
  ])
})

test('object array with explicit label and color preserved', () => {
  expect(
    normalizeSamples([
      { id: 'hg38', label: 'Human', color: 'red' },
      { id: 'mm10', label: 'Mouse' },
    ]),
  ).toEqual([
    { name: 'hg38', label: 'Human', color: 'red' },
    { name: 'mm10', label: 'Mouse', color: undefined },
  ])
})

test('every other key of an entry is an attribute of its row', () => {
  expect(normalizeSamples([{ id: 'mm39', clade: 'Glires' }])).toEqual([
    { name: 'mm39', label: 'mm39', clade: 'Glires' },
  ])
})

test('an empty assemblyName is none, so the row opens the assembly its id names', () => {
  const [row] = normalizeSamples([{ id: 'hg38', assemblyName: '' }])
  expect(row).not.toHaveProperty('assemblyName')
})

test('object array — missing label defaults to id', () => {
  expect(normalizeSamples([{ id: 'hg38' }])).toEqual([
    { name: 'hg38', label: 'hg38', color: undefined },
  ])
})

test('empty array', () => {
  expect(normalizeSamples([])).toEqual([])
})

// Each entry is read on its own. The array used to be typed off element 0, so a
// list that started with a name read every object after it as a name — `String`
// of an object — and one that started with an object read the plain names as
// objects with an `undefined` id, which threw out of sample resolution and so
// failed the whole track.
test('an array may mix plain names and objects', () => {
  expect(
    normalizeSamples(['hg38', { id: 'mm10', label: 'Mouse', color: 'red' }]),
  ).toEqual([
    { name: 'hg38', label: 'hg38' },
    { name: 'mm10', label: 'Mouse', color: 'red' },
  ])
  expect(
    normalizeSamples([{ id: 'mm10', label: 'Mouse' }, 'hg38']),
  ).toMatchObject([
    { name: 'mm10', label: 'Mouse' },
    { name: 'hg38', label: 'hg38' },
  ])
})

test('an entry naming nothing is dropped, not made a nameless row', () => {
  expect(
    normalizeSamples(['', '  ', { label: 'Human' } as never, { id: 'mm10' }]),
  ).toEqual([{ name: 'mm10', label: 'mm10' }])
})

describe('resolveSamplesFromTree', () => {
  const tree = '((hg38:0.1,mm10:0.2):0.3,panTro6:0.4);'

  test('leaf order from tree, id used as label when no config override', () => {
    const samples = resolveSamplesFromTree(tree, [])
    expect(samples.map(s => s.name)).toEqual(['hg38', 'mm10', 'panTro6'])
    expect(samples[0]).toEqual({ name: 'hg38', label: 'hg38' })
  })

  test('config override applies label and color to matching leaf', () => {
    const overrides = [
      { name: 'hg38', label: 'Human', color: 'red' },
      { name: 'mm10', label: 'Mouse' },
    ]
    const samples = resolveSamplesFromTree(tree, overrides)
    expect(samples[0]).toEqual({ name: 'hg38', label: 'Human', color: 'red' })
    expect(samples[1]).toEqual({
      name: 'mm10',
      label: 'Mouse',
      color: undefined,
    })
    // leaf with no override falls back to id=label
    expect(samples[2]).toEqual({ name: 'panTro6', label: 'panTro6' })
  })

  test('tree order takes precedence over config order', () => {
    // config lists mm10 first, but tree has hg38 first
    const overrides = [
      { name: 'mm10', label: 'Mouse' },
      { name: 'hg38', label: 'Human' },
    ]
    const samples = resolveSamplesFromTree(tree, overrides)
    expect(samples.map(s => s.name)).toEqual(['hg38', 'mm10', 'panTro6'])
  })

  test('haplotype-suffixed leaf names preserved', () => {
    const haplotypes = '(Species1.1:0.1,Species1.2:0.2);'
    const samples = resolveSamplesFromTree(haplotypes, [])
    expect(samples.map(s => s.name)).toEqual(['Species1.1', 'Species1.2'])
  })
})

// Ids are matched against the file's source tokens character for character, so
// a stray space is a total mismatch that reads as a correct config. Trimmed at
// the source, so the id the sidebar labels with, the id `rowIndexBySrc` keys on
// and the id the adapter matches are one string.
describe('sample ids are trimmed where they are created', () => {
  test('the string-array config form', () => {
    expect(normalizeSamples([' hg38', 'panTro4 '])).toEqual([
      { name: 'hg38', label: 'hg38' },
      { name: 'panTro4', label: 'panTro4' },
    ])
  })

  test('the object config form, label left alone when given', () => {
    expect(normalizeSamples([{ id: ' hg38 ', label: 'Human ' }])).toEqual([
      { name: 'hg38', label: 'Human ' },
    ])
    expect(normalizeSamples([{ id: ' hg38 ' }])).toEqual([
      { name: 'hg38', label: 'hg38' },
    ])
  })

  test('Newick leaf names', () => {
    expect(collectLeafNames(parseNewick('(( hg38 , panTro4 ),mm10);'))).toEqual(
      ['hg38', 'panTro4', 'mm10'],
    )
  })
})
