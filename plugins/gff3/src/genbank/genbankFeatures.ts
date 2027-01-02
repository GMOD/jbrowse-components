import { featureSpans, parseFeatureTable } from '@gmod/genbank'
import { FRAMESHIFT_GAP } from '@jbrowse/core/util/transcriptGeometry'

import type { FeatureEntry, Span } from '@gmod/genbank'
import type { LazyGffFeature } from '@gmod/gff-nostream'

const TRANSCRIPT_KEYS = new Set([
  'mRNA',
  'tRNA',
  'rRNA',
  'ncRNA',
  'tmRNA',
  'misc_RNA',
  'precursor_RNA',
  'prim_transcript',
])

// The INSDC keys for a piece cut from a longer protein
const PEPTIDE_KEYS = new Set([
  'mat_peptide',
  'sig_peptide',
  'transit_peptide',
  'propeptide',
  'proprotein',
])

const NAME_QUALIFIERS = ['label', 'gene', 'locus_tag', 'product']
// `/gene` names every piece of a polyprotein alike: poliovirus's are all PVgp1
const PEPTIDE_NAME_QUALIFIERS = ['label', 'product', 'gene', 'locus_tag']

function escapeValue(value: string) {
  return value.replaceAll(
    /[%;=,&\t\n\r]/g,
    c => `%${c.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
  )
}

/** The qualifiers as a GFF3 column 9, led by a `Name` for the track label */
function attributeString(
  qualifiers: Map<string, string[]>,
  nameQualifiers: string[],
  extra: Record<string, string> = {},
) {
  const name = nameQualifiers.map(q => qualifiers.get(q)?.[0]).find(Boolean)
  const entries = new Map<string, string[]>(name ? [['Name', [name]]] : [])
  for (const [key, value] of Object.entries(extra)) {
    entries.set(key, [value])
  }
  for (const [key, values] of qualifiers) {
    entries.set(key, values)
  }
  return [...entries]
    .map(([key, values]) => `${key}=${values.map(escapeValue).join(',')}`)
    .join(';')
}

/** A span, and whether its location marks its start `<` or its end `>` */
interface Row extends Span {
  openStart: boolean
  openEnd: boolean
}

interface Placed extends Row {
  entry: FeatureEntry
  spans: Row[]
  attributes: string
}

/** NCBI's GFF3 attributes for a row the location leaves open at an end */
function withOpenEnds(attributes: string, row: Row) {
  const { start, end, openStart, openEnd } = row
  return [
    attributes,
    ...(openStart || openEnd ? ['partial=true'] : []),
    ...(openStart ? [`start_range=.,${start + 1}`] : []),
    ...(openEnd ? [`end_range=${end},.`] : []),
  ]
    .filter(Boolean)
    .join(';')
}

function feature(
  refName: string,
  type: string,
  row: Row,
  attributes: string,
  subfeatures: LazyGffFeature[] = [],
  phase?: number,
): LazyGffFeature {
  return {
    refName,
    source: null,
    type,
    start: row.start,
    end: row.end,
    strand: row.strand,
    phase,
    attributeString: withOpenEnds(attributes, row),
    subfeatures,
  }
}

/** Each span's GFF3 phase, from `/codon_start` and the coding bases ahead */
function spanPhases(spans: Span[], codonStart: number) {
  let before = 0
  return spans.map(s => {
    const phase = (((codonStart - 1 - before) % 3) + 3) % 3
    before += s.end - s.start
    return phase
  })
}

function codingPieces(refName: string, placed: Placed) {
  const phases = spanPhases(
    placed.spans,
    Number(placed.entry.qualifiers.get('codon_start')?.[0] ?? 1),
  )
  return placed.spans.map((s, i) =>
    feature(refName, placed.entry.key, s, placed.attributes, [], phases[i]),
  )
}

// NCBI's /product for one of a gene's isoforms is the gene's description and a
// number: "cyclin dependent kinase inhibitor 2A, transcript variant 5"
const VARIANT_NUMBER = ', transcript variant '

/**
 * The attributes of each of a gene's rows of one kind, named apart where
 * `/gene` names them all alike: RSV's M2 makes the M2-1 protein and the M2-2
 * protein. A `/label` or `/product` that another row shares tells nothing
 * apart, nor does a `/label` that is the gene's symbol, which is what JBrowse's
 * own export writes.
 */
function namedApart(rows: Placed[]) {
  const value = (row: Placed, q: string) => row.entry.qualifiers.get(q)?.[0]
  return rows.map(row => {
    const own = ['label', 'product'].find(q => {
      const name = value(row, q)
      return (
        name &&
        name !== value(row, 'gene') &&
        !name.includes(VARIANT_NUMBER) &&
        rows.every(o => o === row || value(o, q) !== name)
      )
    })
    return own ? attributeString(row.entry.qualifiers, [own]) : row.attributes
  })
}

/** A CDS beside other CDS of its gene keeps its own pieces under it */
function ownCoding(refName: string, placed: Placed) {
  return feature(
    refName,
    'CDS',
    placed,
    placed.attributes,
    codingPieces(refName, placed),
  )
}

/** One span is one feature; several are one feature with a child per span */
function folded(refName: string, placed: Placed) {
  const { entry, spans, attributes } = placed
  const pieces =
    entry.key === 'CDS' || PEPTIDE_KEYS.has(entry.key)
      ? codingPieces(refName, placed)
      : spans.map(s => feature(refName, entry.key, s, attributes))
  const [only] = pieces
  return only && pieces.length === 1
    ? only
    : feature(refName, entry.key, placed, attributes, pieces)
}

function transcript(refName: string, placed: Placed) {
  return feature(
    refName,
    placed.entry.key,
    placed,
    placed.attributes,
    placed.spans.map(s => feature(refName, 'exon', s, '')),
  )
}

function shifted(placed: Placed, shift: number): Placed {
  return {
    ...placed,
    start: placed.start + shift,
    end: placed.end + shift,
    spans: placed.spans.map(s => ({
      ...s,
      start: s.start + shift,
      end: s.end + shift,
    })),
  }
}

function geneKeys(qualifiers: Map<string, string[]>) {
  return ['locus_tag', 'gene'].flatMap(name =>
    (qualifiers.get(name) ?? []).slice(0, 1).map(value => `${name}:${value}`),
  )
}

function overlaps(a: { start: number; end: number }, b: Placed) {
  return a.start < b.end && b.start < a.end
}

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

/**
 * One record's features in the shapes the GFF3 adapter builds from NCBI's
 * GFF3 of the same record: genes over transcripts over exons and CDS rows.
 */
export function genbankFeatures(
  lines: string[],
  refName: string,
  length: number,
  circular: boolean,
) {
  const top: LazyGffFeature[] = []
  const genes = new Map<string, LazyGffFeature[]>()
  const transcripts = new Map<
    LazyGffFeature,
    { feature: LazyGffFeature; placed: Placed }[]
  >()
  const geneCoding = new Map<
    LazyGffFeature,
    { placed: Placed; mrna?: LazyGffFeature }[]
  >()
  for (const entry of parseFeatureTable(lines)) {
    const spans = featureSpans(entry, refName, length, circular)
    if (spans.length > 0) {
      const start = Math.min(...spans.map(s => s.start))
      const end = Math.max(...spans.map(s => s.end))
      const openStart = entry.location.includes('<')
      const openEnd = entry.location.includes('>')
      const isSource = entry.key === 'source'
      const placed: Placed = {
        entry,
        spans: spans.map(s => ({
          ...s,
          openStart: openStart && s.start === start,
          openEnd: openEnd && s.end === end,
        })),
        openStart,
        openEnd,
        start,
        end,
        strand: spans.every(s => s.strand === -1) ? -1 : 1,
        attributes: attributeString(
          entry.qualifiers,
          PEPTIDE_KEYS.has(entry.key)
            ? PEPTIDE_NAME_QUALIFIERS
            : NAME_QUALIFIERS,
          isSource
            ? {
                gbkey: 'Src',
                ...(circular && start === 0 && end === length
                  ? { Is_circular: 'true' }
                  : {}),
              }
            : {},
        ),
      }
      const keys = geneKeys(entry.qualifiers)
      if (entry.key === 'gene') {
        const gene = feature(refName, 'gene', placed, placed.attributes)
        top.push(gene)
        for (const key of keys) {
          genes.set(key, [...(genes.get(key) ?? []), gene])
        }
      } else if (isSource) {
        top.push(feature(refName, 'region', placed, placed.attributes))
      } else {
        const shifts = circular ? [0, length, -length] : [0]
        const named =
          keys
            .map(key =>
              (genes.get(key) ?? [])
                .flatMap(gene =>
                  shifts.map(shift => ({
                    gene,
                    child: shifted(placed, shift),
                  })),
                )
                .filter(({ gene, child }) => overlaps(gene, child)),
            )
            .find(found => found.length > 0) ?? []
        // Both trans-spliced rps12 genes share an exon and a /gene
        const [smallest] = named
          .filter(
            ({ gene, child }) =>
              gene.start <= child.start && child.end <= gene.end,
          )
          .toSorted(
            (a, b) => a.gene.end - a.gene.start - (b.gene.end - b.gene.start),
          )
        const match = smallest ?? named[0]
        if (TRANSCRIPT_KEYS.has(entry.key)) {
          if (match) {
            const rna = transcript(refName, match.child)
            match.gene.subfeatures.push(rna)
            transcripts.set(match.gene, [
              ...(transcripts.get(match.gene) ?? []),
              { feature: rna, placed: match.child },
            ])
          } else {
            top.push(transcript(refName, placed))
          }
        } else if (entry.key === 'CDS' && match) {
          const { gene, child } = match
          const coding = geneCoding.get(gene) ?? []
          const fitting = (transcripts.get(gene) ?? []).filter(
            t =>
              t.feature.type === 'mRNA' &&
              fitsExons(t.placed.spans, child.spans),
          )
          const mrna =
            fitting.find(t => !coding.some(c => c.mrna === t.feature))
              ?.feature ?? fitting[0]?.feature
          geneCoding.set(gene, [...coding, { placed: child, mrna }])
        } else {
          top.push(folded(refName, placed))
        }
      }
    }
  }
  for (const [gene, coding] of geneCoding) {
    // A CDS with a ribosomal slippage, once every other has its mRNA
    for (const c of coding) {
      c.mrna ??= transcripts
        .get(gene)
        ?.find(
          t =>
            t.feature.type === 'mRNA' &&
            !coding.some(o => o.mrna === t.feature) &&
            fitsExons(t.placed.spans, c.placed.spans, FRAMESHIFT_GAP),
        )?.feature
    }
    const own: Placed[] = []
    const names =
      coding.length > 1 ? namedApart(coding.map(c => c.placed)) : undefined
    for (const [i, { placed, mrna }] of coding.entries()) {
      const cds = { ...placed, attributes: names?.[i] ?? placed.attributes }
      if (mrna) {
        mrna.subfeatures.push(...codingPieces(refName, cds))
      } else {
        own.push(cds)
      }
    }
    if (names) {
      // A transcript read as several proteins keeps the gene's name, since its
      // `/product` is often only one of theirs
      const rnas = transcripts.get(gene) ?? []
      for (const [i, name] of namedApart(rnas.map(t => t.placed)).entries()) {
        const { feature: rna, placed } = rnas[i]!
        if (coding.filter(c => c.mrna === rna).length === 1) {
          rna.attributeString = withOpenEnds(name, placed)
        }
      }
    }
    const [only] = own
    gene.subfeatures.push(
      ...(only && own.length === 1
        ? codingPieces(refName, only)
        : own.map(c => ownCoding(refName, c))),
    )
  }
  return top.map((f, i) => ({
    start: f.start,
    end: f.end,
    feature: f,
    uniqueId: `${refName}:${i}`,
  }))
}
