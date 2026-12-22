import type { Assembly } from '../../assemblyManager/assembly.ts'
import type {
  SimpleFeatureSerialized,
  SimpleFeatureSerializedNoId,
} from '../../util/index.ts'
import type { Feat } from './types.ts'

/**
 * The length of a circular sequence a feature runs past the origin of, or
 * undefined when it ends on the sequence or its sequence is linear. Circular
 * as the feature's own file declares it (`circularLength`, stamped by
 * `recordAcrossOrigin`) or as the assembly does (`isCircularRefName`): a
 * feature ending past a linear sequence's end is read as written.
 */
export function originCrossingLength(
  assembly: Assembly | undefined,
  feature: SimpleFeatureSerializedNoId,
) {
  const { refName, end, circularLength } = feature
  const length =
    typeof circularLength === 'number'
      ? circularLength
      : assembly?.isCircularRefName(refName)
        ? assembly.getRegionForRefName(assembly.getCanonicalRefName2(refName))
            ?.end
        : undefined
  return length !== undefined && end > length ? length : undefined
}

/**
 * Splits a string into chunks for display with optional coordinate spacing.
 * The first chunk may be short to complete a row partially filled by a prior
 * call (tracked via `currRemainder`).
 */
export function splitString({
  str,
  charactersPerRow,
  showCoordinates,
  currRemainder = 0,
  spacingInterval = 10,
}: {
  str: string
  charactersPerRow: number
  showCoordinates: boolean
  currRemainder?: number
  spacingInterval?: number
}) {
  const segments: string[] = []
  // the column the first chunk starts at, not an offset within a spacing group:
  // a segment continuing a row at a multiple of spacingInterval still needs the
  // separator space before its first character
  let positionCounter = currRemainder
  let stringOffset = 0
  let isFirstChunk = true

  while (stringOffset < str.length) {
    const chunkSize = isFirstChunk
      ? charactersPerRow - currRemainder
      : charactersPerRow
    const currentChunk = str.slice(stringOffset, stringOffset + chunkSize)
    segments.push(
      showCoordinates
        ? formatWithCoordinateSpacing(
            currentChunk,
            positionCounter,
            spacingInterval,
          )
        : currentChunk,
    )
    positionCounter = 0
    stringOffset += chunkSize
    isFirstChunk = false
  }

  const lastSegmentLength = segments.at(-1)?.replaceAll(' ', '').length ?? 0
  const carryRemainder = segments.length <= 1 ? currRemainder : 0
  return {
    segments,
    remainder: (lastSegmentLength + carryRemainder) % charactersPerRow,
  }
}

/**
 * Width to pad every coordinate label in a panel to, so all rows start their
 * sequence at the same column. Row labels step by charactersPerRow from
 * firstCoord, so the longest is at one end of the panel or the other. Floors at
 * 4 to keep the historical look of short (feature-relative) labels.
 */
export function coordLabelWidth({
  firstCoord,
  totalLength,
  charactersPerRow,
  strand,
}: {
  firstCoord: number
  totalLength: number
  charactersPerRow: number
  strand: number
}) {
  const rows = Math.max(1, Math.ceil(totalLength / charactersPerRow))
  const lastCoord = firstCoord + (rows - 1) * charactersPerRow * strand
  return Math.max(4, `${firstCoord}`.length, `${lastCoord}`.length)
}

/**
 * The strand the panel reads. A minus-strand feature is already rendered
 * reverse-complemented, so the revcomp toggle flips whichever strand the
 * feature would otherwise be read on rather than forcing the minus strand.
 */
export function displayStrand(
  feature: SimpleFeatureSerialized,
  revcomp: boolean,
) {
  return (feature.strand === -1) !== revcomp ? -1 : 1
}

/**
 * Computes the coordinate multiplier and genomic coordinate start for a sequence
 * display. Both GenomicSequence and CDNASequence use this to initialize their
 * coordinate-tracking state.
 */
export function computeCoordProps({
  feature,
  useGenomicCoords,
  upstream,
  revcomp,
}: {
  feature: SimpleFeatureSerialized
  useGenomicCoords: boolean
  upstream: string | undefined
  revcomp: boolean
}) {
  const strand = displayStrand(feature, revcomp)
  const mult = useGenomicCoords ? strand : 1
  const firstFeatureBase = useGenomicCoords
    ? strand > 0
      ? feature.start + 1
      : feature.end
    : 0
  return {
    mult,
    coordStart: firstFeatureBase - (upstream?.length ?? 0) * mult,
  }
}

