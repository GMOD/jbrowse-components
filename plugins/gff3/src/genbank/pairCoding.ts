import { FRAMESHIFT_GAP } from '@jbrowse/core/util/transcriptGeometry'

import type { FeatureEntry, Span } from '@gmod/genbank'

interface Located {
  entry: FeatureEntry
  spans: Span[]
}

// NCBI's /product for one of a gene's isoforms is the gene's description and a
// number: "cyclin dependent kinase inhibitor 2A, transcript variant 5"
export const VARIANT_NUMBER = ', transcript variant '

function byStart(a: Span, b: Span) {
  return a.start - b.start
}

/**
 * Whether each coding piece lies in an exon and carries on along the transcript
 * from the piece before it, skipping or rereading up to `slip` bases.
 */
function fitsExons(exons: Span[], cds: Span[], slip = 0) {
  let length = 0
  const spliced = exons.toSorted(byStart).map(({ start, end }) => {
    const offset = length - start
    length += end - start
    return { start, end, offset }
  })
  let reached: number | undefined
  return cds.toSorted(byStart).every(c => {
    const exon = spliced.find(e => e.start <= c.start && c.end <= e.end)
    if (!exon) {
      return false
    }
    const from = exon.offset + c.start
    const carriesOn = Math.abs(from - (reached ?? from)) <= slip
    reached = exon.offset + c.end
    return carriesOn
  })
}

function value({ entry }: Located, qualifier: string) {
  return entry.qualifiers.get(qualifier)?.[0]
}

/** What a CDS calls its transcript, in each way a file states it */
function transcriptNames(cds: Located) {
  const product = value(cds, 'product')
  return [
    // JBrowse's own export of a GTF
    value(cds, 'transcript_id'),
    // Ensembl
    ...(cds.entry.qualifiers.get('note') ?? []).map(
      note => /^transcript_id=(\S+)/.exec(note)?.[1],
    ),
    // WormBase, whose C01C4.3a is read from C01C4.3a.1 and C01C4.3a.2
    value(cds, 'standard_name'),
    // FlyBase, which letters both. A number is the protein's own elsewhere
    product && /, isoform [A-Z]+$/.test(product)
      ? product.replace(', isoform ', VARIANT_NUMBER)
      : undefined,
  ].filter(name => name !== undefined)
}

function ownNames(mrna: Located) {
  const standardName = value(mrna, 'standard_name')
  return [
    value(mrna, 'transcript_id'),
    standardName,
    standardName?.replace(/\.\d+$/, ''),
    value(mrna, 'product'),
  ].filter(name => name !== undefined)
}

/** A row's RefSeq accession, `''` for one from elsewhere */
function accession(row: Located) {
  const id = value(
    row,
    row.entry.key === 'CDS' ? 'protein_id' : 'transcript_id',
  )
  return /^[NX][MP]_\d+/.exec(id ?? '')?.[0] ?? ''
}

function inAccessionOrder(rows: Located[]) {
  return rows.toSorted((a, b) =>
    accession(a).localeCompare(accession(b), 'en', { numeric: true }),
  )
}

/** A gene's CDS over the same bases, and the mRNAs they could be read from */
interface CodingSet {
  members: Located[]
  candidates: Located[]
  slips: boolean
}

function codingSets(mrnas: Located[], coding: Located[]) {
  const sets = new Map<string, CodingSet>()
  for (const cds of coding) {
    const names = transcriptNames(cds)
    const named = mrnas.filter(m => ownNames(m).some(n => names.includes(n)))
    const possible = named.length > 0 ? named : mrnas
    const whole = possible.filter(m => fitsExons(m.spans, cds.spans))
    const slips = whole.length === 0
    const candidates = slips
      ? possible.filter(m => fitsExons(m.spans, cds.spans, FRAMESHIFT_GAP))
      : whole
    if (candidates.length > 0) {
      const key = [
        ...cds.spans.map(s => `${s.start}-${s.end}`),
        ...candidates.map(m => mrnas.indexOf(m)),
      ].join(',')
      const set = sets.get(key) ?? { members: [], candidates, slips }
      set.members.push(cds)
      sets.set(key, set)
    }
  }
  // a CDS with no slippage has first call on an mRNA
  return [...sets.values()].toSorted(
    (a, b) => Number(a.slips) - Number(b.slips),
  )
}

/**
 * The mRNA each CDS of a gene is read from, which GenBank does not state. A CDS
 * is left out where the mRNA could as well be another's, since an HGVS `c.`
 * position counted from the wrong start codon is worse than none. CDS over the
 * same bases go by accession, which at worst swaps their protein IDs.
 */
export function pairCoding<T extends Located>(mrnas: T[], coding: T[]) {
  const mrnaOf = new Map<Located, Located>()
  const free = new Set<Located>(mrnas)
  const waiting = new Set(codingSets(mrnas, coding))
  const unpaired = () => [...waiting].flatMap(set => set.members)
  const pair = (cds: Located[], rnas: Located[]) => {
    const ordered = inAccessionOrder(rnas)
    for (const [i, c] of inAccessionOrder(cds).entries()) {
      const mrna = ordered[i] ?? ordered[0]!
      mrnaOf.set(c, mrna)
      free.delete(mrna)
    }
  }

  // Counting settles nothing where an mRNA is read as several proteins
  const oneEach = unpaired().length <= mrnas.length
  const settledOn = (set: CodingSet) => {
    const { members, candidates, slips } = set
    const open = candidates.filter(m => free.has(m))
    if (candidates.length === 1) {
      return slips ? open : candidates
    }
    return oneEach && open.length === members.length ? open : []
  }
  let found = true
  while (found) {
    found = false
    for (const set of waiting) {
      const rnas = settledOn(set)
      if (rnas.length > 0) {
        pair(set.members, rnas)
        waiting.delete(set)
        found = true
      }
    }
  }

  // NCBI's own annotation numbers a gene's transcripts and their proteins in
  // one order. What it takes from WormBase or TAIR need not be, and is not
  // named for a variant number
  const rest = inAccessionOrder(unpaired())
  const rnas = inAccessionOrder([...free])
  const candidatesOf = new Map(
    [...waiting].flatMap(s => s.members.map(c => [c, s.candidates] as const)),
  )
  if (
    rest.length === rnas.length &&
    rest.every((cds, i) => {
      const mrna = rnas[i]!
      return (
        accession(cds) !== '' &&
        accession(mrna).startsWith(accession(cds).charAt(0)) &&
        value(mrna, 'product')?.includes(VARIANT_NUMBER) &&
        candidatesOf.get(cds)?.includes(mrna)
      )
    })
  ) {
    pair(rest, rnas)
  }
  return mrnaOf
}
