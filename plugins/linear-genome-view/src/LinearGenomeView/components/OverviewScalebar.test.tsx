import { createJBrowseTheme } from '@jbrowse/core/ui'
import { createTestSession } from '@jbrowse/web/testUtils'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render } from '@testing-library/react'

import { overviewRefNameLabel } from '../util.ts'
import OverviewScalebar from './OverviewScalebar.tsx'

jest.mock('@jbrowse/web/makeWorkerInstance', () => () => {})

// chromosome-scale regions, so the overview's tick pitch lands in the hundreds
// of Mb like it does on a real assembly
function overview(numRegions: number) {
  const session = createTestSession({
    sessionSnapshot: {
      views: [
        {
          type: 'LinearGenomeView',
          offsetPx: 0,
          bpPerPx: 1,
          displayedRegions: Array.from({ length: numRegions }, (_, i) => ({
            assemblyName: 'volvox',
            refName: `ctg${i}`,
            start: 0,
            end: 250_000_000,
          })),
          tracks: [],
        },
      ],
    },
  }) as any
  const model = session.views[0]
  model.setWidth(800)
  return model
}

function renderModel(model: ReturnType<typeof overview>) {
  return render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <OverviewScalebar model={model}>
        <div />
      </OverviewScalebar>
    </ThemeProvider>,
  )
}

function renderOverview(numRegions: number) {
  return renderModel(overview(numRegions))
}

// Width of the trapezoid's top edge, i.e. the span it claims the row below
// shows. The points are wound bottom-left, bottom-right, top-right, top-left.
function topEdgeWidth(container: HTMLElement) {
  const points = container.querySelector('polygon')!.getAttribute('points')!
  const xs = points.split(' ').map(p => Number(p.split(',')[0]))
  return xs[2]! - xs[3]!
}

describe('OverviewScalebar tick labels', () => {
  it('numbers a single region that fills the overview', () => {
    const { container } = renderOverview(1)
    expect(container.textContent).toContain('50M')
    expect(container.textContent).toContain('200M')
  })

  it('leaves narrow per-chromosome blocks unnumbered', () => {
    // each 250Mb block is only 200px wide, so it catches exactly one 200M tick —
    // a lone number jammed against the next block's refName
    const { container } = renderOverview(4)
    expect(container.textContent).toContain('ctg0')
    expect(container.textContent).not.toContain('M')
  })
})

describe('OverviewScalebar refName color rule', () => {
  it('draws one per region when several refNames are shown', () => {
    const { getAllByTestId } = renderOverview(4)
    expect(getAllByTestId('overview-refname-color')).toHaveLength(4)
  })

  it('draws none for a single refName', () => {
    const { queryByTestId } = renderOverview(1)
    expect(queryByTestId('overview-refname-color')).toBeNull()
  })

  it('draws none for many regions of one refName', () => {
    const model = overview(1)
    model.setDisplayedRegions(
      [0, 100_000_000].map(start => ({
        assemblyName: 'volvox',
        refName: 'ctg0',
        start,
        end: start + 50_000_000,
      })),
    )
    const { queryByTestId } = renderModel(model)
    expect(queryByTestId('overview-refname-color')).toBeNull()
  })
})

describe('OverviewScalebar reversed regions', () => {
  function withReversed(reversed: boolean[]) {
    const model = overview(1)
    model.setDisplayedRegions(
      reversed.map((r, i) => ({
        assemblyName: 'volvox',
        refName: `ctg${i}`,
        start: 0,
        end: 250_000_000,
        reversed: r,
      })),
    )
    return model
  }

  it('marks only the reversed region of a mixed row', () => {
    const { getByText, queryByText } = renderModel(withReversed([false, true]))
    expect(getByText('ctg1 [rev]')).toBeTruthy()
    expect(queryByText('ctg0 [rev]')).toBeNull()
  })

  it('leaves a uniformly flipped row to the scalebar caption', () => {
    const { container } = renderModel(withReversed([true, true]))
    expect(container.textContent).toContain('ctg1')
    expect(container.textContent).not.toContain('[rev]')
  })

  it('falls back to the bare name when the marked one does not fit', () => {
    const block = { refName: 'ctg1', reversed: true }
    expect(overviewRefNameLabel({ ...block, widthPx: 200 }, 'mixed')).toBe(
      'ctg1 [rev]',
    )
    expect(overviewRefNameLabel({ ...block, widthPx: 35 }, 'mixed')).toBe(
      'ctg1',
    )
  })
})

describe('OverviewScalebar "you are here" trapezoid', () => {
  function overviewAt(windowWidthBp: number) {
    const model = overview(1)
    model.setWindow(windowWidthBp, 100_000_000)
    return model
  }

  it('spans the visible window on the chromosome', () => {
    // 2.5Mb of the 250Mb overview, drawn 800px wide
    expect(
      topEdgeWidth(renderModel(overviewAt(2_500_000)).container),
    ).toBeCloseTo(8, 0)
  })
})

describe('OverviewScalebar drag', () => {
  it.each([false, true])(
    'across the whole bar shows the whole region (reversed: %s)',
    reversed => {
      const model = overview(1)
      model.setDisplayedRegions([
        {
          assemblyName: 'volvox',
          refName: 'ctg0',
          start: 0,
          end: 250_000_000,
          reversed,
        },
      ])
      model.setWindow(1_000_000, 100_000_000)
      const { getByText } = renderModel(model)
      fireEvent.mouseDown(getByText('ctg0'), { clientX: 0, button: 0 })
      fireEvent.mouseMove(window, { clientX: 800 })
      fireEvent.mouseUp(window, { clientX: 800, button: 0 })
      const [block] = model.dynamicBlocks.contentBlocks
      expect([block.start, block.end]).toEqual([0, 250_000_000])
    },
  )
})
