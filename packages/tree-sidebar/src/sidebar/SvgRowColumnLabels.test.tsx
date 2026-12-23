import { measureText } from '@jbrowse/core/util'
import { TEXT_BASELINE_RATIO } from '@jbrowse/display-ui'
import { render } from '@testing-library/react'

import { RowLabelsOverlay } from './RowLabelsOverlay.tsx'
import { SvgRowColumnLabels } from './SvgRowColumnLabels.tsx'
import { SvgTreeSidebar } from './SvgTreeSidebar.tsx'
import {
  ROW_COLUMN_LABEL_LINE_HEIGHT,
  rowLabelsBoxWidth,
} from './rowLabelsBoxWidth.ts'
import { svgSidebarWidth } from './svgSidebarWidth.ts'

const LINE = ROW_COLUMN_LABEL_LINE_HEIGHT
// a label's baseline sits this far below its line's centre, so its glyphs
// centre on the line without a `dominant-baseline` a renderer may ignore
const BASELINE_DROP = LINE * (TEXT_BASELINE_RATIO - 0.5)
const names = ['a', 'b', 'c']
const plain = names.map(name => ({ name }))
const colored = names.map(name => ({ name, rowColor: '#f4a582' }))
const population = new Map([['a', '#cc6677']])
const sex = new Map([['b', '#66c2a5']])

function partsOf(container: Element) {
  return {
    labels: [
      ...container.querySelectorAll('[data-testid="row-column-label"]'),
    ].map(text => ({
      text: text.textContent,
      x: Number(text.getAttribute('x')),
      y: Number(text.getAttribute('y')),
      fontSize: Number(text.getAttribute('font-size')),
    })),
    leaders: [
      ...container.querySelectorAll('[data-testid="row-column-leader"]'),
    ].map(path => {
      const [, left, top, tickEnd, right] =
        /^M(\S+) (\S+)H(\S+)v1H(\S+)V0h-1z$/.exec(
          path.getAttribute('d') ?? '',
        ) ?? []
      return {
        x: (Number(left) + Number(right)) / 2,
        width: Number(right) - Number(left),
        y: Number(top) + 0.5,
        tickEnd: Number(tickEnd),
      }
    }),
  }
}

function draw(props: Parameters<typeof SvgRowColumnLabels>[0]) {
  return render(
    <svg>
      <SvgRowColumnLabels {...props} />
    </svg>,
  ).container
}

describe('SvgRowColumnLabels', () => {
  it('draws nothing without labels', () => {
    const c = draw({
      labels: [],
      rows: colored,
      rowHeight: 20,
      labelOffset: 0,
      annotations: [population],
    })
    expect(c.querySelector('g')).toBeNull()
  })

  it('stacks a line per column above the first row, the first column on top', () => {
    const { labels } = partsOf(
      draw({
        labels: ['Superpopulation', 'Population', 'Sex'],
        rows: colored,
        rowHeight: 20,
        labelOffset: 0,
        annotations: [population, sex],
      }),
    )
    expect(labels.map(label => label.text)).toEqual([
      'Superpopulation',
      'Population',
      'Sex',
    ])
    expect(labels.map(label => label.y - BASELINE_DROP)).toEqual([
      -2.5 * LINE,
      -1.5 * LINE,
      -0.5 * LINE,
    ])
  })

  it("drops a 1px leader to each column's center beside the names", () => {
    const { labels, leaders } = partsOf(
      draw({
        labels: ['Superpopulation', 'Population', 'Sex'],
        rows: colored,
        rowHeight: 20,
        labelOffset: 0,
        annotations: [population, sex],
      }),
    )
    expect(leaders.map(leader => leader.x)).toEqual([6, 18, 30])
    expect(leaders.map(leader => leader.width)).toEqual([1, 1, 1])
    expect(leaders.map(leader => leader.y)).toEqual(
      labels.map(l => l.y - BASELINE_DROP),
    )
    const textX = new Set(labels.map(label => label.x))
    expect(textX.size).toBe(1)
    const [x] = [...textX]
    expect(x).toBeGreaterThan(Math.max(...leaders.map(leader => leader.x)))
    expect(Math.max(...leaders.map(leader => leader.tickEnd))).toBeLessThan(x!)
  })

  it('centers the leaders on the same 12px columns at a sub-pixel row', () => {
    const { leaders } = partsOf(
      draw({
        labels: ['Superpopulation', 'Population', 'Sex'],
        rows: colored,
        rowHeight: 0.32,
        labelOffset: 0,
        annotations: [population, sex],
      }),
    )
    expect(leaders.map(leader => leader.x)).toEqual([6, 18, 30])
  })

  it('starts at the first annotation where no row has a color', () => {
    const { leaders } = partsOf(
      draw({
        labels: ['Population', 'Sex'],
        rows: plain,
        rowHeight: 20,
        labelOffset: 30,
        annotations: [population, sex],
      }),
    )
    expect(leaders.map(leader => leader.x)).toEqual([6, 18])
  })

  it("takes the export's text size up to its line, and swallows no pointer", () => {
    const props = {
      labels: ['Population', 'Sex'],
      rows: plain,
      rowHeight: 20,
      labelOffset: 30,
      annotations: [population, sex],
    }
    const size = (c: Element) => partsOf(c).labels[0]!.fontSize
    expect(size(draw(props))).toBe(LINE)
    expect(size(draw({ ...props, text: { fontSize: 8 } }))).toBe(8)
    expect(size(draw({ ...props, text: { fontSize: 30 } }))).toBe(LINE)
    const group = draw(props).querySelector('g')!
    expect(group.getAttribute('transform')).toBe('translate(30 0)')
    expect(group.style.pointerEvents).toBe('none')
  })
})

