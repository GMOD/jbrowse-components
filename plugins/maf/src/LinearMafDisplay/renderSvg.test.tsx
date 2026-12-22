import { createJBrowseTheme } from '@jbrowse/core/ui'
import { PaletteProvider } from '@jbrowse/core/ui/PaletteContext'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import {
  SvgLegend,
  exportedHeight,
} from '@jbrowse/display-kit/renderDisplaySvg'
import { ThemeProvider } from '@mui/material'
import { renderToString } from 'react-dom/server'

import { getCodonColors } from '../LinearMafRenderer/util.ts'
import { renderSvg } from './renderSvg.tsx'
import { createMafTestEnvironment } from './testEnv.ts'

import type { Region } from '@jbrowse/core/util'
import type React from 'react'

// The export waits on the fetch reaching a terminal state, and this harness
// never fetches.
jest.mock('@jbrowse/core/svg/svgReady', () => ({
  ...jest.requireActual('@jbrowse/core/svg/svgReady'),
  awaitSvgReady: () => Promise.resolve(),
}))

function draw(result: React.ReactNode) {
  return renderToString(
    <ThemeProvider theme={createJBrowseTheme()}>
      <svg>{result as React.ReactElement}</svg>
    </ThemeProvider>,
  )
}

// The exporting view draws the key beside the display, through this component
function drawKey(display: ReturnType<typeof clusteredDisplay>['display']) {
  return draw(<SvgLegend model={display} width={800} height={display.height} />)
}

