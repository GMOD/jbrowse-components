import { quoteName } from '@gmod/hclust'
import { parseNewick } from '@gmod/newick'

import { clusterLayout, leaves } from './hierarchy.ts'
import {
  cutTree,
  leafNames,
  leavesToRows,
  lengthsOf,
  readNewick,
  renameNewickLeaves,
  rotateTree,
  treeLists,
  writeNewick,
} from './newick.ts'

import type { NewickNode } from '@gmod/newick'

// The parser's own coverage lives in @gmod/newick. What is left here is the
// pairing this package depends on and that package cannot test: @gmod/hclust
// writes the newick and @gmod/newick reads it, so the two have to agree exactly,
// and tree-sidebar relies on the default post-paren reading resolving to
// hclust's merge height rather than to a bootstrap value.

function roundTrip(names: string[]) {
  return leafNames(parseNewick(`(${names.map(quoteName).join(',')})1.2345;`))
}

test('reads hclust serialization: numeric post-paren is a merge height', () => {
  expect(parseNewick('(A,B)1.5;')).toEqual({
    length: 1.5,
    children: [{ name: 'A' }, { name: 'B' }],
  })
})

// A bootstrap/support label sits exactly where hclust puts its merge height. A
// `:` anywhere means phylo newick, so the number is support, not a length —
// reading it as a length made the cumulative layout sum support values (often
// 0-100) into the branch distances and flatten the real ones.
test('reads a post-paren numeric as a name when the tree has : lengths', () => {
  expect(parseNewick('((A:0.1,B:0.2)95,(C:0.1,D:0.1)80);')).toEqual({
    children: [
      {
        name: '95',
        children: [
          { name: 'A', length: 0.1 },
          { name: 'B', length: 0.2 },
        ],
      },
      {
        name: '80',
        children: [
          { name: 'C', length: 0.1 },
          { name: 'D', length: 0.1 },
        ],
      },
    ],
  })
})

// A quoted colon must not flip the whole tree into the phylo reading.
test('a colon inside a quoted label leaves the tree in hclust form', () => {
  expect(parseNewick("('chr1:100-200','chr2:1-50')1.5;")).toEqual({
    length: 1.5,
    children: [{ name: 'chr1:100-200' }, { name: 'chr2:1-50' }],
  })
})

test('leaves a label with no metacharacter unquoted', () => {
  expect(quoteName('GM12878')).toBe('GM12878')
  expect(quoteName('E003-H1_Cell_Line')).toBe('E003-H1_Cell_Line')
})

// A bare space is read as part of the label, so quoting it would change the
// serialized form of nearly every clustered track to fix nothing. Variants'
// phased rows are named `NA18536 HP1`, and the space is load-bearing since hover
// and subtree filtering match leaf names against row names.
test('leaves a label whose only special character is a space unquoted', () => {
  expect(quoteName('NA18536 HP1')).toBe('NA18536 HP1')
  expect(quoteName('Brain Angular Gyrus')).toBe('Brain Angular Gyrus')
  expect(roundTrip(['NA18536 HP1', 'NA18748 HP2'])).toEqual([
    'NA18536 HP1',
    'NA18748 HP2',
  ])
})

test('quotes a label carrying a metacharacter, doubling literal quotes', () => {
  expect(quoteName('cells (vHMEC)')).toBe("'cells (vHMEC)'")
  expect(quoteName('has, a comma')).toBe("'has, a comma'")
  expect(quoteName('chr1:100-200')).toBe("'chr1:100-200'")
  expect(quoteName("o'brien")).toBe("'o''brien'")
})

// Three of the Roadmap 127-epigenome names carry parentheses. Written bare, the
// parenthesis is grammar: `(BLD.CD4.NPC)` parsed back as an internal node
// wrapping a leaf of that name, so `treeDescribesRows` saw leaves that weren't
// the rows on screen and the dendrogram silently vanished behind StaleTreeHint.
test('round-trips a parenthesised label as one leaf', () => {
  const name =
    'Primary T helper naive cells from peripheral blood (BLD.CD4.NPC)'
  expect(roundTrip(['GM12878', name, 'K562'])).toEqual([
    'GM12878',
    name,
    'K562',
  ])
})

// Worse than the parenthesis case, because the tree comes back the wrong SHAPE:
// the comma splits one leaf into two, so every row below it is labeled with its
// neighbour's name rather than the tree just not drawing.
test('round-trips a label containing a comma as one leaf', () => {
  expect(roundTrip(['A', 'has, a comma', 'B'])).toEqual([
    'A',
    'has, a comma',
    'B',
  ])
})

test('round-trips a label containing a literal quote', () => {
  expect(roundTrip(['A', "o'brien", 'B'])).toEqual(['A', "o'brien", 'B'])
})

test('renameNewickLeaves hands a bare leaf undefined and keeps every length', () => {
  const seen: (string | undefined)[] = []
  const renamed = renameNewickLeaves('((a:1,:2):0.5,b:3);', name => {
    seen.push(name)
    return name === undefined ? 'blank' : name.toUpperCase()
  })
  expect(seen).toContain(undefined)
  expect(renamed).toBe('((A:1,blank:2):0.5,B:3);')
})

