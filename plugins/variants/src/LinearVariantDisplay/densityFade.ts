import { denseInk } from './matrix/shaders/variantMatrix.js.generated.ts'

/** The power of two `bpPerPx` rounds to, so a zoom re-fades once per doubling */
export function densityRung(bpPerPx: number) {
  return 2 ** Math.round(Math.log2(bpPerPx))
}

// Past this many pixel columns the records are too sparse to share a pixel
const MAX_COLUMNS = 1 << 20

// The width a cell draws at the least, which a record shorter than it is
// stretched to
const FLOOR_PX = 2

/**
 * Each record's alpha factor where records too short to see share pixels on
 * screen, or undefined where none do. A record shorter than the 2 px a cell
 * draws, over pixels that hold at most `n` such records, draws at
 * `denseInk(1 / n)`, so a row's pixel over which every record is alt reaches
 * `DENSE_OPACITY`, and one over which a share of them are reaches
 * `denseInk(share)`: the shade tracks the share of alt records under the pixel
 * instead of whether any is. A record longer than the
 * floor covers its pixels on its own, so it draws at full strength and joins
 * no pixel's count: a deletion spanning a crowd of SNPs is not one of them.
 */
export function recordDensityAlpha(
  featurePositions: Uint32Array,
  bpPerPx: number,
) {
  const n = featurePositions.length / 2
  if (n < 2 || !(bpPerPx > 0)) {
    return undefined
  }
  const floored = (f: number) =>
    featurePositions[2 * f + 1]! - featurePositions[2 * f]! < FLOOR_PX * bpPerPx
  let min = Infinity
  let max = 0
  for (let f = 0; f < n; f++) {
    if (floored(f)) {
      min = Math.min(min, featurePositions[2 * f]!)
      max = Math.max(max, featurePositions[2 * f + 1]!)
    }
  }
  const columns = Math.ceil((max - min) / bpPerPx) + 3
  if (!Number.isFinite(columns) || columns > MAX_COLUMNS) {
    return undefined
  }
  const spanOf = (f: number) => {
    const x1 = Math.floor((featurePositions[2 * f]! - min) / bpPerPx)
    return [x1, x1 + FLOOR_PX] as const
  }
  const cover = new Uint32Array(columns)
  let shared = false
  for (let f = 0; f < n; f++) {
    if (!floored(f)) {
      continue
    }
    const [x1, x2] = spanOf(f)
    for (let x = x1; x < x2; x++) {
      cover[x]!++
      if (cover[x]! > 1) {
        shared = true
      }
    }
  }
  if (!shared) {
    return undefined
  }
  const alpha = new Float32Array(n)
  for (let f = 0; f < n; f++) {
    let most = 1
    if (floored(f)) {
      const [x1, x2] = spanOf(f)
      for (let x = x1; x < x2; x++) {
        most = Math.max(most, cover[x]!)
      }
    }
    alpha[f] = most > 1 ? denseInk(1 / most) : 1
  }
  return alpha
}

function sameAlpha(a: Float32Array | undefined, b: Float32Array | undefined) {
  return (
    a === b ||
    (a !== undefined &&
      b !== undefined &&
      a.length === b.length &&
      a.every((v, i) => v === b[i]))
  )
}

/** Whether two per-region fades give every record the same alpha */
export function sameRegionRecordAlpha(
  a: ReadonlyMap<number, Float32Array | undefined>,
  b: ReadonlyMap<number, Float32Array | undefined>,
) {
  return (
    a.size === b.size &&
    [...a].every(([k, alpha]) => b.has(k) && sameAlpha(alpha, b.get(k)))
  )
}

/** `abgr` with its alpha scaled by `factor` */
export function fadeAbgr(abgr: number, factor: number) {
  return (
    (((Math.round((abgr >>> 24) * factor) & 0xff) << 24) |
      (abgr & 0xffffff)) >>>
    0
  )
}

/**
 * `colors` with each cell's alpha scaled by its record's factor; the same
 * array when there is none
 */
export function fadeCellColors(
  colors: Uint32Array,
  cellFeatureIndices: ArrayLike<number>,
  numCells: number,
  alpha: Float32Array | undefined,
) {
  if (!alpha) {
    return colors
  }
  const out = colors.slice()
  for (let i = 0; i < numCells; i++) {
    const a = alpha[cellFeatureIndices[i]!]!
    if (a < 1) {
      out[i] = fadeAbgr(out[i]!, a)
    }
  }
  return out
}
