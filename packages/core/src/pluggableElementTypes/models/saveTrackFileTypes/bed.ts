import { clamp } from '../../../util/numericUtils.ts'
import {
  codingBounds,
  codingRows,
  getSubfeatures,
  isCDS,
  isSplicedPart,
  spanOf,
} from '../../../util/transcriptGeometry.ts'
import { impliedExonSpans } from './impliedExonSpans.ts'
import { formatStrand } from './util.ts'

import type { Feature } from '@jbrowse/core/util'

// One row of BED, kept as data until the whole set is known: BED is
// column-count-uniform, so whether any feature needs the block columns decides
// the width of every row.
interface BedRow {
  refName: string
  start: number
  end: number
  name: string
  score: number
  strand: number
  thickStart: number
  thickEnd: number
  blocks: { start: number; end: number }[]
}

// name is the only free-text column, and a space or tab in it shifts every
// column after it
function formatName(name: unknown) {
  const str = name === undefined || name === null ? '' : `${name}`.trim()
  return str ? str.replaceAll(/\s+/g, '_') : '.'
}

function cdsChildren(feature: Feature) {
  return getSubfeatures(feature).filter(isCDS)
}

// A gene arrives as gene -> mRNA -> exon/CDS, and BED has one line per
// transcript rather than a nesting: descend to the level that owns segments
// (or bare CDS), and emit that. A gene holding several proteins, each a CDS
// over its own rows or on a transcript beside them, has a line for each. A
// feature with no such children is its own single block, which is what a flat
// BED/bigBed feature already was.
function collectRows(feature: Feature): BedRow[] {
  const subfeatures = getSubfeatures(feature)
  const cdsRows = cdsChildren(feature)
  const coding = subfeatures.filter(
    f => cdsRows.includes(f) || cdsChildren(f).length > 0,
  )
  if (coding.length > 1 && cdsRows.some(f => cdsChildren(f).length > 0)) {
    return subfeatures
      .filter(f => cdsRows.includes(f) || f.get('subfeatures')?.length)
      .flatMap(f => collectRows(f))
  }

  const exons = subfeatures.filter(f => isSplicedPart(f) && !isCDS(f))
  const implied = impliedExonSpans(feature)
  const parts =
    exons.length === 0 && implied.length > 0
      ? implied
      : (exons.length > 0 ? exons : codingRows(feature)).map(spanOf)
  if (parts.length === 0 && !isCDS(feature) && subfeatures.length > 0) {
    return subfeatures.flatMap(f => collectRows(f))
  }

  const spans = (parts.length > 0 ? parts : [spanOf(feature)]).sort(
    (a, b) => a[0] - b[0],
  )

  // BED blocks may not overlap, as the two frames of a -1 frameshift do
  const blocks: BedRow['blocks'] = []
  for (const [spanStart, spanEnd] of spans) {
    const from = Math.max(spanStart, blocks.at(-1)?.end ?? spanStart)
    if (blocks.length === 0 || from < spanEnd) {
      blocks.push({ start: from, end: spanEnd })
    }
  }

  // the row spans its blocks, not the parent's own bounds: blockStarts are
  // relative to chromStart and the last block has to end at chromEnd
  const start = blocks[0]!.start
  const end = blocks.at(-1)!.end

  // the coding part is the thick one; a non-coding row marks that with an empty
  // thick range at chromStart, per the spec
  const [codeStart, codeEnd] = codingBounds(feature) ?? [start, start]

  return [
    {
      refName: feature.get('refName'),
      start,
      end,
      name: formatName(
        feature.get('name') ?? feature.get('id') ?? feature.get('protein_id'),
      ),
      // BED score is numeric (0-1000); the bedGraph writer makes the same
      // choice for a feature with no score
      score: feature.get('score') ?? 0,
      strand: feature.get('strand') ?? 0,
      thickStart: clamp(codeStart, start, end),
      thickEnd: clamp(codeEnd, start, end),
      blocks,
    },
  ]
}

function formatRow(row: BedRow, bed12: boolean) {
  const { refName, start, end, name, score, strand, blocks } = row
  const cols: (string | number)[] = [
    refName,
    start,
    end,
    name,
    score,
    formatStrand(strand),
  ]
  if (bed12) {
    cols.push(
      row.thickStart,
      row.thickEnd,
      '0',
      blocks.length,
      `${blocks.map(b => b.end - b.start).join(',')},`,
      `${blocks.map(b => b.start - start).join(',')},`,
    )
  }
  return cols.join('\t')
}

export function stringifyBED({ features }: { features: Feature[] }) {
  if (features.length === 0) {
    return ''
  }
  const rows = features.flatMap(f => collectRows(f))
  const bed12 = rows.some(
    row => row.blocks.length > 1 || row.thickStart !== row.thickEnd,
  )
  return rows.map(row => formatRow(row, bed12)).join('\n')
}
