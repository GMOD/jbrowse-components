import { flipCigar, swapIndelCigar } from './cigarReorient.ts'
import { flipCs } from './csOps.ts'
import { csToCigar } from './csToCigar.ts'

// Resolve a PAF row's alignment detail into the perspective the view is anchored
// on. `flip` is set when viewing the query assembly. A cg CIGAR is used when
// present, otherwise one is derived from cs. cs (real per-base diffs) maps
// directly in the target perspective; in the query perspective it is flipped,
// except reverse-strand which additionally needs a reverse-complement we don't
// do. flipCs drops it too when the row states an intron, which is a reference
// gap that the query perspective has no way to write. Where cs is dropped, the
// CIGAR carries the mismatch positions, so it is derived from cs even beside a
// cg: minimap2 writes a mismatch into its cg as M.
export function orientAlignment({
  cg,
  cs,
  flip,
  strand,
}: {
  cg: string | undefined
  cs: string | undefined
  flip: boolean
  strand: number
}) {
  let CIGAR = cg ?? (cs ? csToCigar(cs) : undefined)
  let orientedCs = cs
  if (CIGAR && flip) {
    orientedCs = cs && strand !== -1 ? flipCs(cs) : undefined
    const own = cs && !orientedCs ? csToCigar(cs) : CIGAR
    CIGAR = strand === -1 ? flipCigar(own) : swapIndelCigar(own)
  }
  return { CIGAR, cs: orientedCs }
}
