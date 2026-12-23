// The packed form keeps 28 bits of length, so a longer op is written as several
// words that sum to it.
export const MAX_PACKED_LEN = 2 ** 28 - 1

export function pushPacked(out: number[], len: number, code: number) {
  for (let rest = len; rest > 0; rest -= MAX_PACKED_LEN) {
    out.push(((Math.min(rest, MAX_PACKED_LEN) << 4) | code) >>> 0)
  }
}
