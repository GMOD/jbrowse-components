import { isGeneLikeType } from '@jbrowse/core/util'
import { doesIntersect2, overlappingRuns } from '@jbrowse/core/util/range'

import type {
  SimpleFeatureSerialized,
  SimpleFeatureSerializedNoId,
} from '@jbrowse/core/util'

export type Strand = '+' | '-' | '.' | '?'
export interface FeatureLoc {
  start: number
  end: number
  strand: Strand
  seq_name: string
  featureType?: string | null
  source?: string | null
  score?: number | null
  frame?: string | null
  child_features?: FeatureLoc[]
  attributes: Record<string, string[]>
}

const strandMap = { '+': 1, '-': -1, '.': 0, '?': undefined } as const

// structural output fields an attribute must not overwrite; a clashing
// attribute key gets a `2` suffix instead (compared lowercase, so camelCase
// output fields like refName never collide). `subfeatures` is the one that
// matters beyond tidiness: on a feature with no children nothing overwrites it
// back, so an attribute of that name would leave a string where every consumer
// expects the child array
const reservedFields = new Set([
  'type',
  'source',
  'start',
  'end',
  'strand',
  'score',
  'phase',
  'subfeatures',
])

export function featureData(
  data: FeatureLoc,
  id?: string,
): Record<string, unknown> {
  const subfeatures = data.child_features?.length
    ? data.child_features.map(childLoc => featureData(childLoc))
    : undefined

  // build the output explicitly rather than spreading `data` and clearing its
  // raw parser fields, which would leave them as `undefined`-valued keys
  const out: Record<string, unknown> = {
    refName: data.seq_name,
    type: data.featureType,
    source: data.source,
    start: data.start - 1,
    end: data.end,
    strand: strandMap[data.strand],
    score: data.score ?? undefined,
    phase: data.frame ? Number(data.frame) : undefined,
  }

  // lowercase keys, suffix clashes with reserved fields, unwrap single-element
  // arrays (quotes were already stripped at parse time). Assigned onto the
  // output rather than built into an intermediate object and spread: the
  // spread's `Object.entries`/`.map`/`Object.fromEntries` allocated four
  // throwaway arrays plus a second object per feature, on a path that runs once
  // per line of the file
  for (const a in data.attributes) {
    const vals = data.attributes[a]!
    const lower = a.toLowerCase()
    out[reservedFields.has(lower) ? `${lower}2` : lower] =
      vals.length === 1 ? vals[0] : vals
  }

  if (subfeatures !== undefined) {
    out.subfeatures = subfeatures
  }
  // after the attributes, so an attribute that happens to be called `name`
  // loses to the transcript_id the renderer labels with — as it did when this
  // was a spread in this order
  const transcriptId = out.transcript_id
  if (transcriptId) {
    out.name = transcriptId
  }
  if (id !== undefined) {
    out.uniqueId = id
  }
  return out
}

function toStrand(s: string | undefined): Strand {
  return s === '+' || s === '-' || s === '?' ? s : '.'
}

function nullIfDot(s: string | undefined) {
  return s === undefined || s === '.' ? null : s
}

/**
 * True when `[from, to)` opens a double quote it never closes, meaning the ';'
 * that ended it fell inside the value instead of ending the entry. A GTF value
 * is either bare or wholly quoted, so a second quote settles it — no need to
 * scan the rest of the entry.
 */
function hasUnclosedQuote(s: string, from: number, to: number) {
  const first = s.indexOf('"', from)
  if (first === -1 || first >= to) {
    return false
  }
  const second = s.indexOf('"', first + 1)
  return second === -1 || second >= to
}

// ASCII whitespace, which is what `String.prototype.trim` strips that can occur
// in a GTF attribute column: space plus \t \n \v \f \r. GTF is an ASCII format,
// so the Unicode space separators trim also handles cannot appear as padding
// here — and if one did it would stay in the key or value rather than corrupt
// the parse
function isSpace(c: number) {
  return c === 32 || (c >= 9 && c <= 13)
}

