import { render } from '@testing-library/react'

import AlignmentsTooltip from './AlignmentsTooltip.tsx'
import {
  formatConnectorTooltip,
  formatJunctionTooltip,
  landingRows,
} from './tooltipUtils.ts'

import type { ColorPalette } from '../../shaders/colors.ts'
import type { TooltipPayload } from './tooltipUtils.ts'

function renderTip(payload: TooltipPayload) {
  return render(
    <AlignmentsTooltip
      model={{
        mouseoverExtraInformation: payload,
        hoverCoverageBand: undefined,
        themed: { colors: {} as ColorPalette },
        baseLayer: undefined,
      }}
      mouseState={{ x: 0, y: 0, clientX: 0, clientY: 0 }}
    />,
  )
}

// The SAM spec admits `<`, `>` and `&` in a QNAME. The connector tooltip used
// to escape the name into an HTML string that `SanitizedHTML` then judged to be
// plain text, so `read&lt;abc&gt;` reached the screen literally.
test.each<[string, TooltipPayload]>([
  [
    'a read tooltip',
    { type: 'text', title: 'read<abc>&b', lines: ['MAPQ: 60'] },
  ],
  [
    'a connector tooltip',
    formatConnectorTooltip({ label: 'Read pair', id1: 'a', id2: 'b' }, id => ({
      id,
      name: 'read<abc>&b',
      refName: 'chr1',
      start: 0,
      end: 10,
      strand: 1,
    })),
  ],
])('%s shows a read name with markup characters as itself', (_, tip) => {
  const { getByTestId } = renderTip(tip)
  expect(getByTestId('pileup-tooltip').textContent).toContain('read<abc>&b')
})

test('an arc between chromosomes is an inter-chromosomal connection', () => {
  const { getByRole } = renderTip({
    type: 'arc',
    refName: 'chr1',
    endRefName: 'chr7',
    start: 1000,
    end: 5000,
    support: 3,
    category: undefined,
  })
  const text = getByRole('tooltip', { hidden: true }).textContent
  expect(text).toContain('Inter-chromosomal connection')
  expect(text).not.toContain('Translocation')
})

test('a tick names its partner chromosomes, not mates', () => {
  const { getByRole } = renderTip({
    type: 'arcLine',
    refName: 'chr1',
    locations: [{ base: 1000 }],
    partnerRefNames: ['chr7', 'chr9'],
    partnerLoci: [],
    support: 2,
    partnerOffView: true,
  })
  const text = getByRole('tooltip', { hidden: true }).textContent
  expect(text).toContain('Inter-chromosomal breakpoint')
  expect(text).toContain('Partner chromosomes: chr7, chr9')
  expect(text).not.toContain('Mate')
  expect(text).not.toContain('Translocation')
})

test('a split junction counted with neither breakpoint loaded prints how', () => {
  const { getByRole } = renderTip(
    formatJunctionTooltip(
      {
        refName: 'chr1',
        start: 1000,
        endRefName: 'chr1',
        end: 9000,
        feet: [-1, -1],
        count: 6,
        fwd: 0,
        rev: 0,
        strand: 0,
        motif: 0,
        kind: 'splitInvLL',
        split: 'splitInvLL',
        splitFraction: undefined,
        mapq0: [0, 0] as const,
        readGap: undefined,
      },
      [],
    ),
  )
  expect(getByRole('tooltip', { hidden: true }).textContent).toContain(
    'Counted without either breakpoint loaded; zoom out to a breakpoint for every read',
  )
})

// Two clusters reaching one tick can land on one base, each a row.
test('a tick lists two landing sites at one base as two rows', () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {})
  const locus = {
    refName: 'chr7',
    base: 5000,
    nearBase: 1000,
    split: false,
  }
  const { getByRole } = renderTip({
    type: 'arcLine',
    refName: 'chr1',
    locations: [{ base: 1000 }],
    partnerRefNames: ['chr7'],
    partnerLoci: [
      { ...locus, support: 2 },
      { ...locus, support: 1 },
    ],
    support: 3,
    partnerOffView: true,
  })
  const text = getByRole('tooltip', { hidden: true }).textContent
  expect(text).toContain('chr7:5,001 (2 reads)')
  expect(text).toContain('chr7:5,001 (1 read)')
  expect(error).not.toHaveBeenCalled()
  error.mockRestore()
})

// Sorted by reads, the split read's lone site was the one the cap cut.
test('a tick with split reads and pairs names each landing row’s family, split sites first', () => {
  const pair = (base: number, support: number) => ({
    refName: 'chr7',
    base,
    support,
    nearBase: 1000,
    split: false,
  })
  const { getByRole } = renderTip({
    type: 'arcLine',
    refName: 'chr1',
    locations: [
      { base: 999, family: 'split reads' },
      { base: 1000, family: 'pairs' },
    ],
    partnerRefNames: ['chr7', 'chr9'],
    partnerLoci: [
      pair(7000, 5),
      pair(8000, 4),
      pair(9000, 3),
      { refName: 'chr9', base: 5000, support: 1, nearBase: 999, split: true },
    ],
    support: 13,
    partnerOffView: true,
  })
  const rows = [
    ...getByRole('tooltip', { hidden: true }).querySelectorAll(
      'div > div > div',
    ),
  ]
    .map(row => row.textContent)
    .filter(row => /^chr|^and/.test(row))
  expect(rows).toEqual([
    'chr9:5,001 (split reads, 1)',
    'chr7:7,001 (pairs, 5)',
    'chr7:8,001 (pairs, 4)',
    'and 1 more',
  ])
})

test('the landing rows’ cap cuts only pairs', () => {
  const site = (base: number, split: boolean) => ({
    refName: 'chr7',
    base,
    support: 1,
    nearBase: 1000,
    split,
  })
  const { rows, more } = landingRows([
    site(5000, false),
    site(6000, true),
    site(7000, true),
    site(8000, true),
    site(9000, true),
  ])
  expect(rows).toHaveLength(4)
  expect(rows.every(row => row.includes('split reads'))).toBe(true)
  expect(more).toBe(1)
})
