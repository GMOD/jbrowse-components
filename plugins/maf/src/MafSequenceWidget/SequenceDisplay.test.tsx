import { act, fireEvent, render, screen } from '@testing-library/react'

import SequenceDisplay from './SequenceDisplay.tsx'
import { CHAR_WIDTH } from './constants.ts'
import { stateModelFactory } from './stateModelFactory.ts'

jest.mock('@jbrowse/core/util/useMeasure', () => ({
  __esModule: true,
  default: () => [() => {}, { width: 120, height: 64 }],
}))

function renderDisplay(showSampleNames: boolean) {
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
      showSampleNames={showSampleNames}
    />,
  )
  return { model, container }
}

test('a scroll under a resting pointer drops the tooltip and the genome highlight', () => {
  const { model, container } = renderDisplay(false)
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

test('the letters and the names redraw when the window moves to a screen of another ratio', () => {
  const original = globalThis.devicePixelRatio
  const queries: EventTarget[] = []
  window.matchMedia = () => {
    const query = new EventTarget()
    queries.push(query)
    return query as MediaQueryList
  }
  try {
    globalThis.devicePixelRatio = 1
    const { container } = renderDisplay(true)
    const canvases = [...container.querySelectorAll('canvas')]
    const before = canvases.map(canvas => canvas.width)
    expect(before).toHaveLength(2)
    act(() => {
      globalThis.devicePixelRatio = 2
      for (const query of queries.splice(0)) {
        query.dispatchEvent(new Event('change'))
      }
    })
    expect(canvases.map(canvas => canvas.width)).toEqual(
      before.map(width => width * 2),
    )
  } finally {
    Reflect.deleteProperty(window, 'matchMedia')
    globalThis.devicePixelRatio = original
  }
})
