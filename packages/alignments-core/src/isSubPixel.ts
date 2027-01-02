/**
 * Whether a base is narrower than a pixel. The slack is for a block that starts
 * at a fractional base, whose 1 bp/px comes back a rounding error over 1.
 */
export function isSubPixel(bpPerPx: number) {
  return bpPerPx > 1 + 1e-6
}
