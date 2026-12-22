/**
 * The index of the binsize a zoom reads, of a file's smallest first: the
 * largest at most 2 bp/px, about half a bin per pixel, else the finest. Going
 * coarser where the expected count is under 1 was declined: binsize matches
 * Juicebox.
 */
export function autoBinSizeIdx(
  binSizes: readonly number[],
  bpPerPx: number,
): number {
  return Math.max(
    0,
    binSizes.findLastIndex(binSize => binSize <= 2 * Math.max(1, bpPerPx)),
  )
}
