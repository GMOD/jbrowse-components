import { flipCigar, swapIndelCigar } from './cigarReorient.ts'
import { flipCs } from './csOps.ts'
import { csToCigar } from './csToCigar.ts'

// Resolve a PAF row's alignment detail into the perspective the view is anchored
// on. `flip` is set when viewing the query assembly. A CIGAR derived from cs is
// used over a cg, as make-pif does: cs says where the mismatches are, and
// minimap2 writes them into its cg as M. cs (real per-base diffs) maps
// directly in the target perspective; in the query perspective it is flipped,
// except reverse-strand which additionally needs a reverse-complement we don't
// do — there cs is dropped and the flipped CIGAR carries mismatch positions.
// flipCs drops it too when the row states an intron, which is a reference gap
// that the query perspective has no way to write.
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
  let CIGAR = cs ? csToCigar(cs) : cg
  let orientedCs = cs
  if (CIGAR && flip) {
    orientedCs = cs && strand !== -1 ? flipCs(cs) : undefined
    CIGAR = strand === -1 ? flipCigar(CIGAR) : swapIndelCigar(CIGAR)
  }
  return { CIGAR, cs: orientedCs }
}
