import { variantCall } from '@jbrowse/alignments-core/variantSortColumn'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import {
  SV_SYMBOLIC_ALLELES,
  isBreakend,
  mateIdOf,
  parseSvAlt,
} from '@jbrowse/core/util/svAlt'

import { SMALL_VARIANT_BP } from './batch.ts'

import type { BatchRecord, CarriedCall, Locus } from './batch.ts'
import type {
  VariantCall,
  VariantSortColumn,
} from '@jbrowse/alignments-core/variantSortColumn'

const CONTIG_ID = /^##contig=<.*ID=([^,>]+)/

// callers place the two halves of a breakend pair a base or two apart
const PAIR_TOLERANCE = 10
// and ones naming each other by MATEID apart by the homology at the junction.
// Farther, they are records of two callsets that use the same IDs.
const NAMED_PAIR_TOLERANCE = 1000

// a value holds its commas as VCF writes them, one entry per ALT for some keys
function parseInfo(info: string) {
  const fields: Record<string, string[]> = {}
  for (const field of info.split(';')) {
    const eq = field.indexOf('=')
    if (eq > 0) {
      fields[field.slice(0, eq)] ??= field.slice(eq + 1).split(',')
    }
  }
  return fields
}

type Endpoint = [string, number]

interface VcfRecord {
  own: Endpoint
  span: number
  sort?: VariantSortColumn
  carried?: CarriedCall
  alleleLength?: number
  mate?: Endpoint
  /** the way each end of a breakend keeps, its own and then its mate's */
  keeps?: [number, number]
  id?: string
  mateId?: string
  event?: string
  line: number
}

function distance(a: Endpoint, b: Endpoint) {
  return a[0] === b[0] ? Math.abs(a[1] - b[1]) : Infinity
}

// How far apart two records that are the halves of one breakend pair put its
// ends, or undefined where they are no pair. A MATEID decides where a record of
// the file has that ID, which a later rewrite of the IDs undoes.
function pairDrift(a: VcfRecord, b: VcfRecord, ids: Set<string>) {
  if (!a.keeps || !b.keeps || !a.mate || !b.mate) {
    return undefined
  }
  const aNames = a.mateId !== undefined && ids.has(a.mateId)
  const bNames = b.mateId !== undefined && ids.has(b.mateId)
  const drift = Math.max(distance(a.own, b.mate), distance(a.mate, b.own))
  const paired =
    (!aNames || a.mateId === b.id) &&
    (!bNames || b.mateId === a.id) &&
    (aNames && bNames
      ? drift <= NAMED_PAIR_TOLERANCE
      : drift <= PAIR_TOLERANCE &&
        a.keeps[0] === b.keeps[1] &&
        a.keeps[1] === b.keeps[0])
  return paired ? drift : undefined
}

interface Row {
  rec: VcfRecord
  /** the later record that is the other half of its breakend pair */
  half?: VcfRecord
}

function pairUp(records: VcfRecord[], ids: Set<string>) {
  const rows: Row[] = []
  const alone = new Set<Row>()
  for (const rec of records) {
    let nearest: Row | undefined
    let least = Infinity
    for (const row of rec.keeps ? alone : []) {
      const drift = pairDrift(row.rec, rec, ids)
      if (drift !== undefined && drift < least) {
        nearest = row
        least = drift
      }
    }
    if (nearest) {
      nearest.half = rec
      alone.delete(nearest)
    } else {
      const row: Row = { rec }
      rows.push(row)
      if (rec.keeps) {
        alone.add(row)
      }
    }
  }
  return rows
}

// The other end as the app reads it from the ALT. One that spells out its bases
// or that core has no reading of states it in CHR2 and END.
function otherEnd(
  feature: SimpleFeature,
  svtype: string | undefined,
): Pick<VcfRecord, 'mate' | 'keeps'> {
  const alts = feature.get('ALT') as string[]
  const info = feature.get('INFO') as Record<string, string[]>
  for (const [i, alt] of alts.entries()) {
    const parsed = parseSvAlt(feature, alt, i)
    if (parsed) {
      const { mateRefName, matePos, joinDirection, mateDirection } = parsed
      return {
        mate: [mateRefName, matePos],
        keeps:
          joinDirection === undefined || mateDirection === undefined
            ? undefined
            : [joinDirection, mateDirection],
      }
    }
  }
  const end = info.END?.[0]
  const readByCore = alts.some(
    alt => isBreakend(alt) || SV_SYMBOLIC_ALLELES.some(a => alt.startsWith(a)),
  )
  return svtype && !readByCore && end !== undefined && /^\d+$/.test(end)
    ? { mate: [info.CHR2?.[0] ?? feature.get('refName'), Number(end)] }
    : {}
}

function symbolicCall(
  pos: number,
  alt?: string,
  inserted = 1,
): VariantCall | undefined {
  return alt === '<DEL>'
    ? { column: { field: 'base', pos }, carried: { base: '*' } }
    : alt === '<INS>'
      ? { column: { field: 'insertion', pos }, carried: { inserted } }
      : undefined
}

// A large deletion needs a gap of half its length, since a few missing bases
// at its first base are in any deep pileup.
function carriedCall({ carried }: VariantCall, deleted: number): CarriedCall {
  return 'base' in carried
    ? carried.base === '*' && deleted >= SMALL_VARIANT_BP
      ? { ...carried, minDeletion: Math.ceil(deleted / 2) }
      : carried
    : {
        minInsertion: Math.max(1, Math.ceil(carried.inserted / 2)),
        anywhere: carried.inserted >= SMALL_VARIANT_BP,
      }
}