/**
 * Parse the GTF 9th column (`gene_id "X"; transcript_id "Y";`). Each `key
 * "value"` entry contributes one value; GTF expresses multiple values per key
 * via repeated keys (`tag "A"; tag "B"`), not comma separation, so the value is
 * taken whole (a comma inside it, e.g. `note "a, b"`, stays intact). Surrounding
 * double-quotes are stripped here.
 *
 * A quoted value may also contain the ';' the entries are split on
 * (`note "a; b"`), so an entry is extended past that ';' before the value is
 * read. Without that the value is silently truncated at the semicolon, and the
 * remainder — having no `key value` shape — is dropped rather than erroring.
 *
 * Scanned over the string by index rather than `split(';')`-then-trim-then-
 * `replaceAll(/^"|"$/g)`. This is the GTF load path's single hottest function —
 * on a GENCODE-shaped 26,870-line file it was more of the profile than every
 * other function combined, plus the GC for the two intermediate strings and the
 * regex match it produced per attribute. Only the key and the value are
 * allocated now, which are the two strings that get kept.
 */
function parseGtfAttributes(s: string, from: number, to: number) {
  const attrs: Record<string, string[]> = {}
  if (from >= to || (to - from === 1 && s.charCodeAt(from) === 46) /* . */) {
    return attrs
  }
  let i = from
  while (i < to) {
    let end = s.indexOf(';', i)
    if (end === -1 || end >= to) {
      end = to
    }
    // an unclosed quote means this ';' was inside the value: take the next one
    // instead. A trailing entry with no closing quote has nothing to extend
    // into and is read as-is
    while (end < to && hasUnclosedQuote(s, i, end)) {
      const next = s.indexOf(';', end + 1)
      end = next === -1 || next >= to ? to : next
    }

    // trim the entry by index
    let es = i
    let ee = end
    while (es < ee && isSpace(s.charCodeAt(es))) {
      es++
    }
    while (ee > es && isSpace(s.charCodeAt(ee - 1))) {
      ee--
    }

    // `key value`, split at the first space — a tab does not separate them, as
    // it did not when this read `trimmed.indexOf(' ')`
    const sp = s.indexOf(' ', es)
    if (sp !== -1 && sp < ee) {
      let vs = sp + 1
      while (vs < ee && isSpace(s.charCodeAt(vs))) {
        vs++
      }
      let ve = ee
      // strip one leading and one trailing quote, independently: `"x"` and a
      // half-quoted `"x` both yield `x`, and a bare `""` yields the empty
      // string that is then dropped
      if (vs < ve && s.charCodeAt(vs) === 34) {
        vs++
      }
      if (ve > vs && s.charCodeAt(ve - 1) === 34) {
        ve--
      }
      if (ve > vs) {
        const key = s.slice(es, sp)
        ;(attrs[key] ??= []).push(s.slice(vs, ve))
      }
    }
    i = end + 1
  }
  return attrs
}

/**
 * A line with fewer than nine columns, which is malformed. Split rather than
 * scanned, so its absent fields and NaN coordinates come out exactly as they
 * did when every line was split — the caller drops it on those NaNs.
 */
function parseShortGtfLine(line: string): FeatureLoc {
  const c = line.split('\t')
  const score = c[5]
  // a line this short has no ninth column at all, but read it if one is
  // somehow there rather than differing from the old behaviour twice over
  const attrs = c[8] ?? ''
  return {
    seq_name: c[0] ?? '',
    source: nullIfDot(c[1]),
    featureType: nullIfDot(c[2]),
    start: Number(c[3]),
    end: Number(c[4]),
    score: score === undefined || score === '.' ? null : Number(score),
    strand: toStrand(c[6]),
    frame: nullIfDot(c[7]),
    attributes: parseGtfAttributes(attrs, 0, attrs.length),
  }
}

