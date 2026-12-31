import { setConf } from '@jbrowse/core/configuration'
import { SvgThemeProviders } from '@jbrowse/core/svg/SvgThemeProviders'
import { SimpleFeature, getSession } from '@jbrowse/core/util'
import { withFreshSvgClipIds } from '@jbrowse/core/util/SvgCanvas'
import {
  SvgLegend,
  exportedHeight,
} from '@jbrowse/display-kit/renderDisplaySvg'
import { renderViewTracks } from '@jbrowse/plugin-linear-genome-view'
import { sharedBackendKey } from '@jbrowse/render-core/sharedBackendKey'
import { bandGroundColor, bandInk, bandPalette } from '@jbrowse/synteny-core'
import { render } from '@testing-library/react'
import { autorun, when } from 'mobx'
import { renderToString } from 'react-dom/server'

import { BANDS_KEY } from './multiwayGeometry.ts'
import { exportCells } from './renderSvg.tsx'
import { REPEAT_NOTICE } from './repeatNotice.ts'
import {
  createDisplay,
  createDisplayWithSession,
  indelRecords,
  repeatNoticeDisplay,
} from './testEnv.ts'

test('the SVG export carries no hover and no selection; the chrome ink does', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(
    ['g1', 'g2'].map(
      (name, i) =>
        new SimpleFeature({
          uniqueId: name,
          name,
          refName: 'ctgA',
          start: 100 + 300 * i,
          end: 200 + 300 * i,
          strand: 1,
          mate: {
            assemblyName: 'volvox_random',
            refName: 'ctgB',
            start: 100 + 300 * i,
            end: 200 + 300 * i,
          },
        }),
    ),
  )
  await when(() => display.svgReady, { timeout: 5000 })
  const exported = async () => {
    const node = await display.renderSvg()
    return withFreshSvgClipIds(() => renderToString(<svg>{node}</svg>))
  }
  const quiet = await exported()
  expect(display.hoverInk).toEqual([])
  expect(display.selectionInk).toEqual([])

  const target = display.ribbonGeometry.targets.find(t => t.groupKey === 'g1')!
  display.setHoverTarget({
    label: target.label,
    feature: target.feature,
    groupKey: 'g1',
    trackId: 'multiway_track',
  })
  expect(display.renderState.hoveredFeatureId).toBeGreaterThan(0)
  const boxes = display.laneStack.lanes.map(lane => ({
    left: 100,
    top: lane.glyphTop,
    width: 100,
    height: display.laneStack.glyphHeight,
  }))
  expect(display.hoverInk).toEqual(boxes)
  expect(await exported()).toBe(quiet)

  display.setHoverTarget(undefined)
  getSession(display).setSelection(
    target.feature,
    display.parentTrack.configuration.trackId,
  )
  expect(display.selectionInk).toEqual(boxes)
  expect(await exported()).toBe(quiet)
})

// A pan that moves no block key translates the stack instead of laying it out.
test('the export prints gene names where the panned glyphs are', async () => {
  const display = createDisplay()
  const view = display.lgv
  view.setNewView(0.5, 100)
  view.settleCoarseBlocks()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setShowLegend(false)
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'r1',
      name: 'galF',
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 200,
        name: 'galF_mate',
      },
    }),
  ])
  await when(() => display.rowFrames.get('volvox_random') !== undefined, {
    timeout: 5000,
  })
  await when(() => display.svgReady, { timeout: 5000 })
  const exported = async () => {
    const node = await display.renderSvg()
    return withFreshSvgClipIds(() => renderToString(<svg>{node}</svg>))
  }
  const labelX = (svg: string) =>
    Number(/<text[^>]* x="([^"]*)"[^>]*>galF_mate</.exec(svg)?.[1])
  const before = labelX(await exported())

  view.horizontalScroll(-30)
  expect(display.viewMap.offset).toBe(30)
  await when(() => display.svgReady, { timeout: 5000 })
  expect(labelX(await exported()) - before).toBe(30)
})

