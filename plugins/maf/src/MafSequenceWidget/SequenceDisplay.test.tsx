import { fireEvent, render, screen } from '@testing-library/react'

import SequenceDisplay from './SequenceDisplay.tsx'
import { CHAR_WIDTH } from './constants.ts'
import { stateModelFactory } from './stateModelFactory.ts'

jest.mock('@jbrowse/core/util/useMeasure', () => ({
  __esModule: true,
  default: () => [() => {}, { width: 120, height: 64 }],
}))

test('a scroll under a resting pointer drops the tooltip and the genome highlight', () => {
  const model = stateModelFactory().create({
    id: 'mafSequence',
    type: 'MafSequenceWidget',
    samples: [{ name: 'mm10', label: 'mouse' }],
    regions: [{ refName: 'chr1', start: 0, end: 40, assemblyName: 'hg38' }],
  })
  const { container } = render(
    <SequenceDisplay
      model={model}
      alignment={{
        rows: ['ACGT'.repeat(10)],
        colToGenomePos: Array.from({ length: 40 }, (_, i) => i),
        regionStartCols: [0],
      }}
      colorBackground
      showSampleNames={false}
    />,
  )
  const canvas = container.querySelector('canvas')!
  fireEvent.mouseMove(canvas, { clientX: CHAR_WIDTH * 2 + 1, clientY: 1 })
  expect(model.hoverHighlight).toMatchObject({ start: 2, end: 3 })
  expect(screen.getByText('mouse')).toBeTruthy()

  fireEvent.scroll(canvas.parentElement!.parentElement!, {
    target: { scrollLeft: CHAR_WIDTH * 5 },
  })
  expect(model.hoverHighlight).toBeUndefined()
  expect(screen.queryByText('mouse')).toBeNull()
})