describe('the sidebar width', () => {
  const sidebar = {
    showTree: false,
    hierarchy: undefined,
    rows: colored,
    rowHeight: 20,
    treeAreaWidth: 0,
    annotations: [population, sex],
  }

  // "Superpopulation" over three short names ran past the sidebar's right
  // edge and onto the plot
  it('holds the longest column label beside short row names', () => {
    const exported = render(
      <svg>
        <SvgTreeSidebar
          sidebar={{ ...sidebar, columnLabels: ['Superpopulation', 'Sex'] }}
        />
      </svg>,
    ).container
    const width = svgSidebarWidth({
      ...sidebar,
      columnLabels: ['Superpopulation', 'Sex'],
    })
    const [longest] = partsOf(exported).labels
    expect(
      longest!.x + measureText('Superpopulation', longest!.fontSize),
    ).toBeLessThan(width)
  })

  it("stays the row labels' width where the column labels are shorter", () => {
    const named = { ...sidebar, rows: [{ name: 'HG00096 of the CEU trio' }] }
    expect(svgSidebarWidth({ ...named, columnLabels: ['Sex'] })).toBe(
      svgSidebarWidth({ ...named, columnLabels: [] }),
    )
  })
})

describe('the column labels on screen and in the export', () => {
  const labels = ['Superpopulation', 'Population', 'Sex']
  const annotations = [population, sex]

  it.each([20, 0.32])(
    'draws the same labels above the rows at a %fpx row',
    rowHeight => {
      const screen = render(
        <RowLabelsOverlay
          sidebar={{
            showTree: false,
            hierarchy: undefined,
            treeAreaWidth: 0,
            rows: colored,
            rowHeight,
            annotations,
            columnLabels: labels,
          }}
          width={400}
          height={200}
          top={90}
          testId="labels"
        />,
      )
      const band = screen.getByTestId('row-column-labels')
      expect(band.style.top).toBe(`${90 - 3 * LINE}px`)
      expect(band.style.height).toBe(`${3 * LINE}px`)
      expect(band.style.pointerEvents).toBe('none')
      expect(band.querySelector('g')!.getAttribute('transform')).toBe(
        `translate(0 ${3 * LINE})`,
      )
      expect(
        screen
          .getByTestId('labels')
          .querySelector('[data-testid="row-column-label"]'),
      ).toBeNull()
      const sidebar = {
        showTree: false,
        hierarchy: undefined,
        rows: colored,
        rowHeight,
        treeAreaWidth: 0,
        annotations,
        columnLabels: labels,
      }
      const exported = render(
        <svg>
          <SvgTreeSidebar
            sidebar={sidebar}
            availableHeight={100}
            clipId="display"
          />
        </svg>,
      ).container
      expect(partsOf(exported)).toEqual(partsOf(band))
      expect(partsOf(exported).labels).toHaveLength(3)
      expect(
        exported.querySelector('g[clip-path] [data-testid="row-column-label"]'),
      ).toBeNull()
      expect(svgSidebarWidth(sidebar)).toBe(
        rowLabelsBoxWidth(
          colored,
          rowHeight,
          undefined,
          annotations,
          undefined,
          labels,
        ),
      )
    },
  )

  it('draws no label band without labels, or with the row labels hidden', () => {
    const overlay = (columnLabels: string[], showLabels: boolean) =>
      render(
        <RowLabelsOverlay
          sidebar={{
            showTree: false,
            hierarchy: undefined,
            treeAreaWidth: 0,
            rows: colored,
            rowHeight: 20,
            annotations,
            columnLabels,
            showLabels,
          }}
          width={400}
          height={200}
        />,
      ).queryByTestId('row-column-labels')
    expect(overlay([], true)).toBeNull()
    expect(overlay(labels, false)).toBeNull()
    expect(overlay(labels, true)).not.toBeNull()
    const hidden = render(
      <svg>
        <SvgTreeSidebar
          sidebar={{
            showTree: false,
            hierarchy: undefined,
            rows: colored,
            rowHeight: 20,
            treeAreaWidth: 0,
            annotations,
            columnLabels: labels,
            showLabels: false,
          }}
        />
      </svg>,
    ).container
    expect(partsOf(hidden).labels).toEqual([])
  })
})