// The lanes fill the view's width, so a key drawn over them hides the right
// end of every lane: the view's export sets it beside the plot, in a gutter it
// widens the canvas by.
test('the view export carries the color key beside the lanes', async () => {
  const display = createDisplay()
  setConf(display, ['encoding', 'color'], {
    value: "jexl:randomColor(get(feature,'name'))",
  })
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(
    ['galF', 'wzzB'].map(
      (name, i) =>
        new SimpleFeature({
          uniqueId: name,
          name,
          refName: 'ctgA',
          start: 100 + 300 * i,
          end: 200 + 300 * i,
          strand: 1,
          mate: {
            assemblyName: 'volvox_random',
            refName: 'ctgB',
            start: 100 + 300 * i,
            end: 200 + 300 * i,
          },
        }),
    ),
  )
  await when(() => display.svgReady, { timeout: 5000 })
  const view = display.lgv
  const gutter = async () =>
    (
      await renderViewTracks({
        view,
        opts: {},
        theme: undefined,
        textHeight: 20,
        trackLabels: 'offset',
      })
    ).legendWidth

  expect(renderToString(<svg>{await display.renderSvg()}</svg>)).not.toContain(
    'color-legend',
  )
  expect(await gutter()).toBeGreaterThan(0)
  const key = render(
    <svg>
      <SvgLegend model={display} width={view.width} height={display.height} />
    </svg>,
  ).getByTestId('color-legend')
  expect(key.textContent).toContain('galF')
  expect(key.textContent).toContain('wzzB')
  expect(key.getAttribute('transform')).toBe(`translate(${view.width + 10} 0)`)

  display.setShowLegend(false)
  expect(await gutter()).toBe(0)
})

test('the export prints the lane names, and none with names off', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'r1',
      name: 'galF',
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 200,
        name: 'galF_mate',
      },
    }),
  ])
  await when(() => display.svgReady, { timeout: 5000 })
  display.setShowLegend(false)
  const svg = renderToString(<svg>{await display.renderSvg()}</svg>)
  expect(svg).toContain('>galF<')
  expect(svg).toContain('>galF_mate<')

  display.setShowGeneLabels(false)
  expect(renderToString(<svg>{await display.renderSvg()}</svg>)).not.toContain(
    'galF_mate',
  )
})

test('the export backs a name on the gene row, as the screen does', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  await when(() => display.svgReady, { timeout: 5000 })
  const chips = async () =>
    renderToString(<svg>{await display.renderSvg()}</svg>).split(
      'multiway-lane-inline-chip',
    ).length - 1
  expect(await chips()).toBe(0)
  display.setInlineLaneNames(true)
  expect(await chips()).toBeGreaterThanOrEqual(display.laneStack.lanes.length)
})

test('the export badges each lane a source reads against its anchor', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'r1',
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 200,
      },
    }),
  ])
  await when(() => display.svgReady, { timeout: 5000 })
  const exported = async () =>
    renderToString(<svg>{await display.renderSvg()}</svg>)
  expect(await exported()).not.toContain('vs volvox')

  display.setAdapterHeader({
    adapterConfig: display.adapterConfig,
    value: { anchorAssemblyName: 'volvox' },
  })
  expect(await exported()).toContain('>vs volvox<')
})

