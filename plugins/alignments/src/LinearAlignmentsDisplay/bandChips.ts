import {
  GROUP_LABEL_HEIGHT,
  bandChipRowWidth,
} from '@jbrowse/display-kit/groupLabelStyle'

import { JUNCTION_LEGEND_TITLE } from '../shared/legendUtils.ts'
import { bandScreenTop } from './components/sectionScreen.ts'
import { READ_CONNECTIONS_MARK_LABELS } from './constants.ts'
import { coverageBandTop } from './sectionLayout.ts'

import type { ScrollModel } from './components/sectionScreen.ts'
import type { ReadConnectionsMark } from './constants.ts'
import type { Section } from './sectionLayout.ts'

export type BandChipKey =
  | 'coverage'
  | 'junctions'
  | 'readConnections'
  | 'pileup'

export interface BandChipRow {
  band: BandChipKey
  // Content space.
  top: number
  chips: BandChipKey[]
  // The junctions chip stands for arcs both over the coverage and in a strip.
  junctionsSplit?: boolean
}

export type BandChipLane = Pick<
  Section,
  'sectionTop' | 'bands' | 'arcBand' | 'pileupTop' | 'pileupHeight'
> & {
  junctionsOverCoverage: boolean
}

const STRIP_KEYS = ['readConnections', 'junctions'] as const

const OVER_COVERAGE_KEYS = ['junctions', 'readConnections'] as const

function arcsOverCoverage(lane: BandChipLane) {
  return (
    lane.arcBand !== undefined &&
    lane.arcBand.height > 0 &&
    lane.bands.reserved.readConnections === 0
  )
}

function drawsOverCoverage(
  lanes: readonly BandChipLane[],
  key: (typeof OVER_COVERAGE_KEYS)[number],
) {
  return key === 'junctions'
    ? lanes.some(l => l.junctionsOverCoverage)
    : lanes.some(arcsOverCoverage)
}

function stripRow(
  lanes: readonly BandChipLane[],
  band: (typeof STRIP_KEYS)[number],
): BandChipRow | undefined {
  const lane = lanes.find(l => l.bands.reserved[band] > 0)
  return lane
    ? { band, top: lane.sectionTop + lane.bands.top[band], chips: [band] }
    : undefined
}

/**
 * The chips naming each band that draws, once for the whole stack: the
 * coverage and anything drawn over it on the first lane's coverage band, and
 * each strip and the pileup on the first lane drawing it. Arcs drawing both
 * over the coverage and in a strip are named once, over the coverage. A lone
 * band is
 * not named, so a chip never hides the last thing the track draws. Under
 * section chips, a row heading a lane shares that lane's chip row, where its
 * chip and the lane's name would cover each other: `heading`, by the lane's
 * index.
 */
export function bandChips(
  lanes: readonly BandChipLane[],
  showPileup: boolean,
  underGroupChips: boolean,
) {
  const rows = bandChipRows(lanes, showPileup)
  const heading = new Map<number, BandChipRow>()
  const apart: BandChipRow[] = []
  for (const row of rows) {
    const lane = underGroupChips
      ? lanes.findIndex(l => l.sectionTop === row.top)
      : -1
    if (lane === -1) {
      apart.push(row)
    } else {
      heading.set(lane, row)
    }
  }
  return { heading, rows: apart }
}

function bandChipRows(lanes: readonly BandChipLane[], showPileup: boolean) {
  const first = lanes[0]
  const pileupLane = showPileup
    ? lanes.find(l => l.pileupHeight > 0)
    : undefined
  const allStripRows = STRIP_KEYS.map(band => stripRow(lanes, band))
  const hasCoverage = !!first && first.bands.reserved.coverage > 0
  const junctionsSplit =
    hasCoverage &&
    drawsOverCoverage(lanes, 'junctions') &&
    allStripRows.some(row => row?.band === 'junctions')
  const stripRows = allStripRows.filter(
    row => !(junctionsSplit && row?.band === 'junctions'),
  )
  const coverageRow: BandChipRow | undefined = hasCoverage
    ? {
        band: 'coverage',
        top: coverageBandTop(first),
        chips: [
          'coverage',
          ...OVER_COVERAGE_KEYS.filter(
            key =>
              drawsOverCoverage(lanes, key) &&
              !stripRows.some(row => row?.band === key),
          ),
        ],
        junctionsSplit,
      }
    : undefined
  const pileupRow: BandChipRow | undefined = pileupLane
    ? { band: 'pileup', top: pileupLane.pileupTop, chips: ['pileup'] }
    : undefined
  const rows = [coverageRow, ...stripRows, pileupRow].filter(
    row => row !== undefined,
  )
  return rows.reduce((n, row) => n + row.chips.length, 0) > 1 ? rows : []
}

/**
 * Each chip's name, as the band's own menu row or legend names it: the read
 * connections by the mark their band draws.
 */
export function bandChipLabel(
  key: BandChipKey,
  mark: ReadConnectionsMark,
  junctionsSplit?: boolean,
) {
  return key === 'coverage'
    ? 'Coverage'
    : key === 'junctions'
      ? junctionsSplit
        ? `${JUNCTION_LEGEND_TITLE} (over/below)`
        : JUNCTION_LEGEND_TITLE
      : key === 'pileup'
        ? 'Pileup'
        : READ_CONNECTIONS_MARK_LABELS[mark]
}

/** The names on a chip row, in the order it draws them. */
export function bandRowLabels(row: BandChipRow, mark: ReadConnectionsMark) {
  return row.chips.map(key => bandChipLabel(key, mark, row.junctionsSplit))
}

export function bandChipTitle(key: BandChipKey, junctionsSplit?: boolean) {
  const arc = 'One arc per junction, wider with more reads'
  return key === 'junctions'
    ? junctionsSplit
      ? `${arc}. Arcs that would cross are drawn below the coverage`
      : arc
    : undefined
}

/**
 * The chip rows drawn on screen, each with its screen top and the px it takes
 * from the content edge. Under section chips, a row scrolling under the
 * topmost one, which pins to the canvas top, is not drawn, nor is one past
 * the canvas bottom.
 */
export function bandChipRowsOnScreen(
  rows: readonly BandChipRow[],
  scroll: ScrollModel,
  underGroupChips: boolean,
  mark: ReadConnectionsMark,
) {
  const minTop = underGroupChips ? GROUP_LABEL_HEIGHT + 1 : 0
  return rows.flatMap(row => {
    const top = bandScreenTop(row.top, scroll) + 1
    return top < minTop || top + GROUP_LABEL_HEIGHT > scroll.canvasHeight
      ? []
      : [
          {
            row,
            top,
            right: bandChipRowWidth(
              row.chips.map(key =>
                bandChipLabel(key, mark, row.junctionsSplit),
              ),
            ),
          },
        ]
  })
}
