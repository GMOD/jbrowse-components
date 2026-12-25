/**
 * The ordering every in-track group-by shares, whatever partitioned the
 * features: named groups first, then the `''` catch-all a dimension files its
 * unanswerable features under, then the overflow bucket a capped partition
 * merged its tail into.
 */

// '\0' cannot collide with a real tag value or refName, and the rank below
// pins it dead last so a merged tail never displaces a named group.
export const OVERFLOW_GROUP_KEY = '\u0000overflow'

// Hard ceiling on the sections an alignments grouping may stack, since each
// runs its own coverage pipeline; the tail past it merges into the overflow
// section. The feature and mark facets stack every value. Also the point past
// which a value scan stops counting a field's distinct values. Coalescing the
// per-lane depth buffers saves nothing (40 lanes over 100 kb is 48 MB either
// way, strands tracked); a binned depth sweep would make this a policy number.
export const MAX_GROUPS = 40

/**
 * The text a field value groups, colors and labels by: a missing value is the
 * `''` catch-all, a VCF's `.` among them, which `@gmod/vcf` hands over as
 * `[undefined]`, and a multi-valued attribute joins, so two features carrying
 * the same list land together.
 */
export function valueText(value: unknown): string {
  return value === undefined || value === null
    ? ''
    : Array.isArray(value)
      ? value
          .filter(v => v !== undefined && v !== null)
          .map(String)
          .join(',')
      : String(value)
}

/**
 * #api
 * Whether a field has no value: absent, empty, or a VCF's `AF=.`, which
 * arrives as `[undefined]`. Text that fails to parse still counts as a value.
 */
export function isMissing(value: unknown) {
  // the number test first: String() of a float costs ~50x an integer's, and a
  // ramp asks this of every feature
  return typeof value === 'number'
    ? false
    : Array.isArray(value)
      ? value.every(v => v === undefined || v === null)
      : valueText(value) === ''
}

function groupKeyRank(key: string) {
  return key === '' ? 1 : key === OVERFLOW_GROUP_KEY ? 2 : 0
}

// an exponent counts where it is signed, as JavaScript, R and Python write one,
// so a name such as the PDB id 1e10 stays text
const NUMERIC = /^-?\d+(\.\d+)?(e[-+]\d+)?$/i
const DIGIT_RUNS = /\d+|\D+/g

function compareRuns(a: string, b: string) {
  const runsA = a.match(DIGIT_RUNS) ?? []
  const runsB = b.match(DIGIT_RUNS) ?? []
  const shared = Math.min(runsA.length, runsB.length)
  for (let i = 0; i < shared; i++) {
    const x = runsA[i]!
    const y = runsB[i]!
    if (x === y) {
      continue
    }
    if (/^\d/.test(x) && /^\d/.test(y)) {
      const nx = Number(x)
      const ny = Number(y)
      if (nx !== ny) {
        return nx < ny ? -1 : 1
      }
      return x.length < y.length ? -1 : 1
    }
    return x < y ? -1 : 1
  }
  return runsA.length - runsB.length
}

/**
 * Numbers first by value, then every other key run by run with digit runs by
 * magnitude, so -1 before 1 and chr2 before chr10. The two classes never
 * interleave: a signed or decimal number read run by run orders differently
 * than by value, and letting them mix made the order intransitive.
 */
export function compareGroupKeys(a: string, b: string) {
  const rankDiff = groupKeyRank(a) - groupKeyRank(b)
  if (rankDiff !== 0 || a === b) {
    return rankDiff
  }
  const numA = NUMERIC.test(a)
  const numB = NUMERIC.test(b)
  if (numA !== numB) {
    return numA ? -1 : 1
  }
  if (numA) {
    // compared rather than subtracted: two exponents past the float range are
    // both Infinity, whose difference is NaN
    const x = Number(a)
    const y = Number(b)
    if (x !== y) {
      return x < y ? -1 : 1
    }
  }
  return compareRuns(a, b)
}

/**
 * The order a facet's `sort` or a categorical scale's `domain` declares: the
 * keys it lists come first, in that order, and the rest follow under
 * `compareGroupKeys`. A listed value is a placement and an unlisted one is not
 * an error.
 */
export function groupKeyComparator(order?: readonly string[]) {
  if (!order?.length) {
    return compareGroupKeys
  }
  const rank = new Map<string, number>()
  order.forEach((key, i) => {
    if (!rank.has(key)) {
      rank.set(key, i)
    }
  })
  return (a: string, b: string) => {
    const ra = rank.get(a) ?? Infinity
    const rb = rank.get(b) ?? Infinity
    return ra !== rb ? (ra < rb ? -1 : 1) : compareGroupKeys(a, b)
  }
}

/**
 * The overflow bucket's chip. Says MERGED because that lane is the one entry
 * in a stack that is not a value, and this label is the only place a reader
 * is told the cap fired at all.
 */
export function overflowLabel(count: number) {
  return `${count} merged values`
}

/**
 * Which section each key stacks into once the cap applies: the first
 * `MAX_GROUPS` keys in natural order keep their own and the rest fold into
 * the overflow section. The catch-all `''` is held out of the merge, since
 * "lacking the value" is an answer users look for. A `sort` orders the
 * sections and never decides which exist, so reordering them changes no
 * key's section.
 */
export function capGroupKeys(keys: Iterable<string>) {
  const ordered = [...new Set(keys)].sort(compareGroupKeys)
  const hasUntagged = ordered.includes('')
  const named = ordered.filter(key => key !== '')
  const merged =
    ordered.length > MAX_GROUPS
      ? named.slice(MAX_GROUPS - (hasUntagged ? 2 : 1))
      : []
  const mergedSet = new Set(merged)
  return {
    mergedCount: merged.length,
    sectionOf: (key: string) => (mergedSet.has(key) ? OVERFLOW_GROUP_KEY : key),
  }
}

/**
 * A group's stable identity: its sort key and the label its chip shows.
 */
export interface GroupId {
  key: string
  label: string
}

/**
 * Identity of the key space a facet hands out keys in: its field. A key means
 * nothing on its own, since `''` is both the ungrouped section and every
 * field's catch-all, so anything keyed by group key is dropped when this
 * moves. The `sort` only orders the keys and is no part of the space, so a
 * reorder keeps what a reader hid.
 */
export function groupKeySpaceOf(
  facet: { field: string; sort?: readonly string[] } | undefined,
) {
  return facet?.field ?? ''
}
