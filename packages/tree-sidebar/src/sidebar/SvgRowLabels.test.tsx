import { render } from '@testing-library/react'

import { RowLabelsOverlay } from './RowLabelsOverlay.tsx'
import { SvgRowLabels } from './SvgRowLabels.tsx'
import { SvgTreeSidebar } from './SvgTreeSidebar.tsx'
import { ROW_COLOR_BAR_WIDTH, rowLabelsBoxWidth } from './rowLabelsBoxWidth.ts'
import { svgSidebarWidth } from './svgSidebarWidth.ts'

const ROW_LABEL_MAX_TEXT_WIDTH = 120

function draw(props: Parameters<typeof SvgRowLabels>[0]) {
  const { container } = render(
    <svg>
      <SvgRowLabels {...props} />
    </svg>,
  )
  return container
}

const wolf = '#67001f'
const dog = '#f4a582'

describe('SvgRowLabels', () => {
  it("draws a row's color as a 4px bar at its label's left, the text past it", () => {
    const rows = [{ name: 'COLL000001', label: 'Collie 1', rowColor: dog }]
    const c = draw({ rows, rowHeight: 20, labelOffset: 0, backdrop: 'wash' })
    const bars = c.querySelectorAll('[data-testid="row-color-bar"]')
    expect(bars).toHaveLength(1)
    const bar = bars[0]!
    expect(ROW_COLOR_BAR_WIDTH).toBe(4)
    expect(bar.getAttribute('fill')).toBe(dog)
    expect(bar.getAttribute('x')).toBe('0')
    expect(bar.getAttribute('width')).toBe('4')
    expect(bar.getAttribute('height')).toBe('20')
    expect(bar.getAttribute('y')).toBe('0')
    const text = c.querySelector('text')!
    expect(text.textContent).toBe('Collie 1')
    expect(Number(text.getAttribute('x'))).toBeGreaterThan(4)
    expect(text.getAttribute('fill')).not.toBe(dog)
    const w = rowLabelsBoxWidth(rows, 20)
    expect(w).toBe(rowLabelsBoxWidth([{ name: 'Collie 1' }], 20) + 4)
    expect(c.querySelector('path')?.getAttribute('d')).toContain(`h${w}`)
  })

  it('draws no bar for a row with no color, beside one that has one', () => {
    const c = draw({
      rows: [{ name: 'a', rowColor: wolf }, { name: 'b' }],
      rowHeight: 20,
      labelOffset: 0,
    })
    const bars = c.querySelectorAll('[data-testid="row-color-bar"]')
    expect(bars).toHaveLength(1)
    expect(bars[0]!.getAttribute('y')).toBe('0')
    expect(bars[0]!.getAttribute('height')).toBe('20')
    const [a, b] = [...c.querySelectorAll('text')]
    expect(a!.getAttribute('x')).toBe(b!.getAttribute('x'))
  })

  it('draws no bar, and starts the text at the box edge, when no row has a color', () => {
    const c = draw({
      rows: [{ name: 'a' }, { name: 'b' }],
      rowHeight: 20,
      labelOffset: 0,
    })
    expect(c.querySelectorAll('rect')).toHaveLength(0)
    expect(c.querySelector('text')?.getAttribute('x')).toBe('4')
  })

  it('boxes each label to its whole row, with a separator between rows', () => {
    const rows = [{ name: 'a' }, { name: 'b' }, { name: 'c' }]
    const c = draw({ rows, rowHeight: 40, labelOffset: 0, backdrop: 'wash' })
    const w = rowLabelsBoxWidth(rows, 40)
    expect(c.querySelector('path')?.getAttribute('d')).toBe(
      [0, 40, 80].map(y => `M0 ${y}h${w}v40h${-w}z`).join(''),
    )
    const paths = [...c.querySelectorAll('path')].map(p => p.getAttribute('d'))
    expect(paths).toContain(`M0 40h${w}v1h${-w}zM0 80h${w}v1h${-w}z`)
    expect(c.querySelectorAll('rect')).toHaveLength(0)
  })

  it('draws no box without a backdrop, as the export beside its plot does', () => {
    const rows = [{ name: 'a' }, { name: 'b' }]
    const bare = draw({ rows, rowHeight: 40, labelOffset: 0 })
    expect(bare.querySelectorAll('path')).toHaveLength(0)
    expect(bare.querySelectorAll('text')).toHaveLength(2)
    const paper = draw({
      rows,
      rowHeight: 40,
      labelOffset: 0,
      backdrop: 'paper',
    })
    expect(paper.querySelectorAll('path')).toHaveLength(2)
    const wash = draw({
      rows,
      rowHeight: 40,
      labelOffset: 0,
      backdrop: 'wash',
    })
    expect(wash.querySelectorAll('path')).toHaveLength(3)
  })

  it('fills the label run with the color, and draws no text, below the text threshold', () => {
    const c = draw({
      rows: [{ name: 'a', label: 'Collie 1', rowColor: dog }],
      rowHeight: 0.32,
      labelOffset: 0,
    })
    expect(c.querySelectorAll('text')).toHaveLength(0)
    const rect = c.querySelector('rect')
    expect(rect?.getAttribute('fill')).toBe(dog)
    expect(rect?.dataset.testid).toBeUndefined()
    // the whole run, as wide as the label box, which is the stripe alone
    expect(rect?.getAttribute('width')).toBe('12')
    expect(rowLabelsBoxWidth([{ name: 'a', rowColor: dog }], 0.32)).toBe(12)
    // floored at a pixel so the mark survives; y stays exact
    expect(Number(rect?.getAttribute('height'))).toBe(1)
    expect(rect?.getAttribute('y')).toBe('0')
  })

  it('keeps a sub-pixel mark on its own row rather than shifting it', () => {
    const c = draw({
      rows: [{ name: 'a' }, { name: 'b' }, { name: 'c', rowColor: wolf }],
      rowHeight: 0.32,
      labelOffset: 0,
    })
    const rect = c.querySelector('rect')
    // third row: y = 2 * 0.32, exact, even though the rect is floored to 1px
    expect(Number(rect?.getAttribute('y'))).toBeCloseTo(0.64)
    expect(Number(rect?.getAttribute('height'))).toBe(1)
  })

  it('draws nothing below the threshold when no row carries a color', () => {
    const c = draw({
      rows: [{ name: 'a' }, { name: 'b' }],
      rowHeight: 0.32,
      labelOffset: 0,
    })
    expect(c.querySelectorAll('rect')).toHaveLength(0)
  })

  it('merges consecutive same-color rows into one rect spanning them', () => {
    const c = draw({
      rows: [
        { name: 'a', rowColor: dog },
        { name: 'b', rowColor: dog },
        { name: 'c', rowColor: dog },
        { name: 'd', rowColor: wolf },
      ],
      rowHeight: 2,
      labelOffset: 0,
    })
    const rects = [...c.querySelectorAll('rect')]
    expect(rects).toHaveLength(2)
    expect(rects[0]!.getAttribute('y')).toBe('0')
    expect(Number(rects[0]!.getAttribute('height'))).toBe(6)
    expect(rects[1]!.getAttribute('y')).toBe('6')
    expect(Number(rects[1]!.getAttribute('height'))).toBe(2)
  })

  it('does not bridge a run across an uncolored row', () => {
    const c = draw({
      rows: [
        { name: 'a', rowColor: dog },
        { name: 'b' },
        { name: 'c', rowColor: dog },
      ],
      rowHeight: 2,
      labelOffset: 0,
    })
    const rects = [...c.querySelectorAll('rect')]
    expect(rects).toHaveLength(2)
    expect(rects[0]!.getAttribute('y')).toBe('0')
    expect(rects[1]!.getAttribute('y')).toBe('4')
  })

  it('paints a rare mark last so a common run cannot bury it', () => {
    // one wolf row sandwiched in a long village-dog block: floored to a pixel,
    // whichever paints later wins the overlap, and it must be the single row
    const rows = [
      ...Array.from({ length: 20 }, (_, i) => ({
        name: `village${i}`,
        rowColor: dog,
      })),
      { name: 'wolf', rowColor: wolf },
      ...Array.from({ length: 20 }, (_, i) => ({
        name: `village${i + 20}`,
        rowColor: dog,
      })),
    ]
    const rects = [
      ...draw({ rows, rowHeight: 0.32, labelOffset: 0 }).querySelectorAll(
        'rect',
      ),
    ]
    expect(rects.at(-1)?.getAttribute('fill')).toBe(wolf)
  })

  it('culls swatch runs outside the available height', () => {
    const c = draw({
      rows: [
        { name: 'onscreen', rowColor: dog },
        { name: 'offscreen', rowColor: wolf },
      ],
      rowHeight: 4,
      labelOffset: 0,
      scrollTop: 0,
      // the second run starts at y=4, past this, so it is culled; a run starting
      // exactly on the bottom edge is kept, same as the text path
      availableHeight: 2,
    })
    expect(c.querySelectorAll('rect')).toHaveLength(1)
  })

  it('cuts a label past the cap with an ellipsis, whole in its title, and stops the strip at the cap', () => {
    const long = 'protein_coding_primary_transcript_variant_1'
    const rows = [{ name: 'a' }, { name: long }]
    const c = draw({ rows, rowHeight: 20, labelOffset: 0, backdrop: 'wash' })
    const texts = [...c.querySelectorAll('text')]
    expect(texts[0]?.textContent).toBe('a')
    expect(texts[0]?.querySelector('title')).toBeNull()
    expect(texts[1]?.querySelector('title')?.textContent).toBe(long)
    expect(texts[1]?.lastChild?.textContent).toMatch(/^protein_coding.*…$/)
    expect(rowLabelsBoxWidth(rows, 20)).toBe(ROW_LABEL_MAX_TEXT_WIDTH + 10)
    expect(c.querySelector('path')?.getAttribute('d')).toContain(
      `h${ROW_LABEL_MAX_TEXT_WIDTH + 10}`,
    )
  })
})

