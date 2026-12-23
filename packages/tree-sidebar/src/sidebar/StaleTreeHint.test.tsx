import { fireEvent, render } from '@testing-library/react'

import { StaleTreeHint } from './StaleTreeHint.tsx'

import type { TreeSidebarModel } from '../types.ts'

const HINT = { text: 'Tree hidden', title: 'Why' }

// Only the slice the hint reads; the rest of TreeSidebarModel is the sidebar's
// canvas plumbing.
function model(staleTreeHint?: TreeSidebarModel['staleTreeHint']) {
  return { staleTreeHint } as TreeSidebarModel
}

function draw(hint?: TreeSidebarModel['staleTreeHint'], top?: number) {
  const view = render(<StaleTreeHint model={model(hint)} top={top} />)
  return { view, hint: view.queryByTestId('stale_tree_hint') }
}

describe('StaleTreeHint', () => {
  it('says what the display says', () => {
    expect(draw(HINT).hint?.textContent).toBe('Tree hidden')
  })

  it('says nothing where the display says nothing', () => {
    expect(draw().hint).toBeNull()
  })

  // `rowsTopOffset` is the band a display reserves above its rows (the variants
  // matrix display's connector zone, which the user can drag arbitrarily tall).
  // At top:0 the hint floated that far above the rows it is describing, while
  // every other thing the sidebar paints — including its sibling
  // `RowFocusHint` — starts at the same offset.
  it('sits at the top of the rows, not of the line zone above them', () => {
    expect(draw(HINT, 40).hint?.style.top).toBe('40px')
  })

  it('can be dismissed, since one display holds this state permanently', () => {
    const { view, hint } = draw(HINT)
    fireEvent.click(hint!)
    expect(view.queryByTestId('stale_tree_hint')).toBeNull()
  })

  // It sits over a row's own label, so getting rid of it must not require a
  // mouse. A button rather than a clickable div is what puts it in the tab order
  // and makes Enter and Space dismiss it, which jsdom does not simulate.
  it('is a button, so the keyboard can dismiss it too', () => {
    const { hint } = draw(HINT)
    expect(hint!.tagName).toBe('BUTTON')
    hint!.focus()
    expect(document.activeElement).toBe(hint)
  })
})
