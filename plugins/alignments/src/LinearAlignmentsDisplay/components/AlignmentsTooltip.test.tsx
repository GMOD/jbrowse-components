import { render } from '@testing-library/react'

import AlignmentsTooltip from './AlignmentsTooltip.tsx'
import {
  formatConnectorTooltip,
  formatJunctionTooltip,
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
    bp: 5000,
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
