import { render } from '@testing-library/react'

import SequenceTooltip from './SequenceTooltip.tsx'

import type { MafRow } from '../types.ts'
import type { WidgetRegion } from './stateModelFactory.ts'

const sample: MafRow = { label: 'panTro6', name: 'panTro6' }

function tooltipText(props: { base?: string; locus?: WidgetRegion }) {
  render(<SequenceTooltip x={0} y={0} sample={sample} {...props} />)
  return document.body.textContent
}

describe('the sequence widget tooltip', () => {
  it('reads a base in an inserted column as an insertion', () => {
    expect(tooltipText({ base: 'A' })).toContain('Insertion (not in reference)')
  })

  it('does not call a gap in an inserted column an insertion of that sample', () => {
    expect(tooltipText({ base: '-' })).not.toContain('Insertion')
  })

  it('reads a base at a reference position as a plain base', () => {
    const locus = {
      refName: 'chr1',
      start: 9,
      end: 10,
      assemblyName: 'hg38',
    }
    const text = tooltipText({ base: 'A', locus })
    expect(text).toContain('Base: A | Pos: chr1:10')
    expect(text).not.toContain('Insertion')
  })
})