test('the export draws lane headers and names in band ink over a band-ground halo, in a dark theme too, inheriting the export font', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'r1',
      name: 'galF',
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 200,
        name: 'galF_mate',
      },
    }),
  ])
  await when(() => display.svgReady, { timeout: 5000 })
  display.setShowLegend(false)
  const node = await display.renderSvg()
  const svg = renderToString(
    <SvgThemeProviders theme={{ palette: { mode: 'dark' } }}>
      <svg>{node}</svg>
    </SvgThemeProviders>,
  )
  const drawn = (text: string) =>
    [...svg.matchAll(/<text([^>]*)>([^<]*)<\/text>/g)]
      .filter(([, , body]) => body!.startsWith(text))
      .map(([, attrs]) => ({
        stroke: /stroke="([^"]*)"/.exec(attrs!)?.[1],
        fill: /fill="([^"]*)"/.exec(attrs!)?.[1],
        font: /font-family="([^"]*)"/.exec(attrs!)?.[1],
      }))
  for (const text of ['volvox_random', 'galF_mate']) {
    expect(drawn(text)).toEqual([
      { stroke: bandGroundColor(), fill: 'none', font: undefined },
      { stroke: undefined, fill: bandInk().text, font: undefined },
    ])
  }
})

test('the export draws each lane color as a bar before its label, in both placements', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'g1',
      name: 'g1',
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 200,
      },
    }),
  ])
  display.setLaneColor('volvox', 'black')
  display.setLaneColor('volvox_random', 'red')
  await when(() => display.svgReady, { timeout: 5000 })
  for (const overlay of [false, true]) {
    display.setInlineLaneNames(overlay)
    const { container } = render(<svg>{await display.renderSvg()}</svg>)
    const bars = [
      ...container.querySelectorAll('[data-testid="multiway-lane-color"]'),
    ]
    expect(bars.map(bar => bar.getAttribute('fill'))).toEqual(['black', 'red'])
    expect(bars.map(bar => bar.getAttribute('width'))).toEqual(['10', '10'])
    const tints = [
      ...container.querySelectorAll(
        '[data-testid="multiway-lane-color-chip"] rect:last-child',
      ),
    ]
    expect(tints.map(tint => tint.getAttribute('fill'))).toEqual([
      'black',
      'red',
    ])
  }
})

function drawnY(node: Element) {
  let y = Number(node.getAttribute('y') ?? 0)
  for (let el = node.parentElement; el; el = el.parentElement) {
    const shift = /translate\([-\d.e]+[ ,]+([-\d.e]+)\)/.exec(
      el.getAttribute('transform') ?? '',
    )
    y += Number(shift?.[1] ?? 0)
  }
  return y
}

// The key row is the screen's, an HTML row the export does not draw: its key
// stands in a gutter of its own, so no empty band opens above the anchor lane
test('the export leaves out the band the key row stands in on screen', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'r1',
      name: 'galF',
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 200,
      },
    }),
  ])
  await when(() => display.svgReady, { timeout: 5000 })
  const anchorNameY = async () => {
    const { container } = render(<svg>{await display.renderSvg()}</svg>)
    const names = [...container.querySelectorAll('text')].filter(text =>
      text.textContent.startsWith('volvox  '),
    )
    expect(names.length).toBeGreaterThan(0)
    return drawnY(names[0]!)
  }
  const band = display.keyBandPx
  expect(band).toBeGreaterThan(0)
  expect(exportedHeight(display)).toBe(display.height - band)
  const keyed = await anchorNameY()
  display.setShowLegend(false)
  expect(display.keyBandPx).toBe(0)
  expect(exportedHeight(display)).toBe(display.height)
  expect(await anchorNameY()).toBe(keyed)
})

// The track's canvas is 2px narrower than the view, which is the export's
// width: cells laid out at the track's left the last column bare.
test("the export's bands span the view's width, not the track's", async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  await when(() => display.svgReady, { timeout: 5000 })
  const { width } = display.lgv
  expect(display.canvasWidthPx).toBeLessThan(width)
  const node = await display.renderSvg()
  const svg = withFreshSvgClipIds(() => renderToString(<svg>{node}</svg>))
  const band =
    /<rect x="0" y="[\d.]+" width="([\d.]+)"[^>]* fill="rgb\(255,255,255\)"/.exec(
      svg,
    )
  expect(Number(band?.[1])).toBe(width)
})