test('renameNewickLeaves hands back text that is no tree', () => {
  const newick = '(a,b));'
  expect(renameNewickLeaves(newick, () => 'x')).toBe(newick)
})

const FOUR = '((A,B),(C,D));'

function rotate(newick: string, domain: string[]) {
  return leafNames(rotateTree(parseNewick(newick), domain))
}

describe('a domain rotates the tree rather than reordering against it', () => {
  it('brings the listed leaf forward with its clade', () => {
    expect(rotate(FOUR, ['C'])).toEqual(['C', 'D', 'A', 'B'])
  })

  // The distinguishing case, and the one the slot descriptions quote: a flat
  // reorder would give B,C,D,A. A rotation cannot separate A from B, so A rides
  // along in second place and the dendrogram still draws.
  it('honours the order only as far as the topology allows', () => {
    expect(rotate(FOUR, ['B', 'C', 'D'])).toEqual(['B', 'A', 'C', 'D'])
  })

  it('orders leaves in different clades by their own earliest index', () => {
    expect(rotate(FOUR, ['D', 'B'])).toEqual(['D', 'C', 'B', 'A'])
  })

  it('leaves the tree alone for a name matching no leaf', () => {
    expect(rotate(FOUR, ['rn6'])).toEqual(['A', 'B', 'C', 'D'])
  })

  it('places a repeated name once, at its first index', () => {
    expect(rotate(FOUR, ['D', 'B', 'D'])).toEqual(rotate(FOUR, ['D', 'B']))
  })

  // Stability is what lets an unlisted clade come back: the rotation is derived
  // from the current domain every time, so emptying it restores file order only
  // if nothing was sorted along the way.
  it('keeps clades holding no listed leaf in the order they were written', () => {
    expect(rotate('(((A,B),(C,D)),(E,F));', ['E'])).toEqual([
      'E',
      'F',
      'A',
      'B',
      'C',
      'D',
    ])
  })

  // `parsedTree` is cached per newick string, so an in-place sort would compound
  // across domain changes. Returning the input unrotated for an empty domain
  // would pass an equality check and hide exactly that.
  it('never hands back the tree it was given', () => {
    const parsed = parseNewick(FOUR)
    const rotated = rotateTree(parsed, [])
    expect(rotated).toEqual(parsed)
    expect(rotated).not.toBe(parsed)
    expect(rotated.children![0]).not.toBe(parsed.children![0])
  })

  it('leaves the tree it was given unmutated', () => {
    const parsed = parseNewick(FOUR)
    rotateTree(parsed, ['D', 'B'])
    expect(leafNames(parsed)).toEqual(['A', 'B', 'C', 'D'])
  })

  // The shape this package exists to draw: a single-linkage dendrogram is a
  // caterpillar whose depth is its leaf count, and the recursive form throws
  // past about 5000 tips.
  it('rotates a caterpillar deeper than the call stack', () => {
    const TIPS = 6000
    let deep: NewickNode = { name: 'l0' }
    for (let i = 1; i < TIPS; i++) {
      deep = { name: `i${i}`, length: 1, children: [deep, { name: `l${i}` }] }
    }
    const names = leafNames(rotateTree(deep, ['l0']))
    expect(names).toHaveLength(TIPS)
    expect(names[0]).toBe('l0')
  })
})

describe('readNewick', () => {
  it.each([
    ['((a,b),c);'],
    ['((a,b),c)'],
    ['a;'],
    ["('a (x)','b''s',c);"],
    ["(a[&&NHX:S=it's],b[)]);"],
  ])('reads %s', newick => {
    expect(readNewick(newick)).toEqual({ tree: parseNewick(newick) })
  })

  // cut to the clade under the 100, its numbers would pass for merge heights
  it('reads support values as names, and merge heights as lengths', () => {
    const { tree } = readNewick('(((a,b)60,c)100,d);')
    expect(writeNewick(cutTree(tree!, new Set(['a', 'b', 'c']))!)).toBe(
      '((a,b)60,c)100;',
    )
    expect(lengthsOf(cutTree(tree!, new Set(['a', 'b', 'c']))!)).toBeUndefined()
    expect(lengthsOf(readNewick('((a,b)1.5,c)3;').tree!)).toBe('height')
  })

  // hclust v3, which JBrowse v4.2 shipped, rounded one merge under another
  it('reads a merge rounded under the one below it as a height', () => {
    expect(lengthsOf(readNewick('((a,b)990.0001,c)990.0000;').tree!)).toBe(
      'height',
    )
  })

  // the parser throws a TypeError for the first and reads the rest as far as
  // they go, so each one drew nothing and said nothing
  it.each([
    ['((a,b),c));', /closes a bracket it never opened/],
    ['((a,b),c;', /opens a bracket it never closes/],
    ["(a,'b);", /quoted name it never closes|bracket it never closes/],
    ['tree.nwk', /a name or a path rather than a tree/],
  ])('says what is wrong with %s', (newick, problem) => {
    expect(readNewick(newick).tree).toBeUndefined()
    expect(readNewick(newick).problem).toMatch(problem)
  })

  // @gmod/newick 1.1.0 reads this as `b`, and later versions throw on it
  it('does not throw on a comma outside the brackets', () => {
    expect(() => readNewick('a,b;')).not.toThrow()
  })
})