// `rows.annotations`: a column per annotation after the row color, each a
// row's color by name, 4 px wide at any row height.
describe('annotation columns', () => {
  const eur = '#4e79a7'
  const afr = '#f28e2c'
  const female = '#d95f02'
  const names = ['a', 'b', 'c', 'd', 'e']
  const plain = names.map(name => ({ name }))
  const colored = names.map(name => ({ name, rowColor: dog }))
  const population = new Map([
    ['a', eur],
    ['b', eur],
    ['d', eur],
    ['e', afr],
  ])
  const sex = new Map([
    ['a', female],
    ['b', female],
    ['c', female],
  ])
  const barsOf = (c: HTMLElement) =>
    [...c.querySelectorAll('[data-testid="row-annotation-bar"]')].map(bar => ({
      fill: bar.getAttribute('fill'),
      x: Number(bar.getAttribute('x')),
      y: Number(bar.getAttribute('y')),
      width: Number(bar.getAttribute('width')),
      height: Number(bar.getAttribute('height')),
    }))

  it('draws a column as one rect per run, a row with no value breaking the run', () => {
    const c = draw({
      rows: plain,
      rowHeight: 20,
      labelOffset: 0,
      annotations: [population],
    })
    expect(barsOf(c)).toEqual([
      { fill: eur, x: 0, y: 0, width: 12, height: 40 },
      { fill: eur, x: 0, y: 60, width: 12, height: 20 },
      { fill: afr, x: 0, y: 80, width: 12, height: 20 },
    ])
  })

  it('starts the columns past the row color, as wide as they are, and the text past the columns', () => {
    const textX = (c: HTMLElement) =>
      [...c.querySelectorAll('text')].map(t => t.getAttribute('x'))
    const one = draw({
      rows: plain,
      rowHeight: 20,
      labelOffset: 0,
      annotations: [population],
    })
    expect(new Set(textX(one))).toEqual(new Set(['16']))
    const two = draw({
      rows: colored,
      rowHeight: 20,
      labelOffset: 0,
      annotations: [population, sex],
    })
    expect(new Set(textX(two))).toEqual(new Set(['40']))
    expect(
      new Set(
        [...two.querySelectorAll('[data-testid="row-color-bar"]')].map(bar =>
          bar.getAttribute('width'),
        ),
      ),
    ).toEqual(new Set(['12']))
    expect(two.querySelectorAll('[data-testid="row-color-bar"]')).toHaveLength(
      5,
    )
    expect(barsOf(two).map(bar => [bar.fill, bar.x])).toEqual([
      [eur, 12],
      [eur, 12],
      [afr, 12],
      [female, 24],
    ])
  })

  it('widens the label box by 12px a column', () => {
    const bare = rowLabelsBoxWidth(plain, 20)
    expect(rowLabelsBoxWidth(plain, 20, undefined, [population])).toBe(
      bare + 12,
    )
    expect(rowLabelsBoxWidth(plain, 20, undefined, [population, sex])).toBe(
      bare + 24,
    )
  })

  it('culls a run outside the available height', () => {
    const c = draw({
      rows: plain,
      rowHeight: 20,
      labelOffset: 0,
      annotations: [population],
      availableHeight: 50,
    })
    expect(barsOf(c).map(bar => bar.y)).toEqual([0])
  })

  it('draws 12px columns after the 12px swatch below the text threshold', () => {
    const c = draw({
      rows: colored,
      rowHeight: 2,
      labelOffset: 0,
      annotations: [population, sex],
    })
    expect(c.querySelectorAll('text')).toHaveLength(0)
    const rects = [...c.querySelectorAll('rect')].map(rect => ({
      fill: rect.getAttribute('fill'),
      x: Number(rect.getAttribute('x')),
      width: Number(rect.getAttribute('width')),
      height: Number(rect.getAttribute('height')),
    }))
    expect(rects).toEqual([
      { fill: dog, x: 0, width: 12, height: 10 },
      { fill: female, x: 24, width: 12, height: 6 },
      { fill: eur, x: 12, width: 12, height: 4 },
      { fill: eur, x: 12, width: 12, height: 2 },
      { fill: afr, x: 12, width: 12, height: 2 },
    ])
    expect(rowLabelsBoxWidth(colored, 2, undefined, [population, sex])).toBe(36)
  })

  it('draws the columns alone below the text threshold where no row has a color', () => {
    const c = draw({
      rows: plain,
      rowHeight: 0.32,
      labelOffset: 0,
      annotations: [population, sex, population],
    })
    const bars = barsOf(c)
    expect(bars).toHaveLength(c.querySelectorAll('rect').length)
    expect(new Set(bars.map(bar => bar.x))).toEqual(new Set([0, 12, 24]))
    expect(Math.min(...bars.map(bar => bar.height))).toBe(1)
    expect(
      rowLabelsBoxWidth(plain, 0.32, undefined, [population, sex, population]),
    ).toBe(36)
    expect(rowLabelsBoxWidth(plain, 0.32, undefined, [population])).toBe(12)
  })

  it.each([20, 2])(
    'draws the same columns on screen and in the export at a %ipx row',
    rowHeight => {
      const screen = render(
        <RowLabelsOverlay
          sidebar={{
            showTree: false,
            hierarchy: undefined,
            treeAreaWidth: 0,
            rows: colored,
            rowHeight,
            annotations: [population, sex],
          }}
          width={400}
          height={200}
          testId="labels"
        />,
      ).getByTestId('labels')
      const exported = render(
        <svg>
          <SvgTreeSidebar
            sidebar={{
              showTree: false,
              hierarchy: undefined,
              rows: colored,
              rowHeight,
              treeAreaWidth: 0,
              annotations: [population, sex],
            }}
          />
        </svg>,
      ).container
      expect(barsOf(screen)).toHaveLength(4)
      expect(barsOf(exported)).toEqual(barsOf(screen))
    },
  )

  it('reserves the export gutter the columns take', () => {
    const sidebar = {
      showTree: false,
      hierarchy: undefined,
      rows: plain,
      rowHeight: 20,
      treeAreaWidth: 0,
    }
    expect(
      svgSidebarWidth({ ...sidebar, annotations: [population, sex] }),
    ).toBe(svgSidebarWidth(sidebar) + 24)
  })
})

