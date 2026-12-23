import { measureText } from '@jbrowse/core/util/measureText'
import { DEFAULT_RULE_COLOR } from '@jbrowse/display-ui'
import { types } from '@jbrowse/mobx-state-tree'
import { render } from '@testing-library/react'

import { containingHost } from './foundationView.ts'
import {
  SvgLegend,
  SvgYAxis,
  renderDisplaySvg,
  svgLegendGutterWidth,
} from './renderDisplaySvg.tsx'

import type { LegendHost } from './legendHost.ts'
import type { LgvSvgBodyProps } from './renderDisplaySvg.tsx'
import type { YAxis } from '@jbrowse/display-ui'

// The shell is the one place the export's canvas geometry and terminal gating are
// decided, and both failures it prevents are invisible in a snapshot: painting at
// the on-screen `trackWidthPx` clips the rightmost 2px column (shipped once, in
// LinearMultiRowFeatureDisplay), and a body that runs under a terminal state
// re-detects the terminal from empty data. Only 3 of the 9 LGV displays have an
// export snapshot at all, so pinning the contract here covers the other six.

// `isViewModel` is duck-typed on `width` + `setWidth`, so this is all
// `getContainingView` needs to resolve the display's parent.
const TestView = types
  .model('TestView', {
    display: types.model('TestDisplay', {
      id: types.optional(types.string, 'test-display'),
      height: types.optional(types.number, 100),
      svgReady: types.optional(types.boolean, true),
      regionTooLarge: types.optional(types.boolean, false),
      hasError: types.optional(types.boolean, false),
    }),
  })
  .volatile(() => ({
    width: 808,
    // the on-screen render width every display puts in `renderState`: the
    // viewport minus the 2px track outline the export never draws
    trackWidthPx: 806,
    offsetPx: 0,
    visibleBlocks: [] as { screenEndPx: number }[],
  }))
  .actions(self => ({
    setWidth(n: number) {
      self.width = n
    },
    setOffsetPx(n: number) {
      self.offsetPx = n
    },
  }))

type TestDisplayModel = ReturnType<typeof TestView.create>['display'] & {
  error: unknown
}

function makeDisplay(snap: { regionTooLarge?: boolean; hasError?: boolean }) {
  const view = TestView.create({ display: { ...snap } })
  // `error` is `unknown` on SvgExportable; MST can't hold that, so derive it
  // from the boolean the model does store.
  return Object.create(view.display, {
    error: { value: snap.hasError ? new Error('boom') : undefined },
  }) as TestDisplayModel
}

async function renderShell(
  model: TestDisplayModel,
  seen: LgvSvgBodyProps<TestDisplayModel>[],
  opts?: { plotOnly?: boolean },
) {
  function Body(props: LgvSvgBodyProps<TestDisplayModel>) {
    seen.push(props)
    return <g data-testid="body" />
  }
  const node = await renderDisplaySvg(model, opts, Body)
  const view = containingHost(model)
  return render(
    <svg>
      {node}
      <SvgYAxis model={model} view={view} width={view.width} />
    </svg>,
  )
}

test('hands the body view.width, never the outline-adjusted trackWidthPx', async () => {
  const seen: LgvSvgBodyProps<TestDisplayModel>[] = []
  const { getByTestId } = await renderShell(makeDisplay({}), seen)

  expect(getByTestId('body')).toBeTruthy()
  expect(seen).toHaveLength(1)
  expect(seen[0]!.canvasWidth).toBe(808)
  expect(seen[0]!.canvasWidth).not.toBe(seen[0]!.view.trackWidthPx)
  expect(seen[0]!.height).toBe(100)
})

// A ring samples the display's canvas alone, so everything the screen draws
// over that canvas stays out of a plot-only export — the body's overlays too,
// not only the shell's axis and legend.
test('tells the body to leave its overlays out of a plot-only export', async () => {
  const seen: LgvSvgBodyProps<TestDisplayModel>[] = []
  await renderShell(makeDisplay({}), seen)
  await renderShell(makeDisplay({}), seen, { plotOnly: true })
  expect(seen.map(p => p.overlays)).toEqual([true, false])
})

test('does not run the body under the region-too-large terminal', async () => {
  const seen: LgvSvgBodyProps<TestDisplayModel>[] = []
  const { queryByTestId } = await renderShell(
    makeDisplay({ regionTooLarge: true }),
    seen,
  )

  expect(seen).toHaveLength(0)
  expect(queryByTestId('body')).toBeNull()
})

