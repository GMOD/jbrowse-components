import { namesToBlock } from '@jbrowse/alignments-core'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { getSession, measureText } from '@jbrowse/core/util'
import {
  GROUP_LABEL_HEIGHT,
  GROUP_LABEL_INSET_X,
  bandChipRowWidth,
} from '@jbrowse/display-kit/groupLabelStyle'
import { ThemeProvider } from '@mui/material'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'

import { junctionData } from '../../RenderAlignmentDataRPC/pileupData.fixture.ts'
import {
  JUNCTION_DIGIT_HALF_PX,
  JUNCTION_LABEL_FONT_SIZE,
} from '../../features/junctions/labelLayout.ts'
import { coverageBandTop } from '../sectionLayout.ts'
import {
  createTestAlignmentsDisplay,
  makeEmptyPileupData,
  oneReadWithMate,
} from '../testUtils.ts'
import BandChipsOverlay from './BandChipsOverlay.tsx'
import GroupLabelsOverlay from './GroupLabelsOverlay.tsx'

import type { LinearAlignmentsDisplayModel } from '../model.ts'

afterEach(cleanup)

function renderOverlays(display: LinearAlignmentsDisplayModel) {
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <GroupLabelsOverlay model={display} />
      <BandChipsOverlay model={display} />
    </ThemeProvider>,
  )
}

function displayWithArcs() {
  const { display } = createTestAlignmentsDisplay({
    config: { readConnections: { show: true, placement: 'below' } },
    regions: [{ groups: [{ data: oneReadWithMate(2000) }] }],
  })
  renderOverlays(display)
  return display
}

function facetedWithArcs(readConnections: Record<string, unknown> = {}) {
  return createTestAlignmentsDisplay({
    config: { readConnections: { show: true, ...readConnections } },
    regions: [
      {
        groups: [
          { key: 'a', label: 'HP: 1', data: oneReadWithMate(2000) },
          {
            key: 'b',
            label: 'HP: 2',
            data: oneReadWithMate(2000, { key: 'r1', name: 'readB' }),
          },
        ],
      },
    ],
  }).display
}

// Two interleaving junctions, so 'auto' draws the 20-read one over the
// coverage and pushes the 2-read one to the strip below.
function displayWithSplitJunctions() {
  const { display } = createTestAlignmentsDisplay({
    config: { junctions: { show: true, placement: 'auto' } },
    regions: [
      {
        groups: [
          {
            data: junctionData([
              { start: 100, end: 500, count: 20 },
              { start: 300, end: 700, count: 2 },
            ]),
          },
        ],
      },
    ],
  })
  renderOverlays(display)
  return display
}

function stackedReads(n: number, tag: string) {
  const positions = new Uint32Array(n * 2)
  for (let i = 0; i < n; i++) {
    positions[i * 2] = 1000
    positions[i * 2 + 1] = 1100
  }
  return {
    ...makeEmptyPileupData(),
    readKeys: Array.from({ length: n }, (_, i) => `${tag}r${i}`),
    ...namesToBlock(Array.from({ length: n }, (_, i) => `${tag}read${i}`)),
    readPositions: positions,
    readFlags: new Uint16Array(n),
    readMapqs: new Uint8Array(n).fill(60),
    readStrands: new Int8Array(n).fill(1),
    readInsertSizes: new Float32Array(n),
    readPairOrientations: new Uint8Array(n),
  }
}

test('each band draws its chip at its own top', () => {
  const display = displayWithArcs()
  const [lane] = display.renderSections
  expect(screen.getByTestId('band_chips_coverage').style.top).toBe(
    `${coverageBandTop(lane!) + 1}px`,
  )
  expect(screen.getByTestId('band_chips_readConnections').style.top).toBe(
    `${lane!.sectionTop + lane!.bands.top.readConnections + 1}px`,
  )
  expect(screen.getByTestId('band_chips_pileup').style.top).toBe(
    `${lane!.pileupTop + 1}px`,
  )
})

