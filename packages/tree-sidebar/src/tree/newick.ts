import { quoteName } from '@gmod/hclust'
import { parseNewick, preorder } from '@gmod/newick'

import type { NewickNode } from '@gmod/newick'

/** A newick string read once: its tree, or why it has none. */
export type NewickRead =
  | { tree: NewickNode; problem?: undefined }
  | { tree?: undefined; problem: string }

// The parser reads an unclosed tree as far as it goes and throws a TypeError
// for a `)` too many, so the brackets are counted here, past the quoted names
// and bracketed comments it skips.
function bracketProblem(newick: string) {
  const bare = newick.replaceAll(/'(?:[^']|'')*'|\[[^\]]*\]/g, '')
  let depth = 0
  for (const c of bare) {
    depth += c === '(' ? 1 : c === ')' ? -1 : 0
    if (depth < 0) {
      return 'it closes a bracket it never opened'
    }
  }
  return depth > 0
    ? 'it opens a bracket it never closes'
    : bare.includes("'")
      ? 'it opens a quoted name it never closes'
      : bare.includes('(') || bare.includes(';')
        ? undefined
        : 'it has no brackets, so it is a name or a path rather than a tree'
}

/**
 * The tree `newick` spells, or what is wrong with it. Whatever takes a newick
 * from a config or a file reads it through here, and rewrites the tree after.
 */
export function readNewick(newick: string): NewickRead {
  const problem = bracketProblem(newick)
  if (problem) {
    return { problem }
  }
  try {
    const tree = parseNewick(newick)
    // a number after a bracket that is no merge height is a support value,
    // which the grammar has as the node's name
    return {
      tree: lengthsOf(tree)
        ? tree
        : parseNewick(newick, { postParenNumeric: 'name' }),
    }
  } catch (error) {
    return { problem: `${error}` }
  }
}

/** `problem` as a line naming what holds the newick, a setting or a file. */
export function newickNotice(where: string, problem: string) {
  return `${where} does not read as newick: ${problem}`
}

/**
 * A value for `tree` built from its leaves up, which every rewrite of a tree
 * is: `leaf` gives a leaf's, and `fork` a node's from its children's, in order.
 * It changes nothing in `tree`, whose parse is cached.
 *
 * Iterative, as every walk here: a single-linkage dendrogram is a caterpillar
 * as deep as it has leaves, and recursion throws past about 5000. A child's
 * value is let go once its parent has it, since keeping every string
 * `writeNewick` builds is quadratic.
 */
export function foldTree<T>(
  tree: NewickNode,
  leaf: (node: NewickNode) => T,
  fork: (node: NewickNode, children: T[]) => T,
): T {
  const values = new Map<NewickNode, T>()
  for (const node of preorder(tree).reverse()) {
    values.set(
      node,
      node.children?.length
        ? fork(
            node,
            node.children.map(child => {
              const value = values.get(child)!
              values.delete(child)
              return value
            }),
          )
        : leaf(node),
    )
  }
  return values.get(tree)!
}

/** The leaves left to right, which is row order. */
export function leavesOf(tree: NewickNode): NewickNode[] {
  // `preorder` visits a node's last child first
  return preorder(tree)
    .filter(node => !node.children?.length)
    .reverse()
}

/** The names of the leaves that have one, left to right. */
export function leafNames(tree: NewickNode): string[] {
  return leavesOf(tree).flatMap(({ name }) =>
    name === undefined ? [] : [name],
  )
}

/**
 * How a tree's numbers read. Newick's `length` means two things depending on
 * who wrote the tree, and the two need opposite layouts:
 *
 * - `branch`, `(A:0.1,B:0.2)`: a branch's length, summed from the root. What a
 *   `.nh` carries, and `@gmod/hclust` from v5 on.
 * - `height`, `(A,B)1.5`: a merge's height, counted down from the root. The
 *   number sits in the node's label slot, which `@gmod/hclust` wrote through
 *   v4, and a session saved back then still holds one.
 *
 * A leaf carrying a length is the tell, since the label slot follows a `)` and
 * a leaf has none. Support values fill that slot too, and no merge stands
 * higher than the one above it: `(((a,b)100,c)60,d)` is a topology with no
 * lengths. Undefined for one of those, and for a tree of zeros.
 */
export function lengthsOf(tree: NewickNode): 'branch' | 'height' | undefined {
  const nodes = preorder(tree)
  // hclust v3 wrote four decimals, and could round a merge under the one below
  const under = (child: number, height: number) => child <= height + 2e-4
  return !nodes.some(node => (node.length ?? 0) > 0)
    ? undefined
    : nodes.some(node => !node.children?.length && node.length !== undefined)
      ? 'branch'
      : nodes.every(
            ({ children, length }) =>
              !children?.length ||
              (length !== undefined &&
                children.every(child => under(child.length ?? 0, length))),
          )
        ? 'height'
        : undefined
}

/**
 * `tree` turned towards `order`, the way ggtree's `rotate` and `flip` turn a
 * clade without changing what it says: at every node the children are ordered
 * by the earliest `order` index among their leaves, and children holding no
 * listed leaf keep the order they were written in.
 *
 * A phylogeny fixes its leaf order only up to a rotation at each node, so the
 * order is a preference rather than a placement: `['B','C','D']` on
 * `((A,B),(C,D))` gives `B,A,C,D`, because A rides with B.
 */