function parseGtfLine(line: string): FeatureLoc {
  // Scan for the eight tabs bounding the nine columns rather than splitting on
  // them. Splitting materialized column 9 — by far the longest part of an
  // annotation-grade line — as its own string, only for the attribute parser to
  // read it and throw it away; the parser now reads it in place, so the biggest
  // allocation per line is gone along with the array and the three numeric
  // columns' strings.
  //
  // Taking column 9 as everything after the eighth tab also stops a tab inside
  // it from truncating the attributes. `split('\t')` put the remainder in a
  // tenth element that nothing read, so every attribute past such a tab was
  // silently dropped.
  const at = [0, 0, 0, 0, 0, 0, 0, 0]
  let p = -1
  for (let i = 0; i < 8; i++) {
    p = line.indexOf('\t', p + 1)
    if (p === -1) {
      return parseShortGtfLine(line)
    }
    at[i] = p
  }
  const score = line.slice(at[4]! + 1, at[5])
  return {
    seq_name: line.slice(0, at[0]),
    source: nullIfDot(line.slice(at[0]! + 1, at[1])),
    featureType: nullIfDot(line.slice(at[1]! + 1, at[2])),
    start: Number(line.slice(at[2]! + 1, at[3])),
    end: Number(line.slice(at[3]! + 1, at[4])),
    score: score === '.' ? null : Number(score),
    strand: toStrand(line.slice(at[5]! + 1, at[6])),
    frame: nullIfDot(line.slice(at[6]! + 1, at[7])),
    attributes: parseGtfAttributes(line, at[7]! + 1, line.length),
  }
}

function synthesizeTranscript(child: FeatureLoc): FeatureLoc {
  return {
    seq_name: child.seq_name,
    source: child.source,
    featureType: 'transcript',
    start: child.start,
    end: child.end,
    score: null,
    strand: child.strand,
    frame: null,
    // seeded from the first child, then narrowed by narrowToCommonAttributes as
    // the rest arrive
    attributes: { ...child.attributes },
    child_features: [],
  }
}

/**
 * Keep only the attributes a synthesized transcript's children agree on,
 * dropping any key that is missing from `child` or carries a different value
 * there. Transcript- and gene-level tags (`transcript_id`, `gene_id`,
 * `gene_name`, biotypes, StringTie's `ref_gene_name`, …) repeat identically on
 * every line of a transcript and survive; per-line tags (`exon_number`,
 * `exon_id`, a CDS-only `protein_id`) differ or are absent and are dropped.
 *
 * Deriving the set this way rather than from a fixed whitelist is what lets any
 * `aggregateField` work: a hardcoded list silently failed to aggregate whenever
 * the configured field wasn't one of the three names it happened to enumerate.
 */
function narrowToCommonAttributes(
  attributes: Record<string, string[]>,
  child: FeatureLoc,
) {
  for (const key of Object.keys(attributes)) {
    const mine = attributes[key]!
    const theirs = child.attributes[key]
    if (
      theirs === undefined ||
      theirs.length !== mine.length ||
      theirs.some((v, i) => v !== mine[i])
    ) {
      delete attributes[key]
    }
  }
}

/**
 * What a line's transcript is grouped under: its `transcript_id` in its own
 * gene, since a file may give one placeholder id to every gene that has no
 * transcript. A line naming no gene is in the gene of the last line with its
 * `transcript_id`.
 */
function transcriptKeys() {
  const latest = new Map<string, { key: string; gene?: string }>()
  return (transcriptId: string, geneId: string | undefined) => {
    const held = latest.get(transcriptId)
    if (held && (geneId === undefined || (held.gene ??= geneId) === geneId)) {
      return held.key
    }
    const key = `${transcriptId}\u0000${geneId ?? ''}`
    latest.set(transcriptId, { key, gene: geneId })
    return key
  }
}

