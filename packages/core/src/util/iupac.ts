import { revcom } from './seqUtils.ts'

/**
 * The IUPAC nucleotide codes: each one and the bases it stands for. A motif
 * reads them as character classes (`iupacToRegex`), and a genetic code reads
 * them as the codons a base might make (`generateCodonTable`).
 */
export const IUPAC_BASES: Record<string, string> = {
  A: 'A',
  C: 'C',
  G: 'G',
  T: 'T',
  R: 'AG',
  Y: 'CT',
  S: 'GC',
  W: 'AT',
  K: 'GT',
  M: 'AC',
  B: 'CGT',
  D: 'AGT',
  H: 'ACT',
  V: 'ACG',
  N: 'ACGT',
}

// as character classes, for turning a motif like "NGG" or "GGTNACC" into a regex
const IUPAC_CODES: Record<string, string> = Object.fromEntries(
  Object.entries(IUPAC_BASES).map(([code, bases]) => [
    code,
    bases.length > 1 ? `[${bases}]` : bases,
  ]),
)

export const IUPAC_MOTIF_REGEX = /^[ACGTRYSWKMBDHVN]+$/

export function iupacToRegex(motif: string) {
  let out = ''
  for (const c of motif.toUpperCase()) {
    out += IUPAC_CODES[c] ?? c
  }
  return out
}

// reverse-complement a motif in IUPAC space, so a minus-strand match can be
// found directly on the plus-strand sequence
export function reverseComplementIupac(motif: string) {
  return revcom(motif.toUpperCase())
}

// A motif that reads the same on both strands (most restriction sites) matches
// the plus strand and minus strand at identical coordinates, so scanning both
// would emit every hit twice.
export function isPalindromic(motif: string) {
  return reverseComplementIupac(motif) === motif.toUpperCase()
}