/**
 * The exonic blocks making up a transcript, feature-relative. Without exon
 * subfeatures the CDS blocks stand in for them, the first and last stretched to
 * the feature bounds so the untranslated flanks are still rendered.
 *
 * The exon path returns them verbatim, and that asymmetry is deliberate: exons
 * that do not reach the feature's bounds are the annotation saying the flanks
 * are not exonic, which is what CAT/liftoff means when it spans a transcript
 * over the source alignment and emits exons only where the CDS is supported.
 * Stretching those to the bounds the way the CDS branch does would fabricate
 * exonic sequence out of intron. `CDNASequence` renders the untiled stretch
 * uncolored instead, which is what keeps its genomic labels honest.
 */
export function transcriptRegions({
  cds,
  exons,
  featureLength,
}: {
  cds: Feat[]
  exons: Feat[]
  featureLength: number
}): Feat[] {
  return exons.length
    ? exons
    : cds.map((sub, idx) => ({
        start: idx === 0 ? 0 : sub.start,
        end: idx === cds.length - 1 ? featureLength : sub.end,
      }))
}

/**
 * Splits an exonic region into its coding and untranslated stretches. `cds` must
 * be sorted by start and free of overlaps. A region no CDS overlaps comes back
 * wholly untranslated, so a CDS annotated outside the exons degrades to an
 * uncolored transcript rather than dropping sequence or throwing.
 */
export function splitRegionByCds(region: Feat, cds: Feat[]) {
  const parts: { start: number; end: number; isCds: boolean }[] = []
  let pos = region.start
  for (const sub of cds) {
    const start = Math.max(sub.start, region.start)
    const end = Math.min(sub.end, region.end)
    if (start < end) {
      if (start > pos) {
        parts.push({ start: pos, end: start, isCds: false })
      }
      parts.push({ start, end, isCds: true })
      pos = end
    }
  }
  if (pos < region.end) {
    parts.push({ start: pos, end: region.end, isCds: false })
  }
  return parts
}

/**
 * Returns the display string for an intron. Collapses long introns to
 * "NNN...NNN" when collapseIntron is true and the intron exceeds 2*intronBp.
 */
export function getIntronDisplayStr(
  intron: string,
  intronBp: number,
  collapseIntron: boolean,
) {
  return collapseIntron && intron.length > intronBp * 2
    ? `${intron.slice(0, intronBp)}...${intron.slice(intron.length - intronBp)}`
    : intron
}

/**
 * Formats a string chunk with spaces at regular intervals to help with
 * coordinate visualization.
 */
function formatWithCoordinateSpacing(
  chunk: string,
  startPosition: number,
  spacingInterval: number,
) {
  if (!chunk) {
    return ''
  }
  let result = ''
  for (let i = 0; i < chunk.length; i++) {
    const pos = startPosition + i
    if (pos > 0 && pos % spacingInterval === 0) {
      result += ' '
    }
    result += chunk[i]
  }
  return result
}

/**
 * The sequence panel as FASTA, for the copy and download rows.
 *
 * Not the panel's text. The panel draws a position label down its left edge and
 * a space every ten bases, both of which are there to be read by a person, and
 * a `>`-headed file carrying either parses nowhere — the header promises a tool
 * it can be parsed and then hands it `1201   ACGTACGTAC ACGT…`. So: drop every
 * `[data-no-fasta]` node (the legend, and those labels), then strip the spacing
 * out of each sequence line. A line opening with `>` is a header and survives
 * whole, since a FASTA description is words.
 *
 * What the panel renders is still `el.textContent`, and that is what the HTML
 * rows copy — coordinates, colors and all. Selecting the panel by hand gets it
 * too, so nothing here is the only way to a positioned readout.
 */
export function getSequenceFasta(el: HTMLElement) {
  const clone = el.cloneNode(true) as HTMLElement
  for (const node of clone.querySelectorAll('[data-no-fasta]')) {
    node.remove()
  }
  return (clone.textContent || '')
    .split('\n')
    .map(line => (line.startsWith('>') ? line : line.replaceAll(/\s/g, '')))
    .join('\n')
}

/**
 * What a sequence export saves itself as: the feature's name and the sequence
 * type, so a second download neither overwrites the first nor lands beside it
 * as `sequence (1).fa`.
 */
export function sequenceFileStem(
  feature: SimpleFeatureSerialized,
  mode: string,
) {
  const { name, id, refName, start, end } = feature
  const label =
    [name, id].find(s => typeof s === 'string' && s !== '') ??
    `${refName}_${start + 1}-${end}`
  return `${label}_${mode}`.replaceAll(/[^\w.-]+/g, '_')
}
