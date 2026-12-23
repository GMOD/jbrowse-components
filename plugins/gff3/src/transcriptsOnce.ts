import { getAttribute } from '@gmod/gff-nostream'
import { isGeneRowType } from '@jbrowse/core/util'

import type { LazyGffFeature } from '@gmod/gff-nostream'

export function isCDS(feature: LazyGffFeature) {
  return feature.type?.toLowerCase() === 'cds'
}

function idsOf(feature: LazyGffFeature, attribute: string) {
  return [getAttribute(feature, attribute) ?? []].flat()
}

const NAMES_SEVERAL_PARENTS = /(^|;)\s*parent=[^;]*,/i

type CodingByGene = Map<LazyGffFeature, LazyGffFeature[]>

// The CDS rows of a transcript that code each of its genes, by `Derives_from`
// where that names one of the transcript's parents
function codingByGene(
  transcript: LazyGffFeature,
  genes: LazyGffFeature[],
): CodingByGene {
  const parents = idsOf(transcript, 'parent')
  const coding = transcript.subfeatures.filter(isCDS).map(cds => ({
    cds,
    from: idsOf(cds, 'derives_from').filter(id => parents.includes(id)),
  }))
  return new Map(
    genes.map(gene => {
      const [id = ''] = idsOf(gene, 'id')
      const own = coding.filter(({ cds, from }) =>
        from.length > 0
          ? from.includes(id)
          : cds.strand === gene.strand &&
            cds.start >= gene.start &&
            cds.end <= gene.end,
      )
      return [gene, own.map(({ cds }) => cds)]
    }),
  )
}

// A CDS over the lines a file writes it in
export function overLines(lines: LazyGffFeature[]): LazyGffFeature {
  return {
    ...lines[0]!,
    start: Math.min(...lines.map(l => l.start)),
    end: Math.max(...lines.map(l => l.end)),
    phase: undefined,
    subfeatures: lines,
  }
}

// The gene over the proteins its shared transcripts code for it, each once
// however many of them code it, in place of the transcripts
function overProteins(
  gene: LazyGffFeature,
  shared: Map<LazyGffFeature, CodingByGene>,
): LazyGffFeature {
  const kept = gene.subfeatures.filter(sub => !shared.has(sub))
  const held = new Set(kept.flatMap(sub => sub.subfeatures))
  const proteins = new Map<string, Set<LazyGffFeature>>()
  for (const transcript of gene.subfeatures) {
    const coding = shared.get(transcript)?.get(gene) ?? []
    const ids = coding.map(cds => getAttribute(cds, 'protein_id'))
    for (const id of new Set(ids)) {
      const lines = coding.filter((_, i) => ids[i] === id)
      if (!lines.every(cds => held.has(cds))) {
        const bases = lines.map(l => `${l.start}-${l.end}`).join(',')
        const known = proteins.get(bases) ?? new Set()
        for (const cds of lines) {
          known.add(cds)
        }
        proteins.set(bases, known)
      }
    }
  }
  const all = [...proteins.values()].map(lines => [...lines])
  return {
    ...gene,
    subfeatures: [
      ...kept,
      ...(all.flat().length > 1 ? all.map(overLines) : all.flat()),
    ],
  }
}

/**
 * Sibling rows, under `over` if any, with each transcript of the genes among
 * them in one place: under its gene, though the file names `over` its parent
 * too, or after the rows where the file names several genes, as the GFF3 spec
 * writes an operon's mRNA. The parser hangs such a one whole under each gene.
 * The names decide, as a tabix read can hold one of those genes and no other.
 */
export function transcriptsOnce(
  rows: LazyGffFeature[],
  over?: LazyGffFeature,
): LazyGffFeature[] {
  const underGenes = new Set<LazyGffFeature>()
  const genesOf = new Map<LazyGffFeature, LazyGffFeature[]>()
  for (const gene of rows.filter(row => isGeneRowType(row.type))) {
    for (const sub of gene.subfeatures) {
      underGenes.add(sub)
      if (
        sub.subfeatures.length > 0 &&
        !isCDS(sub) &&
        NAMES_SEVERAL_PARENTS.test(sub.attributeString)
      ) {
        genesOf.set(sub, [...(genesOf.get(sub) ?? []), gene])
      }
    }
  }
  const notGenes = new Set(
    genesOf.size > 0
      ? [
          ...(over ? [over] : []),
          ...rows.filter(row => !isGeneRowType(row.type)),
        ].flatMap(row => idsOf(row, 'id'))
      : [],
  )
  const shared = new Map(
    [...genesOf]
      .filter(
        ([sub]) =>
          idsOf(sub, 'parent').filter(id => !notGenes.has(id)).length > 1,
      )
      .map(([sub, genes]) => [sub, codingByGene(sub, genes)]),
  )
  // out of a grouping row too, at any depth, where its genes are not in one
  const withoutShared = (row: LazyGffFeature): LazyGffFeature =>
    isGeneRowType(row.type) || row.subfeatures.length === 0
      ? row
      : {
          ...row,
          subfeatures: row.subfeatures
            .filter(sub => !shared.has(sub))
            .map(withoutShared),
        }
  const once = rows.filter(row => !underGenes.has(row))
  if (shared.size === 0) {
    return once
  }
  return [
    ...once.map(row =>
      isGeneRowType(row.type) && row.subfeatures.some(sub => shared.has(sub))
        ? overProteins(row, shared)
        : withoutShared(row),
    ),
    ...[...shared].map(([transcript, coding]) => {
      const coded = new Set([...coding.values()].flat())
      return {
        ...transcript,
        subfeatures: transcript.subfeatures.filter(sub => !coded.has(sub)),
      }
    }),
  ]
}

// A gene, or a row that is none and holds some: the rule `drawnFeatures` in
// plugin-features draws a nested row on its own by
export function drawsAlone(row: LazyGffFeature): boolean {
  return isGeneRowType(row.type) || row.subfeatures.some(drawsAlone)
}

/**
 * Rows with a `childKey` for each that `drawsAlone`, from what the file says of
 * it: a tabix read of a `region` holds only the children in the window, so a
 * place among them names another row in the next one.
 */
export function keyedRows(rows: LazyGffFeature[]) {
  const uses = new Map<string, number>()
  return rows.map(row => {
    if (!drawsAlone(row)) {
      return row
    }
    // rows the file writes alike are in the same windows, in the same order
    const key = rowKey(row)
    const use = uses.get(key) ?? 0
    uses.set(key, use + 1)
    return { ...row, childKey: use > 0 ? `${key}-${use}` : key }
  })
}

export function rowKey(row: LazyGffFeature) {
  const name = getAttribute(row, 'id') ?? row.attributeString
  return `${name}-${row.start}-${row.end}`
}