export function rotateTree(
  tree: NewickNode,
  order: readonly string[],
): NewickNode {
  const rank = new Map<string | undefined, number>()
  for (const [i, name] of order.entries()) {
    if (!rank.has(name)) {
      rank.set(name, i)
    }
  }
  return foldTree(
    tree,
    node => ({ node, first: rank.get(node.name) ?? order.length }),
    (node, children) => {
      const turned = children.toSorted((a, b) => a.first - b.first)
      return {
        node: { ...node, children: turned.map(child => child.node) },
        first: turned[0]!.first,
      }
    },
  ).node
}

/**
 * Whether `tree` lists the names of `order` that it holds in `order`'s order.
 * Asked of a tree `rotateTree` turned towards `order`, it is whether any
 * rotation of the tree does.
 */
export function treeLists(tree: NewickNode, order: readonly string[]) {
  const place = new Map<string, number>()
  for (const [i, name] of leafNames(tree).entries()) {
    if (!place.has(name)) {
      place.set(name, i)
    }
  }
  let last = -1
  for (const name of new Set(order)) {
    const at = place.get(name)
    if (at !== undefined) {
      if (at < last) {
        return false
      }
      last = at
    }
  }
  return true
}

/**
 * `tree` with each leaf renamed, left to right; a leaf written bare has no name
 * to hand.
 */
export function renameLeaves(
  tree: NewickNode,
  rename: (name: string | undefined) => string | undefined,
): NewickNode {
  return foldTree<NewickNode>(
    tree,
    node => ({ ...node, name: rename(node.name) }),
    (node, children) => ({ ...node, children }),
  )
}

/**
 * `tree` with each leaf standing for its rows, `rowsOf` its name: renamed to
 * the one row, or a fork over the several, as a sample leaf stands for its
 * haplotype rows and a species leaf for the species and its second copy. The
 * rows join where the leaf did and split at no height. A row another leaf names
 * is that leaf's own, and a leaf with no row stays as it is.
 */
export function leavesToRows(
  tree: NewickNode,
  rowsOf: (leaf: string) => readonly string[],
): NewickNode {
  const named = new Set(leafNames(tree))
  const branches = leavesOf(tree).some(leaf => leaf.length !== undefined)
  const rowsFor = (leaf: string) =>
    rowsOf(leaf).filter(row => row === leaf || !named.has(row))
  return foldTree<NewickNode>(
    tree,
    node => {
      const rows = node.name === undefined ? [] : rowsFor(node.name)
      return rows.length > 1
        ? {
            length: node.length ?? 0,
            children: rows.map(name =>
              branches ? { name, length: 0 } : { name },
            ),
          }
        : { ...node, name: rows[0] ?? node.name }
    },
    (node, children) => ({ ...node, children }),
  )
}

/**
 * `tree` cut to the leaves `keep` names, the topology among them kept and a
 * node left with one child collapsed into it; undefined where it keeps none.
 *
 * Only branch lengths add up as a node collapses. A merge height is the
 * node's own, and adding it to a bare leaf would turn the whole tree into one
 * with branch lengths (`lengthsOf`).
 */
export function cutTree(
  tree: NewickNode,
  keep: ReadonlySet<string>,
): NewickNode | undefined {
  const branches = lengthsOf(tree) === 'branch'
  return foldTree<NewickNode | undefined>(
    tree,
    node => (node.name !== undefined && keep.has(node.name) ? node : undefined),
    (node, cut) => {
      const children = cut.filter(child => child !== undefined)
      const [only] = children
      return children.length > 1
        ? { ...node, children }
        : only && branches
          ? { ...only, length: (only.length ?? 0) + (node.length ?? 0) }
          : only
    },
  )
}

// hclust's `quoteName` leaves these bare, and the parser then reads no name for
// an empty one and trims a space at either end
function losesNameBare(name: string) {
  return name === '' || name !== name.trim()
}

function quotedName(name: string) {
  return losesNameBare(name)
    ? `'${name.replaceAll("'", "''")}'`
    : quoteName(name)
}

/**
 * `newick`, written by hclust over leaves named `names` left to right, with the
 * names quoted that hclust writes bare and the parser would not read back.
 */
export function withReadableNames(newick: string, names: readonly string[]) {
  let leaf = 0
  return names.some(losesNameBare)
    ? renameNewickLeaves(newick, () => names[leaf++])
    : newick
}

/**
 * `tree` as newick, which `parseNewick` reads back to it.
 *
 * **Escaping the grammar is `quoteName`'s**, imported rather than restated. A leaf name is
 * an arbitrary string out of somebody's data file, and one holding a `(` or a
 * `,` written bare is grammar: it parses back as a different tree, silently.
 *
 * Both readings of `length` survive (`lengthsOf`): a merge height goes back in
 * the label slot, since writing it as `:1.5` would add the first `:` in the
 * string and turn the whole tree into one with branch lengths.
 */
export function writeNewick(tree: NewickNode): string {
  const branches = leavesOf(tree).some(leaf => leaf.length !== undefined)
  const label = ({ name, length }: NewickNode) =>
    `${name === undefined ? '' : quotedName(name)}${
      length === undefined ? '' : `${branches ? ':' : ''}${length}`
    }`
  return `${foldTree(
    tree,
    label,
    (node, children) => `(${children.join(',')})${label(node)}`,
  )};`
}

/**
 * `newick` with each leaf renamed, for a tree kept as text. Text that is no
 * tree comes back as it is, so a saved session holding it still loads.
 */
export function renameNewickLeaves(
  newick: string,
  rename: (name: string | undefined) => string | undefined,
) {
  try {
    return writeNewick(renameLeaves(parseNewick(newick), rename))
  } catch {
    return newick
  }
}
