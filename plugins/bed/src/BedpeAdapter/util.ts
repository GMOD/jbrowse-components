import { SimpleFeature } from '@jbrowse/core/util'
import { svClassOfToken } from '@jbrowse/core/util/svAlt'

import { parseStrand } from '../util.ts'

// the SV type is in the column a header names for it, wherever that is, else in
// column 11, where svtools and Sniffles put it
const SV_TYPE_COLUMN = /^sv_?(type|class)$|^type$/i
const DEFAULT_SV_TYPE_COLUMN = 10

function svTypeOf(columns: string[], names: string[] = []) {
  const named = names.findIndex(name => SV_TYPE_COLUMN.test(name))
  const token = columns[named === -1 ? DEFAULT_SV_TYPE_COLUMN : named] ?? ''
  const svType = svClassOfToken(token)
  return svType === '' || svType === 'OTHER' ? undefined : { token, svType }
}

// BEDPE's chrom for an end it has no locus for, as `bedtools bamtobed -bedpe`
// writes whichever end of a pair is unmapped
export const UNMAPPED = '.'

export function featureData(
  line: string,
  uniqueId: string,
  flip: boolean,
  names?: string[],
) {
  const l = line.split('\t')
  const swap = flip || l[0] === UNMAPPED
  const ref1 = l[swap ? 3 : 0]!
  const start1 = +l[swap ? 4 : 1]!
  const end1 = +l[swap ? 5 : 2]!
  const ref2 = l[swap ? 0 : 3]!
  const start2 = +l[swap ? 1 : 4]!
  const end2 = +l[swap ? 2 : 5]!
  // '.' is BED's "missing" marker, so a file that leaves the standard name
  // column unset must not produce the literal string '.'. A score column that
  // holds no number ('.', or Sniffles' ',') leaves the score absent, not NaN.
  const name = l[6] === '.' ? undefined : l[6]
  const scoreNumber = l[7] ? Number(l[7]) : Number.NaN
  const score = Number.isNaN(scoreNumber) ? undefined : scoreNumber
  // Columns 9 and 10 ride with the blocks they describe. Left behind on a
  // flipped row they anchored the feature at one end and gave it the other
  // end's orientation, which every consumer reading a junction edge off the
  // strand then got backwards for that half of the record.
  const strand1 = parseStrand(l[swap ? 9 : 8])
  const strand2 = parseStrand(l[swap ? 8 : 9])
  const extra = l.slice(10)
  const rest = names
    ? Object.fromEntries(names.slice(10).map((n, idx) => [n, extra[idx]]))
    : {}
  const sv = svTypeOf(l, names)

  // `name` and `score` are spread only when the file actually sets them, which
  // is what lets a column past 10 of the same name through. juicer's bedpe is
  // the case that needs it: Arrowhead writes '.' in both standard columns and
  // its corner score in column 12, also called `score`, so an unconditional
  // positional key shadowed the only column the caller ranks domains by.
  return new SimpleFeature({
    ...rest,
    start: start1,
    end: end1,
    type: 'paired_feature',
    refName: ref1,
    strand: strand1,
    ...(name === undefined ? {} : { name }),
    ...(score === undefined ? {} : { score }),
    uniqueId,
    ...(ref2 === UNMAPPED
      ? {}
      : { mate: { refName: ref2, start: start2, end: end2, strand: strand2 } }),
    ...(sv ? { ALT: [`<${sv.token}>`], svType: sv.svType } : {}),
  })
}
