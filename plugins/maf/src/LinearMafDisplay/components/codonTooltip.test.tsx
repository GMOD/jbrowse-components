import { render } from '@testing-library/react'

import MafAlignmentTooltipContents from './MafAlignmentTooltipContents.tsx'

import type { CodonHover } from '../codons.ts'

const codon = (id: number, name: string): CodonHover => ({
  codon: 'TGA',
  aa: 'W',
  refCodon: 'TGG',
  refAa: 'W',
  change: 'syn',
  geneticCode: { id, name },
})

function text(hit: CodonHover) {
  return render(
    <MafAlignmentTooltipContents
      p2={{ refName: 'chrM', coord: 7 }}
      codon={hit}
    />,
  ).container.textContent
}

test('names a genetic code other than the standard one', () => {
  expect(text(codon(2, 'Vertebrate Mitochondrial'))).toContain(
    'Genetic code2 (Vertebrate Mitochondrial)',
  )
  expect(text(codon(1, 'Standard'))).not.toContain('Genetic code')
})
