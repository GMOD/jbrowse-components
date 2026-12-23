import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import SubsequenceContextMenu from './SubsequenceContextMenu.tsx'
import { useDragSelection } from './useDragSelection.ts'

import type { LinearMafDisplayModel } from '../stateModel.ts'

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({}),
  getEnv: () => ({}),
}))
jest.mock('./sampleNavigationItems.ts', () => ({
  selectedRowTargets: () => [],
  sampleNavigationItems: () => [],
  mafSyntenyLaunchItems: () => [],
}))

const model = {
  drawnRows: [],
  shownRows: [],
  coarseTierActive: false,
  sidebarBounds: { right: 0, top: 0 },
} as unknown as LinearMafDisplayModel

function Rows() {
  const drag = useDragSelection({ model, onClick: () => {} })
  return (
    <div
      data-testid="rows"
      onMouseDown={drag.handleMouseDown}
      onMouseMove={drag.handleMouseMove}
      onMouseUp={drag.handleMouseUp}
    >
      {drag.selectionRect ? <div data-testid="selection" /> : null}
      <SubsequenceContextMenu
        model={model}
        contextCoord={drag.contextCoord}
        setContextCoord={drag.setContextCoord}
      />
    </div>
  )
}

test.each([
  ['Escape', () => userEvent.keyboard('{Escape}')],
  [
    'a click outside it',
    () => userEvent.click(document.querySelector('.MuiBackdrop-root')!),
  ],
])('%s closes the menu and its selection box together', async (_how, close) => {
  render(<Rows />)
  const rows = screen.getByTestId('rows')
  jest
    .spyOn(rows, 'getBoundingClientRect')
    .mockReturnValue({ left: 0, top: 0, width: 1000, height: 400 } as DOMRect)
  fireEvent.mouseDown(rows, { clientX: 200, clientY: 50 })
  fireEvent.mouseMove(rows, { clientX: 300, clientY: 60 })
  fireEvent.mouseUp(rows, { clientX: 300, clientY: 60 })
  expect(screen.getByText('View subsequences')).toBeTruthy()
  expect(screen.getByTestId('selection')).toBeTruthy()

  await close()
  expect(screen.queryByText('View subsequences')).toBeNull()
  expect(screen.queryByTestId('selection')).toBeNull()
})