// a mate lane's frame is decided at the track's width, so a stack laid out at
// the view's put every mate lane 2px off the anchor it is read against
test("the export draws the screen's own cells but for the bands, and neither a click's outline nor a lane in motion", async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures([
    new SimpleFeature({
      uniqueId: 'g1',
      name: 'g1',
      refName: 'ctgA',
      start: 100,
      end: 200,
      strand: 1,
      mate: {
        assemblyName: 'volvox_random',
        refName: 'ctgB',
        start: 100,
        end: 200,
      },
    }),
  ])
  await when(() => display.svgReady, { timeout: 5000 })
  const exported = async () => {
    const node = await display.renderSvg()
    return withFreshSvgClipIds(() => renderToString(<svg>{node}</svg>))
  }
  display.setLanesFrozen(true)
  const quiet = await exported()

  const target = display.ribbonGeometry.targets[0]!
  display.setHoverTarget({
    label: target.label,
    feature: target.feature,
    groupKey: target.groupKey,
    trackId: 'multiway_track',
  })
  display.selectHovered()
  display.setHoverTarget(undefined)
  getSession(display).clearSelection()
  display.setLaneDragPx('volvox_random', 40)
  expect(display.outlineCells.size).toBeGreaterThan(0)
  expect(display.laneMaps.size).toBe(1)
  expect(await exported()).toBe(quiet)

  const dispose = autorun(() => display.renderCells)
  const cells = exportCells(display, display.lgv.width, 'white')
  const bands = sharedBackendKey(BANDS_KEY)
  const outlines = new Set(
    [...display.outlineCells.keys()].map(key => sharedBackendKey(key)),
  )
  expect([...cells.keys()]).toEqual(
    [...display.renderCells.keys()].filter(key => !outlines.has(key)),
  )
  for (const [key, cell] of cells) {
    if (key !== bands) {
      expect(cell).toBe(display.renderCells.get(key))
    }
  }
  dispose()
})

test('the SVG export draws the repeat notice in the band text color behind a warning-colored icon, in the key band it keeps for it', async () => {
  const display = await repeatNoticeDisplay()
  expect(display.svgControlsStrip.height).toBe(0)
  const node = await display.renderSvg()
  const { container } = render(<svg>{node}</svg>)
  const notice = [...container.querySelectorAll('text')].filter(
    text => text.textContent === REPEAT_NOTICE,
  )
  expect(notice.map(text => text.getAttribute('fill'))).toContain(
    bandInk().text,
  )
  expect(
    container
      .querySelector('[data-testid="multiway-repeat-notice-icon"]')
      ?.getAttribute('fill'),
  ).toBe(bandPalette.warning.main)
})

test('the export of a capped stack counts the lanes it leaves out', async () => {
  const mates = Array.from({ length: 20 }, (_, i) => `mate${i}`)
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', ...mates],
    geneTracks: [],
  })
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(
    mates.map(
      (mate, i) =>
        new SimpleFeature({
          uniqueId: `m${i}`,
          refName: 'ctgA',
          start: 100,
          end: 300,
          strand: 1,
          mate: { assemblyName: mate, refName: 'ctgB', start: 100, end: 300 },
        }),
    ),
  )
  await when(() => display.svgReady, { timeout: 5000 })
  const exported = async () =>
    withFreshSvgClipIds(async () =>
      renderToString(<svg>{await display.renderSvg()}</svg>),
    )
  const past = display.lanesPastCapacity
  expect(past).toBeGreaterThan(0)
  const capped = await exported()
  expect(capped).toContain(`${past} more lanes`)
  const { container } = render(<svg>{await display.renderSvg()}</svg>)
  const notice = container.querySelector(
    '[data-testid="multiway-more-lanes"] text',
  )!
  expect(display.svgControlsStrip.height).toBeGreaterThan(0)
  expect(drawnY(notice)).toBeLessThan(exportedHeight(display))
  expect(capped).not.toContain('Choose lanes')

  setConf(display, ['rows', 'kept'], mates)
  expect(await exported()).not.toContain('more lanes')
})