function clusteredDisplay() {
  const { display, view } = createMafTestEnvironment().createDisplay()
  view.zoomTo(1)
  display.setSamples({
    samples: [
      { name: 'hg38', label: 'hg38' },
      { name: 'mm10', label: 'mm10' },
    ],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  display.setRowOrder([...display.drawnRows], {
    tree: '(hg38:1,mm10:1);',
    provenance: {
      regions: [{ refName: 'ctgA', start: 0, end: 1000 }],
    },
  })
  return { display, view }
}

// The row painters cull by row, so a partly scrolled top row starts above the
// rows box. The screen's canvas edge clips it; a vector export needs a clip of
// its own or the row's letters land on the bands above.
test('the rows layer is clipped to the rows box', async () => {
  const { display } = clusteredDisplay()
  const svg = draw(await renderSvg(display, {}))
  const clip =
    /<clipPath id="(maf-rows-[^"]+)"><rect[^>]*height="([^"]+)"/.exec(svg)
  expect(clip).not.toBeNull()
  expect(Number(clip![2])).toBe(display.rowsHeight)
  expect(svg).toContain(`clip-path="url(#${clip![1]})"`)
})

// The key is the only decoder an exported figure ships with, and dismissing it
// on screen used to leave it in the figure: maf was the one row display with no
// `legend.show` at all.
test('a dismissed color key stays out of the export', async () => {
  const { display, view } = clusteredDisplay()
  display.colorByField('identity')
  // the identity plots swap themselves out for the bases at base level
  view.zoomTo(100)
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
  expect(display.colorScales.length).toBeGreaterThan(0)
  expect(drawKey(display)).toContain('color-legend')
  display.setShowLegend(false)
  expect(drawKey(display)).not.toContain('color-legend')
})

// A score-0 summary bar is the match color at alpha 64/255.
const SUMMARY_FILL_OPACITY = `fill-opacity="${64 / 255}"`

function summaryTierDisplay() {
  const { display, view } = createMafTestEnvironment({
    summaryAdapter: { type: 'BigBedAdapter' },
  }).createDisplay()
  display.setSamples({
    samples: [
      { name: 'hg38', label: 'hg38' },
      { name: 'mm10', label: 'mm10' },
    ],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  const summary = (src: string, start: number, end: number) => ({
    refName: 'ctgA',
    start,
    end,
    src,
    score: 0,
  })
  view.zoomTo(100)
  display.setCoarseTier(
    [
      {
        displayedRegionIndex: 0,
        payload: {
          data: [
            summary('hg38', 1000, 3000),
            summary('mm10', 1000, 3000),
            summary('hg38', 9_000_000, 9_000_100),
          ],
          frames: undefined,
        },
      },
    ],
    {
      regions: view.displayedRegions.map(
        (region: Region, displayedRegionIndex: number) => ({
          region,
          displayedRegionIndex,
        }),
      ),
      key: display.coarseTierIssueKey,
    },
  )
  expect(display.coarseTierActive).toBe(true)
  return display
}

const count = (svg: string, s: string) => svg.split(s).length - 1

// A plot-only export is the display's canvas alone, which draws the summary
// bars; and a vector layer writes a rect for every fill a clip hides, so the
// export culls what no block shows.
test('an export draws the summary bars on screen, plot-only or not', async () => {
  const display = summaryTierDisplay()
  expect(count(draw(await renderSvg(display, {})), SUMMARY_FILL_OPACITY)).toBe(
    2,
  )
  expect(
    count(
      draw(await renderSvg(display, { plotOnly: true })),
      SUMMARY_FILL_OPACITY,
    ),
  ).toBe(2)
})

// The export's theme need not be the session's, so the rows re-encode in the
// palette the export draws with rather than reading the screen's channels.
test('the rows paint in the export palette, not the session one', async () => {
  const display = summaryTierDisplay()
  const fills = async (mode: 'light' | 'dark') =>
    new Set(
      renderToString(
        <PaletteProvider palette={resolvePalette({ mode })}>
          <svg>
            {
              (await renderSvg(display, {
                plotOnly: true,
              })) as React.ReactElement
            }
          </svg>
        </PaletteProvider>,
      ).match(/fill="[^"]+" fill-opacity="[^"]+"/g),
    )
  const light = await fills('light')
  const dark = await fills('dark')
  expect(light.size).toBeGreaterThan(0)
  expect([...dark].some(f => light.has(f))).toBe(false)
})

// The codon key's swatches are the theme's, so the exported key follows the
// export's theme, as the cells it keys do.
test('the exported key is in the export palette', async () => {
  const { display, view } = createMafTestEnvironment({
    framesAdapter: { type: 'BigBedAdapter' },
  }).createDisplay()
  view.zoomTo(0.5)
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
  display.setBasesField('codon')
  display.setShowLegend(true)
  expect(display.rowPlan.bases).toBe('codon')
  const legend = async (mode: 'light' | 'dark') => {
    const palette = resolvePalette({ mode })
    const svg = renderToString(
      <PaletteProvider palette={palette}>
        <svg>
          <SvgLegend model={display} width={800} height={display.height} />
        </svg>
      </PaletteProvider>,
    )
    return { svg, stop: getCodonColors(palette).fill.stop }
  }
  const light = await legend('light')
  const dark = await legend('dark')
  expect(light.stop).not.toBe(dark.stop)
  expect(dark.svg).toContain('Codon change')
  expect(dark.svg).toContain(dark.stop)
  expect(dark.svg).not.toContain(light.stop)
})

// The "Showing N of M rows" chip is a screen control the export leaves out,
// so the rows sit flush under the bands rather than a blank line below them.
test('a narrowed export leaves out the focus chip line under the bands', async () => {
  const { display, view } = createMafTestEnvironment().createDisplay()
  view.zoomTo(1)
  display.setSamples({
    samples: ['hg38', 'mm10', 'panTro'].map(name => ({ name, label: name })),
    treeNewick: undefined,
    samplesCanonical: true,
  })
  display.setRowFocus(['hg38', 'mm10'])
  const line = display.rowFocusLineHeight
  expect(line).toBeGreaterThan(0)
  const svg = draw(await renderSvg(display, {}))
  expect(svg).toContain(`translate(0, ${display.topBands.rects.coverage.top})`)
  expect(svg).toContain(`translate(0, ${display.rowsTopOffset - line})`)
  expect(svg).not.toContain(`translate(0, ${display.rowsTopOffset})`)
  expect(exportedHeight(display)).toBe(display.height - line)
})

describe('rows.annotations and rows.subtitle over the species attributes', () => {
  function speciesDisplay(rows: Record<string, unknown>) {
    const { display, view } = createMafTestEnvironment({
      displayConfig: { rows },
    }).createDisplay()
    view.zoomTo(1)
    view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
    display.setSamples({
      samples: [
        { name: 'ce11', label: 'ce11', clade: 'V', lifestyle: 'free-living' },
        {
          name: 'bruMal2',
          label: 'bruMal2',
          clade: 'III',
          lifestyle: 'animal',
        },
        { name: 'melInc2', label: 'melInc2', clade: 'IV' },
      ],
      treeNewick: undefined,
      samplesCanonical: true,
    })
    return display
  }

  async function exported(display: ReturnType<typeof speciesDisplay>) {
    const root = document.createElement('div')
    root.innerHTML = draw(await renderSvg(display, {}))
    const all = (id: string) =>
      [...root.querySelectorAll<SVGElement>('[data-testid]')].filter(
        element => element.dataset.testid === id,
      )
    return { root, all }
  }

  test('export a column each, labelled above rows that start lower and keyed, and the subtitles', async () => {
    const plain = speciesDisplay({})
    const display = speciesDisplay({
      annotations: ['clade', 'lifestyle'],
      subtitle: 'clade',
    })
    const { root, all } = await exported(display)
    const barsAt = (x: string) =>
      all('row-annotation-bar').filter(bar => bar.getAttribute('x') === x)
    expect(barsAt('0')).toHaveLength(3)
    expect(barsAt('12')).toHaveLength(2)
    expect(all('row-column-label').map(label => label.textContent)).toEqual([
      'Clade',
      'Lifestyle',
    ])
    expect(root.textContent).toContain('(III)')
    expect(display.rowsTopOffset).toBe(plain.rowsTopOffset + 24)
    expect(display.height).toBe(plain.height)
    expect(root.innerHTML).toContain(`translate(0, ${display.rowsTopOffset})`)
    const key = drawKey(display)
    expect(key).toContain('Clade')
    expect(key).toContain('free-living')
  })

  test('draw no column, label line or key while the alignments are hidden', async () => {
    const display = speciesDisplay({ annotations: ['clade', 'lifestyle'] })
    display.setShowAlignments(false)
    const { all } = await exported(display)
    expect(all('row-column-label')).toEqual([])
    expect(display.rowsLeadHeight).toBe(0)
    expect(display.rowColorScales).toEqual([])
  })
})
