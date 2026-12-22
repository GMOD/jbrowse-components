import { getAttribute } from '@gmod/gff-nostream'

import type { OriginPiece } from './originSpanning.ts'
import type { LazyGffFeature } from '@gmod/gff-nostream'

function isCDS(feature: LazyGffFeature) {
  return feature.type?.toLowerCase() === 'cds'
}

/**
 * A gene's children, with a CDS per protein over its own rows where the CDS
 * rows straight under the gene each name one `protein_id` and not all the same
 * one: the shape the GenBank adapter gives the same record.
 *
 * A row's `ID` does not decide it, since one ID per segment is as common a way
 * to write one spliced CDS as one per protein. Nor does overlap, which a
 * ribosomal slippage has and the hexon and protease of adenovirus's L3 do not.
 */
export function codingByProtein(gene: LazyGffFeature): OriginPiece[] {
  const children: OriginPiece[] = gene.subfeatures
  // `clip` gathers a gene before it cuts it, and keys each child of its pieces
  const gathered = children[0]?.childKey !== undefined
  if (gathered || !gene.type?.toLowerCase().endsWith('gene')) {
    return children
  }
  const ids = children.map(child =>
    isCDS(child) ? getAttribute(child, 'protein_id') : undefined,
  )
  const named = new Set(ids.filter((_, i) => isCDS(children[i]!)))
  if (named.size < 2 || ![...named].every(id => typeof id === 'string')) {
    return children
  }
  const proteins = new Map<unknown, OriginPiece>()
  return children.flatMap((child, childKey) => {
    const row: OriginPiece = { ...child, childKey }
    const id = ids[childKey]
    // a polyprotein's CDS already holds its rows and its cleavage products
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
    const first: OriginPiece = {
      ...row,
      phase: undefined,
      subfeatures: [row],
      childKey: `cds-${id}`,
    }
    proteins.set(id, first)
    return [first]
  })
}