// The screen and the export draw the same labels: `RowLabelsOverlay` on
// screen, `SvgTreeSidebar` in the export, both through `SvgRowLabels`.
describe('the label bar on screen and in the export', () => {
  const rows = [
    { name: 'a', rowColor: dog },
    { name: 'b' },
    { name: 'c', rowColor: wolf },
  ]

  function onScreen(rowHeight: number) {
    return render(
      <RowLabelsOverlay
        sidebar={{
          showTree: false,
          hierarchy: undefined,
          treeAreaWidth: 0,
          rows,
          rowHeight,
        }}
        width={400}
        height={200}
        testId="labels"
      />,
    ).getByTestId('labels')
  }

  function inExport(rowHeight: number) {
    return render(
      <svg>
        <SvgTreeSidebar
          sidebar={{
            showTree: false,
            hierarchy: undefined,
            rows,
            rowHeight,
            treeAreaWidth: 0,
          }}
          text={{ fontSize: 12, fontFamily: 'Arial' }}
        />
      </svg>,
    ).container
  }

  it.each([
    ['on screen', onScreen],
    ['in the export', inExport],
  ])('draws a 4px bar per colored row above the text threshold %s', (_, at) => {
    const bars = [...at(20).querySelectorAll('[data-testid="row-color-bar"]')]
    expect(bars.map(b => b.getAttribute('fill'))).toEqual([dog, wolf])
    expect(bars.map(b => b.getAttribute('width'))).toEqual(['4', '4'])
  })

  it.each([
    ['on screen', onScreen],
    ['in the export', inExport],
  ])('fills each colored run below the text threshold %s', (_, at) => {
    const el = at(2)
    expect(el.querySelectorAll('[data-testid="row-color-bar"]')).toHaveLength(0)
    expect(el.querySelectorAll('text')).toHaveLength(0)
    const runs = [...el.querySelectorAll('rect')]
    expect(runs.map(r => r.getAttribute('fill')).sort()).toEqual(
      [dog, wolf].sort(),
    )
    for (const run of runs) {
      expect(run.getAttribute('width')).toBe(String(rowLabelsBoxWidth(rows, 2)))
    }
  })
})

