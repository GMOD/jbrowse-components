import { overlappingRuns } from '@jbrowse/add-track-core'

import { trixLine } from '../util.ts'
import { readLines } from './common.ts'

import type { IndexerOptions } from '../util.ts'

// GTF spells `Name`, `ID` and `symbol` as `gene_name`, `gene_id` and the like,
// so each requested name also pulls in its GTF spellings: `jbrowse text-index`
// works on a GTF out of the box while an explicit `--attributes gene_biotype`
// still works verbatim. NCBI writes `gene` for `gene_name`. A hit is labelled by
// its first value, so the names come in the order plugins/gtf labels a gene by.
const gtfAttributeAliases: Record<string, string[]> = {
  Name: ['gene_name', 'transcript_name', 'gene'],
  ID: ['gene_id', 'transcript_id'],
  symbol: ['gene_name', 'gene'],
}

function describesGene(attributeName: string) {
  return attributeName.startsWith('gene') || attributeName === 'locus_tag'
}

function expandAttributeNames(attributesToIndex: string[]) {
  return [
    ...new Set(
      attributesToIndex.flatMap(a => [a, ...(gtfAttributeAliases[a] ?? [])]),
    ),
  ]
}

/**
 * True when an entry opens a double quote it never closes, meaning the ';' it
 * was split on fell inside the value instead of ending the entry.
 */
function hasUnclosedQuote(entry: string) {
  const first = entry.indexOf('"')
  return first !== -1 && !entry.includes('"', first + 1)
}

/**
 * Parse the GTF 9th column (`gene_id "X"; transcript_id "Y";`), mirroring
 * plugins/gtf so the indexed text matches what the track displays: entries are
 * `key value` separated by a space (not `key=value`), values may be quoted, a
 * repeated key expresses multiple values, and a quoted value may contain the
 * ';' the entries are split on (`note "a; b"`), so its pieces are rejoined
 * before the value is read.
 */
export function parseGtfAttributes(attrString: string) {
  const attrs: Record<string, string[]> = {}
  const entries = attrString.split(';')
  for (let i = 0; i < entries.length; i++) {
    let entry = entries[i]!
    while (hasUnclosedQuote(entry) && i + 1 < entries.length) {
      entry += `;${entries[++i]}`
    }
    const trimmed = entry.trim()
    const sp = trimmed.indexOf(' ')
    if (sp !== -1) {
      const key = trimmed.slice(0, sp)
      const value = trimmed
        .slice(sp + 1)
        .trim()
        .replaceAll(/^"|"$/g, '')
      if (value) {
        ;(attrs[key] ??= []).push(value)
      }
    }
  }
  return attrs
}

// composite map keys join refName + id; a separator that cannot occur in
// either keeps two loci from colliding
const SEP = '\u0000'

interface Span {
  start: number
  end: number
  gene?: string
}

interface Group {
  refName: string
  values: Set<string>
  spans: Set<Span>
}

/**
 * A GTF may have no gene or transcript rows: a gene exists only as the
 * exon/CDS/UTR rows repeating its `gene_id`. Indexing per row would point every
 * hit at a single exon, so rows are grouped by `transcript_id` and by gene, and
 * each transcript is emitted once spanning all of its rows. A gene is emitted
 * once for each gene the track draws: as plugins/gtf does, its transcripts and
 * `gene` rows split into the runs that overlap, since UCSC's refGene gives every
 * copy of RNU1-1 one `gene_id`, 130 Mb apart.
 *
 * Grouping is what keeps one entry per gene rather than one per exon, so
 * `featureTypesToExclude` does not apply here — dropping rows would only
 * truncate the spans.
 *
 * The group map is held until EOF because GTF rows for one locus are not
 * guaranteed contiguous. It is keyed by gene/transcript id, so it stays far
 * smaller than the whole-file parse plugins/gtf already does to display a GTF.
 */
export async function* indexGtf({
  config,
  attributesToIndex,
  inLocation,
  outDir,
  onStart,
  onUpdate,
  checkAbort,
  fetcher,
}: IndexerOptions) {
  const { trackId } = config

  const attributeNames = expandAttributeNames(attributesToIndex)
  const groups = new Map<string, Group>()
  // each transcript's span, with the gene that its first row to name one names:
  // gffread leaves gene_id off the exon rows of some transcripts
  const transcripts = new Map<string, Span>()

  function accumulate(
    key: string,
    refName: string,
    span: Span,
    values: string[],
  ) {
    let group = groups.get(key)
    if (!group) {
      group = { refName, values: new Set(), spans: new Set() }
      groups.set(key, group)
    }
    group.spans.add(span)
    for (const value of values) {
      group.values.add(value)
    }
  }

  for await (const line of readLines({
    file: inLocation,
    outDir,
    onStart,
    onUpdate,
    checkAbort,
    fetcher,
  })) {
    if (line.trim() && !line.startsWith('#')) {
      const [seq_id, , type, start, end, , , , col9] = line.split('\t')

      if (
        seq_id !== undefined &&
        start !== undefined &&
        end !== undefined &&
        col9 !== undefined
      ) {
        const parsed = parseGtfAttributes(col9)
        const ownGeneId = parsed.gene_id?.[0]
        // as GtfAdapter names a gene, by its default aggregateField with no id
        const geneId = ownGeneId ?? parsed.gene_name?.[0]
        // GENCODE v19 repeats the gene's id as the transcript_id of its gene line
        const transcriptId =
          type === 'gene' ? undefined : parsed.transcript_id?.[0]
        const s = Number(start) - 1
        const e = Number(end)

        // `gene`, `gene_*` and `locus_tag` describe the gene, everything else
        // the transcript, so a gene entry is labeled by its gene_name rather
        // than by whichever transcript happened to come first, and a locus tag
        // NCBI repeats on every transcript row is one hit, not one per isoform
        const geneValues: string[] = []
        const otherValues: string[] = []
        for (const name of attributeNames) {
          for (const value of parsed[name] ?? []) {
            ;(describesGene(name) ? geneValues : otherValues).push(value)
          }
        }

        const values = [...geneValues, ...otherValues]
        // no id to group on: merge rows that carry identical values, which
        // still collapses the repeated rows of one feature into one entry
        const gene =
          geneId ?? (transcriptId === undefined ? values.join(SEP) : undefined)
        const key = [seq_id, transcriptId ?? `${SEP}${gene}`].join(SEP)
        const held = transcripts.get(key)
        // a gene row is a span of its own, holding its transcripts together, and
        // so is a transcript_id's row in another gene: a file may give one
        // placeholder to every gene that has no transcript
        const known =
          type === 'gene' ||
          (ownGeneId !== undefined &&
            held?.gene !== undefined &&
            held.gene !== ownGeneId)
            ? undefined
            : held
        const span: Span = known ?? { start: s, end: e }
        span.start = Math.min(span.start, s)
        span.end = Math.max(span.end, e)
        span.gene ??= gene
        if (type !== 'gene') {
          transcripts.set(key, span)
        }

        if (transcriptId !== undefined) {
          accumulate(['tx', key].join(SEP), seq_id, span, otherValues)
        }
        if (span.gene !== undefined) {
          accumulate(
            ['gene', seq_id, span.gene].join(SEP),
            seq_id,
            span,
            transcriptId === undefined ? values : geneValues,
          )
        }
      }
    }
  }

  for (const { refName, values, spans } of groups.values()) {
    if (values.size > 0) {
      for (const { start, end } of overlappingRuns([...spans])) {
        yield trixLine(`${refName}:${start + 1}..${end}`, trackId, [...values])
      }
    }
  }
}
