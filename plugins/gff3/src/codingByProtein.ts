import { getAttribute } from '@gmod/gff-nostream'

import type { OriginPiece } from './originSpanning.ts'
import type { LazyGffFeature } from '@gmod/gff-nostream'

function isCDS(feature: LazyGffFeature) {
  return feature.type?.toLowerCase() === 'cds'
}

/** The distinct `protein_id`s of a feature's CDS children, where each has one */
function proteinsNamed(features: LazyGffFeature[]) {
  const coding = features.filter(isCDS)
  const named = new Set(coding.map(f => getAttribute(f, 'protein_id')))
  return [...named].every(id => typeof id === 'string') ? named : new Set()
}

/**
 * A gene's children, with a CDS per protein over its own rows where the CDS
 * rows each name one `protein_id` and not all the same one: one protein per
 * protein, over the bases that protein is read from.
 *
 * A row's `ID` does not decide it, since one ID per segment is as common a way
 * to write one spliced CDS as one per protein. Nor does overlap, which a
 * ribosomal slippage has and the hexon and protease of adenovirus's L3 do not.
 */
export function codingByProtein(gene: LazyGffFeature): OriginPiece[] {
  const own: OriginPiece[] = gene.subfeatures
  // `clip` gathers a gene before it cuts it, and keys each child of its pieces
  const gathered = own[0]?.childKey !== undefined
  if (gathered || !gene.type?.toLowerCase().endsWith('gene')) {
    return own
  }
  // A transcript read as two proteins — RSV's M2-1 and M2-2, measles P/V/C,
  // any CDS a ribosome reaches by reinitiating or by shifting frame — holds
  // CDS rows that belong to neither protein whole, and NCBI's own GFF3 writes
  // them parented on the mRNA. Lift them out beside it, where the grouping
  // below gives each protein its own CDS; stitched instead, the transcript's
  // bases read as one protein that does not exist.
  const children: OriginPiece[] = own.flatMap(child =>
    proteinsNamed(child.subfeatures).size > 1
      ? [
          { ...child, subfeatures: child.subfeatures.filter(f => !isCDS(f)) },
          ...child.subfeatures.filter(isCDS),
        ]
      : [child],
  )
  // One protein beside a transcript that holds another is still one of several,
  // as West Nile's frameshifted NS1' is beside the mRNA its polyprotein is on
  const beside = children.some(
    child => !isCDS(child) && child.subfeatures.some(isCDS),
  )
  if (proteinsNamed(children).size < (beside ? 1 : 2)) {
    return children
  }
  const ids = children.map(child =>
    isCDS(child) ? getAttribute(child, 'protein_id') : undefined,
  )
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