// The error terminal is the one the shell refuses to draw: a figure is a
// standalone artifact, so a track whose data wouldn't load fails the export
// rather than exporting a labeled box in the space that track was going to fill.
test('fails the export on the error terminal instead of drawing it', async () => {
  const seen: LgvSvgBodyProps<TestDisplayModel>[] = []
  await expect(
    renderShell(makeDisplay({ hasError: true }), seen),
  ).rejects.toThrow('Cannot export: Error: boom')

  expect(seen).toHaveLength(0)
})

// The guide lines the shell draws with the plot and the axis the exporting view
// draws over its separators, off the ticks a display's mixin derived, and
// nothing for a host whose scale is unset.
describe('the y axis', () => {
  const ticks = {
    items: [
      { value: 0, y: 95 },
      { value: 10, y: 5 },
    ],
    yTop: 5,
    yBottom: 95,
  }
  const scale = (over: Partial<YAxis> = {}): YAxis => ({
    domain: [0, 10],
    scaleType: 'linear',
    height: 100,
    ticks,
    ...over,
  })
  function axisHost(axes: YAxis[], { offsetPx = 0 } = {}) {
    const view = TestView.create({ display: {} })
    view.setOffsetPx(offsetPx)
    return Object.create(view.display, {
      error: { value: undefined },
      axes: { value: axes },
      canvasWidthPx: { value: 806 },
    }) as TestDisplayModel
  }
  // a haloed label is a stroke copy with no fill under the label itself
  const labelTexts = (container: HTMLElement) => [
    ...container.querySelectorAll('text:not([fill="none"])'),
  ]
  const labelsOf = (container: HTMLElement) =>
    labelTexts(container).map(t => t.textContent)
  // Absolute x of each tick label: `YScaleBar` grows its labels away from the
  // spine, so the local x is signed and only the enclosing translates make it
  // absolute.
  function labelXs(container: HTMLElement) {
    return labelTexts(container).map(t => {
      let x = Number(t.getAttribute('x'))
      for (
        let node = t.parentElement;
        node && node !== container;
        node = node.parentElement
      ) {
        const dx = /translate\((-?[\d.]+)/.exec(
          node.getAttribute('transform') ?? '',
        )?.[1]
        x += Number(dx ?? 0)
      }
      return x
    })
  }

  test('a declared scale places the axis in the margin at the content edge, with hatches when shown', async () => {
    const { container } = await renderShell(
      axisHost([scale({ grid: true })]),
      [],
    )
    expect(labelsOf(container)).toEqual(['0', '10'])
    expect(container.querySelectorAll('line').length).toBeGreaterThanOrEqual(4)
    for (const x of labelXs(container)) {
      expect(x).toBeLessThan(0)
      expect(x).toBeGreaterThan(-50)
    }
  })

  test('no declared scale draws no axis', async () => {
    const { container } = await renderShell(axisHost([]), [])
    expect(container.querySelectorAll('text')).toHaveLength(0)
    expect(container.querySelectorAll('line')).toHaveLength(0)
  })

  // The coverage band's grid stays off the read cloud's TLEN band below it.
  test("a scale's grid hatches only its own bands", async () => {
    const lines = async (gridA: boolean, gridB: boolean) =>
      (
        await renderShell(
          axisHost([
            scale({ grid: gridA }),
            scale({ grid: gridB, bandTops: [100] }),
          ]),
          [],
        )
      ).container.querySelectorAll('line').length
    const none = await lines(false, false)
    const one = await lines(true, false)
    expect(one).toBeGreaterThan(none)
    expect(await lines(true, true)).toBeGreaterThan(one)
  })

  // Scrolled before the genome start, the content edge moves right and the
  // axis follows it.
  test('follows the content edge when scrolled before the genome start', async () => {
    const at0 = labelXs((await renderShell(axisHost([scale()]), [])).container)
    const at30 = labelXs(
      (await renderShell(axisHost([scale()], { offsetPx: -30 }), [])).container,
    )
    expect(at30[0]! - at0[0]!).toBe(30)
  })

  // A grouped alignments track draws its coverage axis on the right so it
  // clears the group label chips at the left edge: past the midpoint, and
  // still inside the image.
  test('a right-side scale sits inside the right edge, clear of the left', async () => {
    const { container } = await renderShell(
      axisHost([scale({ side: 'right' })]),
      [],
    )
    const xs = labelXs(container)
    expect(xs.length).toBeGreaterThan(0)
    for (const x of xs) {
      expect(x).toBeGreaterThan(806 / 2)
      expect(x).toBeLessThanOrEqual(806)
    }
  })

  test('two right-side scales on the same rows stand side by side', async () => {
    const xs = labelXs(
      (
        await renderShell(
          axisHost([scale({ side: 'right' }), scale({ side: 'right' })]),
          [],
        )
      ).container,
    )
    expect(xs).toHaveLength(4)
    expect(xs[0]! - xs[2]!).toBe(50)
  })

  // The export parks the dendrogram and labels in the margin past the axis
  // strip, so a scale's on-screen `left` neither moves its gutter off the plot
  // nor turns its spine: the spine stays on the plot's edge and the numbers
  // grow left of it, as a scale with no panel draws them.
  test('a scale with a panel at the left draws the axis a scale without one does', async () => {
    const drawn = async (left?: number) => {
      const { container } = await renderShell(axisHost([scale({ left })]), [])
      return {
        xs: labelXs(container),
        anchor: container
          .querySelector('text[text-anchor]')
          ?.getAttribute('text-anchor'),
      }
    }
    const withPanel = await drawn(40)
    expect(withPanel).toEqual(await drawn())
    expect(withPanel.anchor).toBe('end')
  })

  test('a scale ruling several bands gets an axis per band', async () => {
    const { container } = await renderShell(
      axisHost([scale({ height: 40, bandTops: [0, 60] })]),
      [],
    )
    expect(labelsOf(container)).toEqual(['0', '10', '0', '10'])
    expect(
      [...container.querySelectorAll('g[transform]')]
        .map(g => g.getAttribute('transform'))
        .filter(t => t?.startsWith('translate(-50')),
    ).toEqual(['translate(-50 0)', 'translate(-50 60)'])
  })

  // Both ends of the caption come off the scale's own domain, so a log-scaled
  // coverage band floored at one read reads "[1, …]" and says it is log.
  test('a scale too short for an axis is captioned at the top-right', async () => {
    const { container } = await renderShell(
      axisHost([scale({ domain: [1, 128], scaleType: 'log', height: 20 })]),
      [],
    )
    expect(labelsOf(container)).toEqual(['[1, 128] (log)'])
    const x = Number(container.querySelector('text')?.getAttribute('x'))
    expect(x).toBeGreaterThan(806 / 2)
    expect(x).toBeLessThanOrEqual(806)
  })

  test('a scale with a caption names its axis beside it', async () => {
    const { container } = await renderShell(
      axisHost([scale({ side: 'right', caption: 'TLEN' })]),
      [],
    )
    expect(labelsOf(container)).toEqual(['0', '10', 'TLEN'])
  })

  // The bands' centre is the display's bottom edge here, so the caption rises
  // until it is whole inside the display
  test('a scale ruling several bands is captioned once, beside the bands', async () => {
    const { container } = await renderShell(
      axisHost([scale({ height: 100, bandTops: [0, 100], caption: 'TLEN' })]),
      [],
    )
    const captions = labelTexts(container).filter(t => t.textContent === 'TLEN')
    expect(captions).toHaveLength(1)
    expect(Number(captions[0]!.getAttribute('y'))).toBe(
      100 - measureText('TLEN', 10) / 2,
    )
  })

  test('a scale too short for an axis leads its domain caption with its own', async () => {
    const { container } = await renderShell(
      axisHost([scale({ height: 20, caption: 'score' })]),
      [],
    )
    expect(labelsOf(container)).toEqual(['score [0, 10]'])
  })

  test("a scale's rules are ruled across every band, and only its own", async () => {
    const { container } = await renderShell(
      axisHost([
        scale({
          height: 40,
          bandTops: [0, 60],
          ruleMarks: [{ value: 5, y: 20, label: 'cut' }],
        }),
        scale({ height: 40, bandTops: [120] }),
      ]),
      [],
    )
    const rules = [...container.querySelectorAll('line')].filter(
      line => line.getAttribute('stroke') === DEFAULT_RULE_COLOR,
    )
    expect(rules.map(rule => rule.getAttribute('y1'))).toEqual(['20', '80'])
    expect(labelsOf(container).filter(t => t === 'cut')).toHaveLength(2)
  })
})

// The exporting view places the key beside the plot, so a display's own export
// never carries it over its data.
test('the shell draws no key, even for a display with one', async () => {
  const model = Object.create(makeDisplay({}), {
    showLegend: { value: true },
    legendSpec: {
      value: {
        sections: [{ id: 'a', items: [{ label: 'a', color: 'red' }] }],
      },
    },
    setShowLegend: { value: () => {} },
  }) as TestDisplayModel
  const { container } = await renderShell(model, [])
  expect(container.querySelector('[data-testid="color-legend"]')).toBeNull()
})

describe('SvgLegend', () => {
  function host(
    showLegend: boolean,
    labels: string[],
    showLegendInExport?: boolean,
  ) {
    return {
      id: 'host',
      showLegend,
      showLegendInExport,
      legendSpec: {
        sections: [
          {
            id: 'a',
            items: labels.map(label => ({ label, color: 'red' })),
          },
        ],
      },
      setShowLegend() {},
      dismissLegendSection() {},
    } as unknown as LegendHost
  }

  test('draws beside the plot, from its top', () => {
    const { container } = render(
      <svg>
        <SvgLegend model={host(true, ['a'])} width={800} height={200} />
      </svg>,
    )
    expect(
      container
        .querySelector('[data-testid="color-legend"]')
        ?.getAttribute('transform'),
    ).toBe('translate(810 0)')
  })

  test('a hidden legend draws nothing and reserves no gutter', () => {
    const model = host(false, ['a'])
    const { container } = render(
      <svg>
        <SvgLegend model={model} width={800} height={200} />
      </svg>,
    )
    expect(container.querySelector('[data-testid="color-legend"]')).toBeNull()
    expect(svgLegendGutterWidth(model, undefined, 200, undefined)).toBe(0)
  })

  test('a key off on screen but on for an export is drawn, and the reverse is not', () => {
    const shown = host(false, ['a'], true)
    const { container } = render(
      <svg>
        <SvgLegend model={shown} width={800} height={200} />
      </svg>,
    )
    expect(
      container.querySelector('[data-testid="color-legend"]'),
    ).not.toBeNull()
    expect(
      svgLegendGutterWidth(shown, undefined, 200, undefined),
    ).toBeGreaterThan(0)
    expect(
      svgLegendGutterWidth(host(true, ['a'], false), undefined, 200, undefined),
    ).toBe(0)
  })

  test('a model with no key reserves no gutter', () => {
    expect(
      svgLegendGutterWidth(host(true, []), undefined, 200, undefined),
    ).toBe(0)
    expect(
      svgLegendGutterWidth({ id: 'plain' }, undefined, 200, undefined),
    ).toBe(0)
  })

  test('the gutter is as wide as the key it holds, and a cut key is narrower', () => {
    const labels = ['a', 'b', 'a much longer label than the rest']
    const whole = svgLegendGutterWidth(
      host(true, labels),
      undefined,
      200,
      undefined,
    )
    const short = svgLegendGutterWidth(
      host(true, ['a']),
      undefined,
      200,
      undefined,
    )
    const cut = svgLegendGutterWidth(
      host(true, labels),
      undefined,
      28,
      undefined,
    )
    expect(whole).toBeGreaterThan(short)
    expect(cut).toBeLessThan(whole)
    expect(short).toBeGreaterThan(10)
  })
})

describe('the sidebar gutter', () => {
  function withSidebar(width: number) {
    return Object.create(makeDisplay({}), {
      svgSidebarWidth: { value: () => width },
    }) as TestDisplayModel
  }

  function clipRect(container: HTMLElement) {
    return container.querySelector('clipPath rect')
  }

  test('widens the display clip leftwards by the sidebar the display reports', async () => {
    const model = withSidebar(60)
    const { container } = await renderShell(model, [])
    expect(clipRect(container)?.getAttribute('x')).toBe('-60')
    expect(clipRect(container)?.getAttribute('width')).toBe('868')
  })

  test('leaves the clip alone under plotOnly, which draws no sidebar', async () => {
    const model = withSidebar(60)
    const { container } = await renderShell(model, [], { plotOnly: true })
    expect(clipRect(container)?.getAttribute('x')).toBe('0')
  })
})
