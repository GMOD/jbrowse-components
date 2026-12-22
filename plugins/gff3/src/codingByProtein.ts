import { getAttribute } from '@gmod/gff-nostream'

import type { OriginPiece } from './originSpanning.ts'
import type { LazyGffFeature } from '@gmod/gff-nostream'

function proteinId(row: LazyGffFeature) {
  const id =
    row.type?.toLowerCase() === 'cds'
      ? getAttribute(row, 'protein_id')
      : undefined
  return typeof id === 'string' ? id : undefined
}

/**
 * A gene's children, with a CDS per protein over its own rows where the CDS
 * rows straight under the gene name more than one `protein_id`: the shape the
 * GenBank adapter gives the same record.
 *
 * A row's `ID` does not decide it, since one ID per segment is as common a way
 * to write one spliced CDS as one per protein. Nor does overlap, which a
 * ribosomal slippage has and the hexon and protease of adenovirus's L3 do not.
 */
export function codingByProtein(gene: LazyGffFeature): OriginPiece[] {
  const { type, subfeatures } = gene
  if (!type?.toLowerCase().endsWith('gene')) {
    return subfeatures
  }
  const ids = subfeatures.map(proteinId)
  if (new Set(ids.filter(id => id !== undefined)).size < 2) {
    return subfeatures
  }
  const proteins = new Map<string, OriginPiece>()
  return subfeatures.flatMap((child: OriginPiece, i) => {
    const row = { ...child, sourceIndex: child.sourceIndex ?? i }
    const id = ids[i]
    if (id === undefined || row.subfeatures.length > 0) {
      return [row]
    }
    const protein = proteins.get(id)
    if (protein) {
      protein.start = Math.min(protein.start, row.start)
      protein.end = Math.max(protein.end, row.end)
      protein.subfeatures.push(row)
      return []
    }
    const first = {
      ...row,
      phase: undefined,
      subfeatures: [row],
      sourceIndex: `cds-${id}`,
    }
    proteins.set(id, first)
    return [first]
  })
}
