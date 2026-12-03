// Cytosine sequence context for methylation display. CpG is near-universal in
// mammals; plants also methylate CHG and CHH (H = A/C/T), which need their own
// view. 'all' shows every cytosine regardless of neighbours.
export type CytosineContext = 'CG' | 'CHG' | 'CHH' | 'all'

/** A context the bases after a cytosine settle it into. */
export type CytosineContextLevel = Exclude<CytosineContext, 'all'>

/**
 * Contexts as one key or as a set of levels. A set matches the cytosines the
 * sequence settles into one of its levels, so `['CHG', 'CHH']` drops a C,H at
 * the sequence's end or before an N. All three levels mean 'all': every
 * cytosine, those whose context the sequence cannot settle included.
 */
export type CytosineContexts = CytosineContext | readonly CytosineContextLevel[]

const A = 65
const C = 67
const G = 71
const T = 84

const LEVEL_BIT: Record<CytosineContextLevel, number> = {
  CG: 1,
  CHG: 2,
  CHH: 4,
}
const LEVELS: readonly CytosineContextLevel[] = ['CG', 'CHG', 'CHH']
const NON_CPG = LEVEL_BIT.CHG | LEVEL_BIT.CHH
const EVERY_LEVEL = LEVEL_BIT.CG | NON_CPG
const UNSETTLED = 8
const EVERY_CYTOSINE = EVERY_LEVEL | UNSETTLED

const COMPLEMENT_CODE = new Int16Array(128).fill(-1)
COMPLEMENT_CODE[A] = T
COMPLEMENT_CODE[T] = A
COMPLEMENT_CODE[C] = G
COMPLEMENT_CODE[G] = C

// A non-ASCII character folds past the complement table, so it reads as -1,
// a base no test admits.
function templateCode(
  seq: string,
  pos: number,
  isReverse: boolean,
  offset: number,
) {
  const code = seq.charCodeAt(isReverse ? pos - offset : pos + offset) & ~0x20
  return code > 127 ? -1 : isReverse ? COMPLEMENT_CODE[code]! : code
}

const isH = (code: number) => code === A || code === C || code === T

// The bit of the context the bases after a cytosine settle it into. The third
// base is read only when the mask could admit CHG or CHH, which keeps CpG to
// the two bases its pattern names.
function contextBit(
  seq: string,
  pos: number,
  isReverse: boolean,
  mask: number,
) {
  const second = templateCode(seq, pos, isReverse, 1)
  return second === G
    ? LEVEL_BIT.CG
    : !isH(second)
      ? UNSETTLED
      : mask & NON_CPG
        ? nonCpgBit(templateCode(seq, pos, isReverse, 2))
        : 0
}

const nonCpgBit = (third: number) =>
  third === G ? LEVEL_BIT.CHG : isH(third) ? LEVEL_BIT.CHH : UNSETTLED

/**
 * #api
 * The mask `matchesCytosineContextMask` tests, built once per read or region
 * rather than per base. See `CytosineContexts` for what a set of levels admits.
 */
export function cytosineContextMask(contexts: CytosineContexts) {
  const mask =
    typeof contexts === 'string'
      ? contexts === 'all'
        ? EVERY_CYTOSINE
        : LEVEL_BIT[contexts]
      : contexts.reduce((bits, level) => bits | LEVEL_BIT[level], 0)
  return mask === EVERY_LEVEL ? EVERY_CYTOSINE : mask
}

/**
 * #api
 * The level bit of the context the cytosine at read position `pos` sits in,
 * when `mask` (`cytosineContextMask`) admits it, and 0 when it does not or the
 * base is no cytosine; one walk of at most three bases answers both. Under
 * 'all' a cytosine the sequence cannot settle answers a bit that
 * `cytosineContextLevelOf` names no level for. A caller keeping the call keeps
 * this bit as its context.
 *
 * The context is read on the template (the strand the C is on), 5'->3'.
 * For forward reads the stored sequence is the template, so we read forward from
 * `pos`. getModPositions works reverse-strand reads in stored-sequence space,
 * where the template runs backwards and complemented, so we read backwards from
 * `pos` and complement each base before matching.
 *
 * **Char codes, not characters, and that is the whole shape of this function.**
 * Folding case with `& ~0x20` on the code and comparing numbers keeps a probe
 * to arithmetic, where lower-casing the character and the pattern base beside
 * it is two string operations per base. It is asked at that volume: the
 * fill-unmarked methylation walk asks up to twice for every aligned base of
 * every read (getMethBins), and bisulfite asks at every candidate cytosine.
 * `plugins/alignments/benches/modFillView.bench.ts` measures the saving within
 * the phase this runs in, which differs from the saving in isolation.
 *
 * `charCodeAt` past either end of the string is NaN and `NaN & ~0x20` is 0 — an
 * index no base test admits and the complement table holds -1 at — so the
 * walk runs off the read as an unsettled context with no separate bounds test.
 * `features/modCoverage/readBaseCounts.ts` folds case the same way and notes it.
 */
export function cytosineContextBit(
  seq: string,
  pos: number,
  isReverse: boolean,
  mask: number,
) {
  return templateCode(seq, pos, isReverse, 0) === C
    ? contextBit(seq, pos, isReverse, mask) & mask
    : 0
}

/**
 * #api
 * Whether `mask` admits more than one level, so a call's level tells it apart
 * from the others drawn beside it.
 */
export function admitsSeveralCytosineContexts(mask: number) {
  return (mask & (mask - 1)) !== 0
}

/**
 * #api
 * The level a `cytosineContextBit` names, none for 0 or an unsettled cytosine.
 */
export function cytosineContextLevelOf(bit: number) {
  return LEVELS.find(level => LEVEL_BIT[level] === bit)
}

/**
 * #api
 * Whether the cytosine at read position `pos` sits in a context `mask`
 * (`cytosineContextMask`) admits; `cytosineContextBit` also says which. Under
 * 'all' it reads the cytosine alone.
 */
export function matchesCytosineContextMask(
  seq: string,
  pos: number,
  isReverse: boolean,
  mask: number,
) {
  return (
    templateCode(seq, pos, isReverse, 0) === C &&
    (mask === EVERY_CYTOSINE ||
      (contextBit(seq, pos, isReverse, mask) & mask) !== 0)
  )
}

/**
 * #api
 * Whether the cytosine at read position `pos` sits in the given context; a
 * caller asking per base builds the mask once and calls
 * `matchesCytosineContextMask`.
 */
export function matchesCytosineContext(
  seq: string,
  pos: number,
  isReverse: boolean,
  context: CytosineContext,
) {
  return matchesCytosineContextMask(
    seq,
    pos,
    isReverse,
    cytosineContextMask(context),
  )
}