/** `text` is the decompressed VCF */
export function parseVcfJunctions(
  text: string,
  { passOnly = false }: { passOnly?: boolean } = {},
) {
  const skipped: string[] = []
  // Callers upper-case the mate contig in the ALT bracket (`G]CHR3:1]`), which
  // would render an empty panel, so names map to the file's own spelling.
  const contigs = new Map<string, string>()
  const found: VcfRecord[] = []
  const ids = new Set<string>()
  let lineNo = 0

  for (const rawLine of text.split('\n')) {
    lineNo++
    const line = rawLine.trimEnd()
    if (line.startsWith('#')) {
      const m = CONTIG_ID.exec(line)
      if (m?.[1] && !contigs.has(m[1].toLowerCase())) {
        contigs.set(m[1].toLowerCase(), m[1])
      }
      continue
    }
    if (!line) {
      continue
    }
    const f = line.split('\t')
    if (f.length < 8) {
      skipped.push(`line ${lineNo}: fewer than 8 columns`)
      continue
    }
    const [chrom, posStr, id, ref = '', alt, , filter, infoText = ''] = f
    if (id && id !== '.') {
      ids.add(id)
    }
    const pos = Number(posStr)
    if (!chrom || !Number.isFinite(pos)) {
      skipped.push(`line ${lineNo}: no usable CHROM/POS`)
      continue
    }
    if (!contigs.has(chrom.toLowerCase())) {
      contigs.set(chrom.toLowerCase(), chrom)
    }
    if (passOnly && filter && filter !== 'PASS' && filter !== '.') {
      skipped.push(`line ${lineNo}: FILTER is "${filter}", not PASS`)
      continue
    }
    const info = parseInfo(infoText)
    const svtype = info.SVTYPE?.[0]
    const alts = alt?.split(',') ?? []
    const spelled = variantCall(pos - 1, ref, alts)
    const inserted = Number((info.SVINSLEN ?? info.SVLEN)?.[0])
    const call =
      spelled ??
      symbolicCall(
        pos,
        alt,
        Number.isFinite(inserted) ? Math.abs(inserted) : undefined,
      )
    const sort = call?.column
    const feature = new SimpleFeature({
      uniqueId: `${lineNo}`,
      refName: chrom,
      start: pos - 1,
      end: pos,
      ALT: alts,
      INFO: info,
    })
    const { mate, keeps } = otherEnd(feature, svtype)
    if (!svtype && !sort && !mate) {
      skipped.push(
        `line ${lineNo}: no SVTYPE, and no ALT spelling out bases or naming another end`,
      )
      continue
    }
    const deleted = spelled ? ref.length - 1 : mate ? mate[1] - pos : 0
    // an insertion's END is its own POS, which is one locus written twice
    const mateIsOwn = mate?.[0] === chrom && mate[1] === pos
    const mateId = mateIdOf(feature)
    const event = info.EVENT?.join(',')
    found.push({
      own: [chrom, pos],
      span: svtype ? 1 : ref.length,
      line: lineNo,
      ...(call
        ? { sort: call.column, carried: carriedCall(call, deleted) }
        : {}),
      // a symbolic allele spells out no bases, and keeps a junction's flank
      ...(spelled
        ? {
            alleleLength: Math.max(
              ref.length,
              ...alts.filter(a => /^[ACGTN]+$/i.test(a)).map(a => a.length),
            ),
          }
        : {}),
      ...(mate && !mateIsOwn ? { mate } : {}),
      ...(keeps ? { keeps } : {}),
      ...(id && id !== '.' ? { id } : {}),
      ...(mateId === undefined ? {} : { mateId }),
      ...(event ? { event } : {}),
    })
  }

  // after the loop, since `contigs` fills as records are read, and before
  // pairUp, which compares contig names
  const canonical = ([refName, pos]: Endpoint): Endpoint => [
    contigs.get(refName.toLowerCase()) ?? refName,
    pos,
  ]
  const locus = ([refName, pos]: Endpoint): Locus => ({
    refName,
    start: pos - 1,
    end: pos,
  })
  const rows = pairUp(
    found.map(r => ({
      ...r,
      own: canonical(r.own),
      ...(r.mate ? { mate: canonical(r.mate) } : {}),
    })),
    ids,
  )
  const records = rows.map(
    ({
      rec: { own, span, sort, carried, alleleLength, mate, id, event, line },
    }): BatchRecord => ({
      loci: mate
        ? [locus(own), locus(mate)]
        : [{ ...locus(own), end: own[1] - 1 + span }],
      line,
      ...(sort ? { sort } : {}),
      ...(alleleLength === undefined ? {} : { alleleLength }),
      ...(carried ? { carried } : {}),
      ...(id ? { name: id } : {}),
      ...(event ? { event } : {}),
    }),
  )
  const label = ({ line, id }: VcfRecord) =>
    `line ${line}${id ? ` (${id})` : ''}`
  const merged = rows.flatMap(({ rec, half }) =>
    half ? [`${label(half)} with ${label(rec)}`] : [],
  )
  return { records, skipped, merged, refNames: [...contigs.values()] }
}