test('the band chips start at the edge and the coverage axis stands past its chip', () => {
  const { display } = createTestAlignmentsDisplay({
    regions: [
      {
        groups: [
          {
            data: {
              ...oneReadWithMate(2000),
              coverageDepths: new Float32Array(10_000).fill(20),
              coverageMaxDepth: 20,
              coverageStartPos: 0,
            },
          },
        ],
      },
    ],
  })
  renderOverlays(display)
  const edge = `${GROUP_LABEL_INSET_X}px`
  expect(screen.getByTestId('band_chips_coverage').style.left).toBe(edge)
  expect(screen.getByTestId('band_chips_pileup').style.left).toBe(edge)
  expect(display.axes[0]?.left).toBe(bandChipRowWidth(['Coverage']))
})

test('the per-read arcs chip hides the read connections band', () => {
  const display = displayWithArcs()
  fireEvent.click(screen.getByTitle('Hide per-read arcs'))
  expect(display.drawnReadConnections).toBe('off')
  expect(display.showCoverage).toBe(true)
  expect(display.showPileup).toBe(true)
})

test('the coverage chip hides the coverage band', () => {
  const display = displayWithArcs()
  fireEvent.click(screen.getByTitle('Hide coverage'))
  expect(display.showCoverage).toBe(false)
  expect(display.drawnReadConnections).toBe('link')
})

test('junctions split by auto placement get one chip, over the coverage, saying so', () => {
  const display = displayWithSplitJunctions()
  expect(display.renderSections[0]!.bands.reserved.junctions).toBeGreaterThan(0)
  expect(screen.queryByTestId('band_chips_junctions')).toBeNull()
  expect(
    within(screen.getByTestId('band_chips_coverage')).getByTitle(
      'Hide aggregate arcs (over/below)',
    ),
  ).toBeTruthy()
})

test('the junctions chip hides the junctions', () => {
  const display = displayWithSplitJunctions()
  fireEvent.click(screen.getByTitle('Hide aggregate arcs (over/below)'))
  expect(display.showJunctions).toBe(false)
  expect(display.showCoverage).toBe(true)
  expect(display.showPileup).toBe(true)
})

test('the pileup chip hides the pileup', () => {
  const display = displayWithArcs()
  fireEvent.click(screen.getByTitle('Hide pileup'))
  expect(display.showPileup).toBe(false)
  expect(display.showCoverage).toBe(true)
})

test('under a facet the coverage chip leads the topmost group chip', () => {
  const display = facetedWithArcs()
  renderOverlays(display)
  const [firstGroupChip] = screen.getAllByTestId('group-label-chip')
  expect(within(firstGroupChip!).getByTitle('Hide coverage')).toBeTruthy()
  expect(screen.queryByTestId('band_chips_coverage')).toBeNull()
})

test('with band chips turned off, no band or group chip carries one', () => {
  const display = facetedWithArcs()
  getSession(display).setPreferenceOverride('bandChips', false)
  renderOverlays(display)
  const [firstGroupChip] = screen.getAllByTestId('group-label-chip')
  expect(within(firstGroupChip!).queryByTitle('Hide coverage')).toBeNull()
  expect(screen.queryByTestId(/^band_chips_/)).toBeNull()
})

test('under a facet with coverage hidden, the strip heading the first lane leads the topmost group chip', () => {
  const display = facetedWithArcs()
  display.setShowCoverage(false)
  renderOverlays(display)
  const [firstGroupChip] = screen.getAllByTestId('group-label-chip')
  expect(display.renderSections[0]!.bands.top.readConnections).toBe(0)
  expect(within(firstGroupChip!).getByTitle('Hide per-read arcs')).toBeTruthy()
  expect(screen.queryByTestId('band_chips_readConnections')).toBeNull()
})

