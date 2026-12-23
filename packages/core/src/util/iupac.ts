import { revcom } from './seqUtils.ts'

/**
 * The IUPAC nucleotide codes: each one and the bases it stands for. A motif
 * reads them as character classes (`iupacToRegex`), and a genetic code reads
 * them as the codons a base might make (`generateCodonTable`).
 */
export const IUPAC_BASES = {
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
} as const satisfies Record<string, string>

/**
 * Every sequence the IUPAC codes in `s` stand for: one for a plain base, four
 * for an `N`, 64 for `NNN`. A code the table does not hold stands for itself,
 * so a gap or a space reads as a sequence no genetic code has an entry for.
 */
export function iupacReadings(s: string): string[] {
  const basesOf: Partial<Record<string, string>> = IUPAC_BASES
  let out = ['']
  for (const code of s) {
    const bases = (basesOf[code] ?? code).split('')
    out = out.flatMap(prefix => bases.map(base => prefix + base))
  }
  return out
}

// as character classes, for turning a motif like "NGG" or "GGTNACC" into a regex
const IUPAC_CODES: Record<string, string> = Object.fromEntries(
  Object.entries(IUPAC_BASES).map(([code, bases]) => [
    code,
    bases.length > 1 ? `[${bases}]` : bases,
  ]),
)

export const IUPAC_MOTIF_REGEX = new RegExp(
  `^[${Object.keys(IUPAC_BASES).join('')}]+$`,
)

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