test('the export sidebar clips to the rows viewport, as the screen does', () => {
  const rows = ['a', 'b', 'c', 'd'].map(name => ({ name }))
  const { container } = render(
    <svg>
      <SvgTreeSidebar
        sidebar={{
          showTree: false,
          hierarchy: undefined,
          rows,
          rowHeight: 20,
          treeAreaWidth: 0,
        }}
        scrollTop={10}
        availableHeight={40}
        clipId="rows"
      />
    </svg>,
  )
  const clip = container.querySelector('clipPath rect')
  expect(clip?.getAttribute('y')).toBe('0')
  expect(clip?.getAttribute('height')).toBe('40')
  const clipped = container.querySelector('g[clip-path]')
  expect(clipped?.textContent).toContain('a')
})

// `rows.subtitle`: an attribute drawn after the label as quieter text, on
// screen through `RowLabelsOverlay` and in the export through
// `SvgTreeSidebar`.
describe('row subtitles', () => {
  const trio = [
    { name: 'HG02024' },
    { name: 'HG02025' },
    { name: 'HG02026' },
    { name: 'NA12878' },
  ]
  const subtitles = new Map([
    ['HG02024', 'daughter'],
    ['HG02025', 'mother'],
    ['HG02026', 'father'],
  ])
  const sidebar = {
    showTree: false,
    hierarchy: undefined,
    rows: trio,
    treeAreaWidth: 0,
  }
  const exportText = { fontSize: 12, fontFamily: 'Arial' }

  function onScreen(rowHeight: number) {
    return render(
      <RowLabelsOverlay
        sidebar={{
          showTree: false,
          hierarchy: undefined,
          treeAreaWidth: 0,
          rows: trio,
          rowHeight,
          subtitles,
        }}
        width={400}
        height={200}
        testId="labels"
      />,
    ).getByTestId('labels')
  }

  function inExport(rowHeight: number) {
    return render(
      <svg>
        <SvgTreeSidebar
          sidebar={{ ...sidebar, rowHeight, subtitles }}
          text={exportText}
        />
      </svg>,
    ).container
  }

  function subtitleSpans(el: Element) {
    return [...el.querySelectorAll('[data-testid="row-subtitle"]')]
  }

  function labelTexts(el: Element) {
    return [...el.querySelectorAll('text')]
  }

  function ownText(t: Element) {
    return [...t.childNodes]
      .filter(n => n.nodeType === Node.TEXT_NODE)
      .map(n => n.textContent)
      .join('')
  }

  it.each([
    ['on screen', onScreen],
    ['in the export', inExport],
  ])(
    "draws each row's subtitle in parentheses as a tspan a space after its name, smaller and a solid muted fill, %s",
    (_, at) => {
      const el = at(20)
      const labels = labelTexts(el)
      const subs = subtitleSpans(el)
      expect(labels.map(ownText)).toEqual([
        'HG02024 ',
        'HG02025 ',
        'HG02026 ',
        'NA12878',
      ])
      expect(subs.map(t => t.textContent)).toEqual([
        '(daughter)',
        '(mother)',
        '(father)',
      ])
      expect(subs.map(t => t.parentElement)).toEqual(labels.slice(0, 3))
      const label = labels[0]!
      const sub = subs[0]!
      expect(sub.tagName).toBe('tspan')
      expect(sub.getAttribute('x')).toBeNull()
      expect(sub.getAttribute('y')).toBeNull()
      expect(sub.getAttribute('dx')).toBeNull()
      expect(Number(sub.getAttribute('font-size'))).toBeLessThan(
        Number(label.getAttribute('font-size')),
      )
      expect(label.getAttribute('fill-opacity')).toBeNull()
      expect(sub.getAttribute('fill-opacity')).toBeNull()
      const grey = (t: Element) => {
        const fill = t.getAttribute('fill')!
        expect(fill).toMatch(/^#[\da-f]{6}$/)
        return Number.parseInt(fill.slice(1, 3), 16)
      }
      expect(grey(sub)).toBeGreaterThan(grey(label))
    },
  )

  it.each([
    ['on screen', onScreen],
    ['in the export', inExport],
  ])('draws no subtitle below the text threshold %s', (_, at) => {
    expect(subtitleSpans(at(2))).toHaveLength(0)
  })

  it('draws a subtitle a space after a custom label', () => {
    const c = draw({
      rows: [{ name: 'HG02024 HP1', label: 'Child hap1' }],
      rowHeight: 20,
      labelOffset: 0,
      subtitles: new Map([['HG02024 HP1', 'daughter']]),
    })
    const [text] = labelTexts(c)
    const sub = subtitleSpans(c)[0]!
    expect(ownText(text!)).toBe('Child hap1 ')
    expect(sub.previousSibling?.textContent).toBe(' ')
    expect(sub.textContent).toBe('(daughter)')
  })

  it('cuts a long label before its subtitle, the whole label in its title', () => {
    const long = 'protein_coding_primary_transcript_variant_1'
    const c = draw({
      rows: [{ name: long }],
      rowHeight: 20,
      labelOffset: 0,
      subtitles: new Map([
        [long, 'a subtitle long enough to need cutting too'],
      ]),
    })
    const [text] = labelTexts(c)
    const sub = subtitleSpans(c)[0]!
    expect(text!.firstChild?.nodeName).toBe('title')
    expect(text!.querySelector('title')?.textContent).toBe(long)
    expect(ownText(text!)).toMatch(/^protein_coding.*… $/)
    expect(text!.lastChild).toBe(sub)
    expect(sub.textContent).toMatch(/^\(a subtitle.*…$/)
  })

  it('widens the label box and the export gutter to hold the subtitles', () => {
    const plain = svgSidebarWidth({ ...sidebar, rowHeight: 20 }, exportText)
    const widened = svgSidebarWidth(
      { ...sidebar, rowHeight: 20, subtitles },
      exportText,
    )
    expect(widened).toBeGreaterThan(plain)
    expect(rowLabelsBoxWidth(trio, 20, exportText, [], subtitles)).toBe(widened)
    expect(rowLabelsBoxWidth(trio, 2, exportText, [], subtitles)).toBe(
      rowLabelsBoxWidth(trio, 2, exportText),
    )
  })
})

// A viewer that ignores `dominant-baseline` (ImageMagick's renderer among
// them) draws on the alphabetic baseline, so the labels resolve their own.
test("places each label's alphabetic baseline to centre its text in the row", () => {
  const c = draw({
    rows: [{ name: 'a' }, { name: 'b' }],
    rowHeight: 20,
    labelOffset: 0,
    subtitles: new Map([['a', 'mother']]),
  })
  const texts = [...c.querySelectorAll('text')]
  for (const t of c.querySelectorAll('text, tspan')) {
    expect(t.getAttribute('dominant-baseline')).toBeNull()
  }
  expect(texts[0]!.getAttribute('font-size')).toBe('12')
  expect(Number(texts[0]!.getAttribute('y'))).toBeCloseTo(10 + 12 * 0.34)
  expect(Number(texts[1]!.getAttribute('y'))).toBeCloseTo(30 + 12 * 0.34)
})