/** A raw GTF feature line; callers may extend it with their own identity. */
export interface GtfLineRecord {
  line: string
}

/**
 * A top-level parsed feature paired with the record it came from. The parser
 * stamps no identity onto the feature; callers that need a stable per-feature
 * id (e.g. a tabix byte offset) read it off their own `record`. Mirrors
 * @gmod/gff-nostream's `ParsedRecord`.
 */
export interface ParsedGtfRecord<R extends GtfLineRecord = GtfLineRecord> {
  feature: FeatureLoc
  record: R
}

/**
 * Parse an array of records wrapping raw GTF lines into top-level features.
 * A gene's lines sharing a `transcript_id` are grouped under a transcript
 * feature (synthesized if the file has no explicit transcript line, per the
 * Cufflinks/StringTie convention); the transcript is spanned to cover its
 * children. FlyBase types that line `mRNA`, `ncRNA`, `pseudogene` and so on.
 * Lines without a `transcript_id` pass through as standalone features, as does
 * a `gene` line, which GENCODE v19 gives its gene_id as a `transcript_id`. Each top-level feature is returned paired with the
 * record that defined it (the explicit line, or a synthesized transcript's
 * first child), so callers can attach a stable id.
 */
export function parseGtf<R extends GtfLineRecord>(
  records: readonly R[],
): ParsedGtfRecord<R>[] {
  const topLevel: ParsedGtfRecord<R>[] = []
  const keyOf = transcriptKeys()
  const byTranscript = new Map<string, ParsedGtfRecord<R>>()
  // transcripts with no explicit line of their own, whose attributes are still
  // being narrowed down to what their children agree on
  const synthesized = new Set<string>()
  for (const record of records) {
    // defensive: both of today's line sources already drop a CRLF terminator
    // (@gmod/tabix trims it in its line reader "matching htslib's", and the
    // plaintext path's parseLineByLine trims each line), so this normally does
    // nothing. It stays because an untrimmed \r is silent — on a line with no
    // trailing ';' it lands inside the last attribute value, corrupting the
    // transcript_id that drives both grouping and the feature name
    const line = record.line.endsWith('\r')
      ? record.line.slice(0, -1)
      : record.line
    if (line.length === 0 || line.startsWith('#')) {
      continue
    }
    const feature = parseGtfLine(line)
    // a line whose coordinate columns aren't numbers is not a feature, and
    // letting its NaN through is not a local failure: Math.min/Math.max against
    // NaN poisons the transcript spanning it, and a NaN-bounded transcript then
    // fails every intersection test, so one truncated line silently removes a
    // whole gene rather than itself
    if (Number.isNaN(feature.start) || Number.isNaN(feature.end)) {
      continue
    }
    const { transcript_id: ids, gene_id: geneIds } = feature.attributes
    const transcriptId = ids && keyOf(ids[0]!, geneIds?.[0])
    if (transcriptId === undefined || feature.featureType === 'gene') {
      topLevel.push({ feature, record })
    } else if (
      feature.featureType === 'transcript' ||
      (isGeneLikeType(feature.featureType ?? undefined) &&
        (!byTranscript.has(transcriptId) || synthesized.has(transcriptId)))
    ) {
      const existing = byTranscript.get(transcriptId)
      if (existing) {
        // explicit transcript line seen after its children: keep the
        // collected children, but use the explicit line as the container
        feature.child_features = existing.feature.child_features
        feature.start = Math.min(feature.start, existing.feature.start)
        feature.end = Math.max(feature.end, existing.feature.end)
        existing.feature = feature
        existing.record = record
        synthesized.delete(transcriptId)
      } else {
        feature.child_features = []
        const parsed = { feature, record }
        topLevel.push(parsed)
        byTranscript.set(transcriptId, parsed)
      }
    } else {
      let transcript = byTranscript.get(transcriptId)
      if (transcript) {
        // an explicit transcript line's own attributes are authoritative, so
        // only a synthesized one gets narrowed against this child
        if (synthesized.has(transcriptId)) {
          narrowToCommonAttributes(transcript.feature.attributes, feature)
        }
      } else {
        transcript = { feature: synthesizeTranscript(feature), record }
        topLevel.push(transcript)
        byTranscript.set(transcriptId, transcript)
        synthesized.add(transcriptId)
      }
      transcript.feature.child_features!.push(feature)
      transcript.feature.start = Math.min(
        transcript.feature.start,
        feature.start,
      )
      transcript.feature.end = Math.max(transcript.feature.end, feature.end)
    }
  }
  return topLevel
}

