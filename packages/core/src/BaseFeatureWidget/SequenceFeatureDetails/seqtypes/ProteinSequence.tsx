import { observer } from 'mobx-react'

import {
  convertCodingSequenceToPeptides,
  translExceptProteinPositions,
} from '../../../util/convertCodingSequenceToPeptides.ts'
import { pluralize } from '../../../util/index.ts'
import SequenceLegend from '../SequenceLegend.tsx'
import { proteinColor, translExceptColor } from '../consts.ts'
import PlainSequence from './PlainSequence.tsx'

import type { TranslExcept } from '../../../util/geneticCodes.ts'
import type { SequenceFeatureDetailsModel } from '../model.ts'
import type { Feat } from '../types.ts'

// Amino-acid overrides we annotate, in display order.
const TRANSL_EXCEPT_LABELS = [
  { aa: '*', name: 'polyA-completed stop' },
  { aa: 'U', name: 'selenocysteine' },
  { aa: 'O', name: 'pyrrolysine' },
]

// A human-readable note for the overridden residues on show: a single CDS row
// carries its whole protein's transl_except, most of it off the row
function translExceptNote(protein: string, positions: ReadonlySet<number>) {
  const parts = TRANSL_EXCEPT_LABELS.flatMap(({ aa, name }) => {
    const n = [...positions].filter(i => protein[i] === aa).length
    return n > 0
      ? [`${n} ${pluralize(n, name)} (${aa}) named by the annotation`]
      : []
  })
  return parts.length > 0 ? parts.join('; ') : undefined
}

const ProteinSequence = observer(function ProteinSequence({
  cds,
  sequence,
  model,
  codonTable,
  starts,
  translExcept = [],
}: {
  cds: Feat[]
  sequence: string
  model: SequenceFeatureDetailsModel
  codonTable: Record<string, string>
  starts?: string[]
  translExcept?: TranslExcept[]
}) {
  const translated = convertCodingSequenceToPeptides({
    cds,
    sequence,
    codonTable,
    starts,
    translExcept,
  })
  // the codon a CDS opens inside of is an `&` there, which is not a residue
  const opensInCodon = (cds[0]?.phase ?? 0) > 0 ? 1 : 0
  const str = translated.slice(opensInCodon)
  const highlightPositions = new Set(
    [...translExceptProteinPositions({ cds, translExcept })].map(
      i => i - opensInCodon,
    ),
  )
  const note = translExceptNote(str, highlightPositions)

  return (
    <>
      {note ? (
        <SequenceLegend items={[{ color: translExceptColor, label: note }]} />
      ) : null}
      <PlainSequence
        model={model}
        color={proteinColor}
        str={str}
        highlight={
          highlightPositions.size
            ? index =>
                highlightPositions.has(index) ? translExceptColor : undefined
            : undefined
        }
      />
    </>
  )
})

export default ProteinSequence