describe('treeLists', () => {
  const lists = (newick: string, order: string[]) =>
    treeLists(rotateTree(parseNewick(newick), order), order)

  it('holds for an order some rotation lists, partial ones included', () => {
    expect(lists(FOUR, ['D', 'C', 'B', 'A'])).toBe(true)
    expect(lists(FOUR, ['B', 'C', 'D'])).toBe(true)
    expect(lists(FOUR, [])).toBe(true)
  })

  it('fails for an order that parts a clade', () => {
    expect(lists(FOUR, ['A', 'C', 'B'])).toBe(false)
  })

  it('reads past a name no leaf has', () => {
    expect(lists(FOUR, ['rn6', 'D', 'A'])).toBe(true)
  })
})

const cut = (newick: string, keep: string[]) => {
  const tree = cutTree(parseNewick(newick), new Set(keep))
  return tree && writeNewick(tree)
}

describe('cutTree', () => {
  it('keeps a clade, and the topology among scattered leaves', () => {
    const tree = '((A:1,(B:1,C:1):1):1,(D:1,E:1):1);'
    expect(leafNames(parseNewick(cut(tree, ['B', 'C'])!))).toEqual(['B', 'C'])
    expect(cut(tree, ['A', 'C', 'D'])).toBe('((A:1,C:2):1,D:2);')
  })

  it('collapses unary nodes and keeps the leaf order', () => {
    expect(cut('((A:1,B:1):2,(C:1,D:1):2);', ['B', 'D'])).toBe('(B:3,D:3);')
  })

  it('leaves nothing where it keeps no leaf, and drops a leaf with no name', () => {
    expect(cut('((A,B),C);', ['x'])).toBeUndefined()
    expect(cut('((A,),C);', ['A', 'C'])).toBe('(A,C);')
  })

  // A merge height is absolute, so a collapsing node must drop its own rather
  // than add it: summing invents a depth, and a bare leaf that gains a length
  // turns the tree into one with branch lengths, stranding leaves mid-tree.
  it('drops merge heights as it collapses a node', () => {
    const tree = cutTree(parseNewick('((A,B)4,(C,D)1)5;'), new Set(['A', 'C']))!
    expect(tree).toEqual({
      length: 5,
      children: [{ name: 'A' }, { name: 'C' }],
    })
    const laid = clusterLayout(tree, 100, 80, true)
    expect(leaves(laid).map(l => l.y)).toEqual([80, 80])
  })
})

describe('leavesToRows', () => {
  const toRows = (newick: string, rows: Record<string, string[]>) =>
    writeNewick(leavesToRows(parseNewick(newick), leaf => rows[leaf] ?? []))

  it('forks a leaf over its rows, renames it to a lone one, and keeps the rest', () => {
    expect(
      toRows('((S0:1,S1:2):1,S2:3);', {
        S0: ['S0 HP1', 'S0 HP2'],
        S1: ['S1 HP1'],
      }),
    ).toBe('(((S0 HP1:0,S0 HP2:0):1,S1 HP1:2):1,S2:3);')
  })

  it('forks a leaf over itself and its copy', () => {
    expect(toRows('((a,b),c);', { a: ['a', 'a~2'] })).toBe('(((a,a~2)0,b),c);')
  })

  it('leaves a row to the leaf that names it', () => {
    const rows = { a: ['a', 'a~2'], 'a~2': ['a~2'] }
    expect(toRows('((a,b),a~2);', rows)).toBe('((a,b),a~2);')
  })
})

// A single-linkage dendrogram is a caterpillar as deep as it has leaves, and a
// recursive walk throws RangeError past about 5000 tips. `rows.kept` is
// persisted, so a shared session carrying a focus would throw on every load
// (hierarchy.test.ts lays out a 50,000-tip caterpillar).
test('a caterpillar deeper than the call stack cuts, forks and writes', () => {
  const DEPTH = 20_000
  let deep: NewickNode = { name: 'l0' }
  for (let i = 1; i < DEPTH; i++) {
    deep = { name: `i${i}`, length: 1, children: [deep, { name: `l${i}` }] }
  }
  const keep = ['l0', 'l500', 'l9000', `l${DEPTH - 1}`]
  expect(leafNames(cutTree(deep, new Set(keep))!)).toEqual(keep)
  const forked = leavesToRows(deep, leaf => [leaf, `${leaf}~2`])
  expect(leafNames(forked)).toHaveLength(2 * DEPTH)
  expect(leafNames(parseNewick(writeNewick(deep)))).toHaveLength(DEPTH)
})