/**
 * Parse GTF records and serialize each top-level feature. Shared by the
 * plain-text and tabix adapters, which differ only in how they source records
 * and derive the uniqueId (parse index vs. tabix byte offset).
 */
export function parseGtfToFeatures<R extends GtfLineRecord>(
  records: readonly R[],
  makeUniqueId: (record: R, index: number) => string,
): SimpleFeatureSerialized[] {
  return parseGtf(records).map(
    ({ feature, record }, i) =>
      featureData(feature, makeUniqueId(record, i)) as SimpleFeatureSerialized,
  )
}

/** The value if it is a non-empty string, otherwise undefined. */
function nonEmptyString(value: unknown) {
  return typeof value === 'string' && value.length > 0 ? value : undefined
}

const CODING_ROW = /^(cds|start_codon|stop_codon|selenocysteine)$/i

// The protein a row codes part of, where the file says
function proteinOf(row: SimpleFeatureSerializedNoId) {
  return CODING_ROW.test(row.type ?? '')
    ? nonEmptyString(row.protein_id)
    : undefined
}

function isCDSRow(row: SimpleFeatureSerializedNoId) {
  return row.type?.toLowerCase() === 'cds'
}

// The distinct proteins a transcript's CDS rows name, where each names one
function proteinsNamed(transcript: SimpleFeatureSerialized) {
  const named = new Set(transcript.subfeatures?.filter(isCDSRow).map(proteinOf))
  return named.has(undefined) ? new Set<string | undefined>() : named
}

/**
 * A gene's transcripts, where one read as several proteins, as RSV's M2 is, is
 * an mRNA with a CDS per protein beside it: the shape `codingByProtein` in
 * plugin-gff3 gives the same gene. Each protein once, however many transcripts
 * code it. NCBI gives a protein with no mRNA, as measles V is, a transcript of
 * its coding rows alone, which is that protein beside them.
 */
function codingByProtein(transcripts: SimpleFeatureSerialized[]) {
  if (!transcripts.some(transcript => proteinsNamed(transcript).size > 1)) {
    return transcripts
  }
  const seen = new Set<string | undefined>()
  return transcripts.flatMap((transcript): SimpleFeatureSerialized[] => {
    const rows = transcript.subfeatures ?? []
    const proteins = proteinsNamed(transcript)
    const rest = rows.filter(row => !proteins.has(proteinOf(row)))
    // a transcript line wider than its coding rows states UTRs of its own
    const onlyCoding =
      rest.length === 0 &&
      transcript.start === Math.min(...rows.map(row => row.start)) &&
      transcript.end === Math.max(...rows.map(row => row.end))
    if (proteins.size < (onlyCoding ? 1 : 2)) {
      return [transcript]
    }
    const fresh = [...proteins].filter(protein => !seen.has(protein))
    for (const protein of fresh) {
      seen.add(protein)
    }
    return [
      ...(onlyCoding
        ? []
        : [{ ...transcript, type: 'mRNA', subfeatures: rest }]),
      ...fresh.map(protein => {
        const own = rows.filter(row => proteinOf(row) === protein)
        return {
          ...own.find(isCDSRow)!,
          start: Math.min(...own.map(row => row.start)),
          end: Math.max(...own.map(row => row.end)),
          phase: undefined,
          name: protein,
          subfeatures: own,
          uniqueId: `${transcript.uniqueId}-${protein}`,
        }
      }),
    ]
  })
}