test('the export paints each indel a graph’s walks state, under the ribbons', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  const { features, ops } = indelRecords()
  display.setFeatures(features, undefined, undefined, ops)
  await when(() => display.svgReady, { timeout: 5000 })
  const fills = async () => {
    const { container } = render(<svg>{await display.renderSvg()}</svg>)
    return [...container.querySelectorAll('path')].map(path =>
      path.getAttribute('fill'),
    )
  }
  const [purple, yellow] = ['rgb(226,188,250)', 'rgb(255,255,178)']
  const gaps = await fills()
  expect(gaps).toContain('rgb(255,99,71)')

  display.setAdapterHeader({
    adapterConfig: display.adapterConfig,
    value: { anchorAssemblyName: 'volvox', lanesReadAgainstAnchor: true },
  })
  const painted = await fills()
  const inked = (all: typeof gaps) => all.filter(f => f?.startsWith('rgb'))
  expect(inked(painted)).toEqual([purple, yellow, ...inked(gaps)])
})

test('the export says that no lane has sequence placed in the window', async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  await when(() => display.svgReady, { timeout: 5000 })
  const { container } = render(<svg>{await display.renderSvg()}</svg>)
  expect(display.noLanesNote).toBeDefined()
  expect(container.textContent).toContain(display.noLanesNote!.text)
})

test('the export draws rows.tree left of the lanes, a tip per lane, and none without a tree', async () => {
  const { display } = createDisplayWithSession({
    trackAssemblyNames: ['volvox', 'volvox_random', 'volvox_ins'],
    geneTracks: [],
  })
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  display.setFeatures(
    ['volvox_random', 'volvox_ins'].map(
      assemblyName =>
        new SimpleFeature({
          uniqueId: assemblyName,
          refName: 'ctgA',
          start: 100,
          end: 900,
          strand: 1,
          mate: { assemblyName, refName: 'ctgB', start: 100, end: 900 },
        }),
    ),
  )
  await when(() => display.svgReady, { timeout: 5000 })
  const treeClip = /tree-sidebar-/
  const exported = async () => {
    const node = await display.renderSvg()
    return withFreshSvgClipIds(() => renderToString(<svg>{node}</svg>))
  }
  expect(await exported()).not.toMatch(treeClip)
  expect(display.svgSidebarWidth()).toBe(0)

  setConf(
    display,
    ['rows', 'tree', 'newick'],
    '((volvox_ins,volvox),volvox_random);',
  )
  expect(display.laneOrder).toEqual(['volvox', 'volvox_ins', 'volvox_random'])
  expect(display.svgSidebarWidth()).toBe(display.treeAreaWidth)
  expect(await exported()).toMatch(treeClip)
})

test("the export says that a lane's genes failed to load, on that lane's header alone", async () => {
  const display = createDisplay()
  await when(() => display.anchorRecordsLoaded, { timeout: 5000 })
  await when(() => display.svgReady, { timeout: 5000 })
  const failures = async () => {
    const { container, unmount } = render(
      <svg>{await display.renderSvg()}</svg>,
    )
    const texts = [...container.querySelectorAll('text')]
    const drawn = texts
      .filter(text => text.textContent === 'Failed to load')
      .map(drawnY)
    const header = texts.find(text => text.textContent.startsWith('volvox  '))!
    const headerY = drawnY(header)
    unmount()
    return { drawn: new Set(drawn), headerY }
  }
  expect((await failures()).drawn.size).toBe(0)

  const specs = display.laneGenesFetchSpecs
  display.setLaneGenes(
    new Map(
      specs.map(({ lane, key }) => [
        lane,
        { key, genes: [], error: new Error('503') },
      ]),
    ),
    specs,
    display.anchorAssemblyName,
  )
  expect([...display.laneFetchErrors.keys()]).toEqual(['volvox'])
  const { drawn, headerY } = await failures()
  expect([...drawn]).toEqual([headerY])
})
