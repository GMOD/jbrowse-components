import { fireEvent, render } from '@testing-library/react'

import RibbonNotes from './RibbonNotes.tsx'
import { TrackColorsMixin } from './TrackColorsMixin.ts'

function setup(total: number) {
  const model = TrackColorsMixin()
    .volatile(() => ({
      width: 1000,
      shortAlignments: { hidden: 0, total },
    }))
    .views(() => ({
      pickableGenomes() {
        return [
          {
            field: 'query' as const,
            genome: 'Human',
            refNames: ['chr1', 'chr2', 'chr3'],
          },
        ]
      },
    }))
    .actions(() => ({ setDeclutter() {} }))
    .create({})
  return { model, ...render(<RibbonNotes model={model} />) }
}

test('a picture that reads is left alone', () => {
  const { queryByTestId } = setup(27_000)
  expect(queryByTestId('pick-out-note')).toBeNull()
})

test('a tangle offers a pick, and its menu stays open for a second', async () => {
  const { model, getByTestId, getByText, findByText } = setup(90_000)
  fireEvent.click(getByText('Pick out a chromosome'))
  fireEvent.click(await findByText('Pick out in Human'))
  fireEvent.click(await findByText('chr1'))
  fireEvent.click(await findByText('chr3'))
  expect(model.pickedOut).toEqual(['chr1', 'chr3'])
  expect(getByTestId('pick-out-note').textContent).toBe(
    'Picked out:chr1chr3 · Pick more · Color all',
  )
  fireEvent.click(getByText('Color all'))
  expect(model.pickedOut).toEqual([])
  expect(model.colorField).toBe('query')
})