test('under a facet, arcs placed above the coverage lead the topmost group chip, the coverage chip at its band', () => {
  const display = facetedWithArcs({ placement: 'above' })
  renderOverlays(display)
  const [firstGroupChip] = screen.getAllByTestId('group-label-chip')
  expect(within(firstGroupChip!).getByTitle('Hide per-read arcs')).toBeTruthy()
  expect(within(firstGroupChip!).queryByTitle('Hide coverage')).toBeNull()
  expect(screen.getByTestId('band_chips_coverage').style.top).toBe(
    `${coverageBandTop(display.renderSections[0]!) + 1}px`,
  )
})

test('a band chip scrolling under the pinned group chip is not drawn', () => {
  const { display } = createTestAlignmentsDisplay({
    regions: [
      {
        groups: [
          { key: 'a', label: 'HP: 1', data: stackedReads(40, 'a') },
          { key: 'b', label: 'HP: 2', data: stackedReads(40, 'b') },
        ],
      },
    ],
  })
  display.setHeight(60)
  const { pileupTop } = display.renderSections[0]!
  display.setScrollTop(pileupTop - GROUP_LABEL_HEIGHT - 1)
  renderOverlays(display)
  expect(screen.getAllByTestId('group-label-chip')[0]!.style.top).toBe('1px')
  expect(screen.getByTestId('band_chips_pileup').style.top).toBe(
    `${GROUP_LABEL_HEIGHT + 2}px`,
  )
  cleanup()
  display.setScrollTop(pileupTop - GROUP_LABEL_HEIGHT + 1)
  renderOverlays(display)
  expect(screen.getAllByTestId('group-label-chip')[0]!.style.top).toBe('1px')
  expect(screen.queryByTestId('band_chips_pileup')).toBeNull()
})

test('the count of an arc whose apex stands under the aggregate arcs chip is set just right of the chip row', () => {
  const { display } = createTestAlignmentsDisplay({
    config: {
      junctions: { show: true, placement: 'above', labels: { show: true } },
    },
    regions: [
      {
        start: 0,
        end: 50_000,
        groups: [
          { data: junctionData([{ start: 0, end: 45_000, count: 20 }]) },
        ],
      },
    ],
    // 1.5 views wide, so its count stands at its apex
    view: { bpPerPx: 37.5, offsetPx: 22_500 / 37.5 - 90 },
  })
  renderOverlays(display)
  const chipTop = Number.parseFloat(
    screen.getByTestId('band_chips_junctions').style.top,
  )
  const right = bandChipRowWidth(['Aggregate arcs'])
  const [count] = display.junctionLabels
  expect(Math.abs(count!.y - chipTop)).toBeLessThan(GROUP_LABEL_HEIGHT)
  expect(count!.x).toBe(right + measureText(20, JUNCTION_LABEL_FONT_SIZE) / 2)
})

test('under Group by, a count whose arc peaks behind a lane’s chips is set right of them', () => {
  const group = (key: string) => ({
    key,
    label: `HP: ${key}`,
    data: junctionData([{ start: 0, end: 45_000, count: 20 }]),
  })
  const { display } = createTestAlignmentsDisplay({
    config: {
      junctions: { show: true, placement: 'above', labels: { show: true } },
    },
    regions: [{ start: 0, end: 50_000, groups: [group('1'), group('2')] }],
    view: { bpPerPx: 37.5, offsetPx: 22_500 / 37.5 - 130 },
  })
  renderOverlays(display)
  const chipTops = screen
    .getAllByTestId('group-label-chip')
    .map(chip => Number.parseFloat(chip.style.top))
  const half = JUNCTION_DIGIT_HALF_PX
  const boxes = display.junctionCountKeepouts
  for (const top of chipTops) {
    expect(boxes.some(box => box.top === top)).toBe(true)
  }
  const behind = display.junctionLabels.flatMap(label =>
    boxes
      .filter(box => label.y + half > box.top && label.y - half < box.bottom)
      .map(box => label.x - label.width / 2 - box.right),
  )
  expect(behind.length).toBeGreaterThan(0)
  for (const gap of behind) {
    expect(gap).toBeGreaterThanOrEqual(0)
  }
})