/**
 * Build the genes a GTF leaves implicit, by grouping transcripts and spanning
 * them. The parser hangs exons off the transcript, so an explicit `gene` line
 * arrives childless; it joins its group, where it holds its transcripts together
 * and gives the gene its attributes. A gene line that names no gene (AUGUSTUS
 * writes a bare `g1` in column 9, which parses to no attributes) is dropped.
 *
 * Grouping is keyed by `gene_id`, falling back to the aggregate value, which
 * also supplies the gene's display `name`. The two are separate because neither
 * alone works:
 *
 * - `gene_name` (the default aggregate field, and the only one suitable as a
 *   label) is not unique within a reference sequence. A GENCODE chromosome holds
 *   hundreds of separate genes named `U6`, `Y_RNA` or `5S_rRNA`.
 * - Plenty of GTFs carry `gene_id` and no `gene_name` at all. NCBI's puts the
 *   symbol in `gene`, its `gene_id` being a locus tag in many genomes. UCSC's
 *   `genePredToGtf` and AUGUSTUS write neither, and those genes are named by
 *   their `gene_id`.
 *
 * `gene_id` is not always unique either: UCSC's refGene gives every copy of
 * RNU1-1 the one id, 130 Mb apart on chr1. So a group splits into the runs that
 * overlap (`overlappingRuns`), each its own gene.
 *
 * A feature with neither key passes through unchanged.
 */
export function aggregateGtfFeatures({
  feats,
  aggregateField,
  refName,
  regionStart,
  regionEnd,
}: {
  feats: SimpleFeatureSerialized[]
  aggregateField: string
  refName: string
  regionStart: number
  regionEnd: number
}): SimpleFeatureSerialized[] {
  const out: SimpleFeatureSerialized[] = []
  const groups = new Map<string, SimpleFeatureSerialized[]>()
  for (const feat of feats) {
    const key =
      nonEmptyString(feat.gene_id) ?? nonEmptyString(feat[aggregateField])
    if (key !== undefined) {
      const group = groups.get(key)
      if (group) {
        group.push(feat)
      } else {
        groups.set(key, [feat])
      }
    } else if (
      feat.type !== 'gene' &&
      // a childless transcript with nothing to group on is a stray container
      // line rather than a feature: AUGUSTUS's bare `transcript` line, whose
      // real model arrives as the exon/CDS lines below it
      (feat.type !== 'transcript' || feat.subfeatures?.length) &&
      // a redispatch's expanded fetch reads features outside the query
      doesIntersect2(feat.start, feat.end, regionStart, regionEnd)
    ) {
      out.push(feat)
    }
  }

  for (const [key, group] of groups) {
    for (const { start, end, items } of overlappingRuns(group)) {
      if (doesIntersect2(start, end, regionStart, regionEnd)) {
        const geneLine = items.find(f => f.type === 'gene')
        const subfeatures = codingByProtein(
          items.filter(f => f.type !== 'gene'),
        )
        const name = [aggregateField, 'gene']
          .flatMap(field => items.map(f => nonEmptyString(f[field])))
          .find(n => n !== undefined)
        out.push({
          ...geneLine,
          type: 'gene',
          ...(subfeatures.length > 0 ? { subfeatures } : {}),
          strand: (geneLine ?? items[0]!).strand,
          name: name ?? nonEmptyString(geneLine?.name) ?? key,
          start,
          end,
          refName,
          // off the key rather than a transcript, since the first transcript
          // shifts with whatever the fetch window pulled in, and off the start,
          // since a window may hold any of the copies sharing the key
          uniqueId: `${refName}-gene-${key}-${start}`,
        })
      }
    }
  }
  return out
}
