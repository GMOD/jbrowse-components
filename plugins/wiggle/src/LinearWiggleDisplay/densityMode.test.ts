import { createElement } from 'react'

import { readConfObject, setConf } from '@jbrowse/core/configuration'
import { rampLabels } from '@jbrowse/core/ui/colorScale'
import { SvgLegend } from '@jbrowse/display-kit/renderDisplaySvg'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { renderToString } from 'react-dom/server'

import { createLoadedDisplay, makeSource } from './testEnv.ts'

import type { WiggleSourceData } from '@jbrowse/wiggle-core'

// One binned feature covering the visible window, whose whisker bounds sit far
// outside its average: the whole point is that the two summary modes disagree
// about the domain.
function makeBinnedSource(name: string): WiggleSourceData {
  const featurePositions = new Uint32Array([0, 1000])
  const featureScores = new Float32Array([1])
  return {
    ...makeSource(name),
    featurePositions,
    featureScores,
    featureMinScores: new Float32Array([-10]),
    featureMaxScores: new Float32Array([50]),
    numFeatures: 1,
    hasSummaryScores: true,
  }
}

function makeDisplay() {
  return createLoadedDisplay({
    regions: [{ sources: [makeBinnedSource('a')] }],
  }).display
}

it('scales a density domain to the averages it actually paints', () => {
  const display = makeDisplay()
  // the default min-max extent draws the min..max bands, so the domain covers them
  expect(display.domain).toEqual([-10, 50])

  // density has no min-max presentation, so a domain over the min and max
  // would leave the color ramp — and the score legend printing it —
  // describing a range nothing on screen reaches
  display.setMark('rect')
  expect(display.effectiveExtent).toBe('none')
  expect(display.domain).toEqual([1, 2])

  // and the render path is handed the same resolved extent, so it cannot draw
  // a presentation the domain and the score legend were not scaled for
  expect(display.gpuProps().effectiveExtent).toBe('none')
})

it("lists a bin's min and max in the tooltip only where the plot shows them", () => {
  const display = makeDisplay()
  expect(display.tooltipShowsMinMax).toBe(true)
  display.setMark('rect')
  expect(display.tooltipShowsMinMax).toBe(false)
  display.setY('maxScore')
  expect(display.tooltipShowsMinMax).toBe(true)
})

it('stops drawing cross hatches in density mode', () => {
  const display = makeDisplay()
  const hatchedBands = () =>
    display.axes.flatMap(axis => (axis.grid ? (axis.bandTops ?? [0]) : []))
  display.setGrid(true)
  expect(hatchedBands().length).toBeGreaterThan(0)

  // the hatches rule a score axis density doesn't have, and the track menu
  // drops the toggle there — so leaving them drawn strands them on with no way
  // back off
  display.setMark('rect')
  expect(display.grid).toBe(true)
  expect(hatchedBands()).toEqual([])
})

it("writes the plot type as the mark and the line's interpolation it draws", () => {
  const display = makeDisplay()
  display.setMark('line', 'linear')
  expect(readConfObject(display.configuration, ['mark', 'type'])).toBe('line')
  expect(readConfObject(display.configuration, ['mark', 'interpolate'])).toBe(
    'linear',
  )
  expect(display.renderingType).toBe('linecenter')
  display.setMark('rect')
  expect(readConfObject(display.configuration, ['mark', 'type'])).toBe('rect')
  expect(display.renderingType).toBe('density')
  display.setMark('line')
  expect(readConfObject(display.configuration, ['mark', 'interpolate'])).toBe(
    'step',
  )
  expect(display.renderingType).toBe('line')
})

it('a mark other than a line leaves no interpolate written, which only a line reads', () => {
  const display = makeDisplay()
  display.setMark('line', 'linear')
  display.setMark('bar')
  expect(getSnapshot(display.configuration).mark?.interpolate).toBeUndefined()
})

it('titles the density key with the scale title, the axis it replaces', () => {
  const display = makeDisplay()
  display.setMark('rect')
  expect(display.scoreColorScale?.title).toBe('Score')
  setConf(display, ['encoding', 'y', 'axis', 'title'], 'phyloP')
  expect(display.scoreColorScale?.title).toBe('phyloP')
})

it("titles the density key with color's legend title over the axis title", () => {
  const display = makeDisplay()
  display.setMark('rect')
  setConf(display, ['encoding', 'y', 'axis', 'title'], 'phyloP')
  setConf(display, ['encoding', 'color', 'legend', 'title'], 'conservation')
  expect(display.scoreColorScale?.title).toBe('conservation')
  expect(display.colorScales[0]?.title).toBe('conservation')
})

it('keys a heatmap over source in a white-to-grey score bar beside its rows, with no sign key', () => {
  const display = makeDisplay()
  display.setMark('rect')
  setConf(display, ['encoding', 'color', 'field'], 'source')
  expect(display.wiggleColor.rowFade).toBe(true)
  expect(display.thresholdColorScale).toBeUndefined()
  const stops = display.scoreColorScale?.stops ?? []
  expect(stops.length).toBeGreaterThan(1)
  expect(new Set(stops.map(stop => stop.color)).size).toBeGreaterThan(1)
  for (const { color } of stops) {
    const [r, g, b] = color.match(/\d+/g)!.map(Number)
    expect(r).toBe(g)
    expect(g).toBe(b)
  }
  expect(display.configProblemsOf(display.configuration)).toEqual([])
})

describe('the density key where the scores run past its ends', () => {
  function heatmap(scores: number[]) {
    const { display } = createLoadedDisplay({
      regions: [
        {
          sources: [
            {
              ...makeSource('a'),
              featurePositions: Uint32Array.from(
                scores.flatMap((_, i) => [i, i + 1]),
              ),
              featureScores: Float32Array.from(scores),
              featureMinScores: Float32Array.from(scores),
              featureMaxScores: Float32Array.from(scores),
              numFeatures: scores.length,
            },
          ],
        },
      ],
    })
    display.setMark('rect')
    return display
  }
  const keyEnds = (display: ReturnType<typeof heatmap>) => {
    const { minLabel, maxLabel } = rampLabels(display.scoreColorScale!)
    return [minLabel, maxLabel]
  }
  const bins = Array.from({ length: 300 }, (_, i) => i % 10)
  const spiked = [...bins, 1000]
  const spikedBothWays = [...spiked, ...bins.map(v => -v), -1000]

  it('marks each end a spike is cut at, on screen and in the SVG', () => {
    expect(keyEnds(heatmap(bins))).toEqual(['0', '9'])
    expect(keyEnds(heatmap(spiked))).toEqual(['0', '≥18'])
    const display = heatmap(spikedBothWays)
    expect(keyEnds(display)).toEqual(['≤-30', '≥30'])
    const svg = renderToString(
      createElement(
        'svg',
        null,
        createElement(SvgLegend, { model: display, width: 800, height: 100 }),
      ),
    )
    expect(svg).toContain('≤-30')
    expect(svg).toContain('≥30')
  })

  it('keeps the linear fence on a symlog scale, where bars take their own', () => {
    const display = heatmap(spikedBothWays)
    setConf(display, ['encoding', 'y', 'scale', 'type'], 'symlog')
    expect(display.domain).toEqual([-30, 30])
    expect(keyEnds(display)).toEqual(['≤-30', '≥30'])
    display.setMark('bar')
    expect(display.domain).toEqual([-1000, 1000])

    const oneSided = heatmap(spiked)
    setConf(oneSided, ['encoding', 'y', 'scale', 'type'], 'symlog')
    setConf(oneSided, ['encoding', 'y', 'scale', 'constant'], 5)
    expect(oneSided.domain).toEqual([0, 18])
    oneSided.setMark('bar')
    expect(oneSided.domain).toEqual([0, 35])
  })

  it('marks the ends of a fixed domain the scores run past, and no other', () => {
    const display = heatmap(bins)
    const setDomain = (min: number, max: number) => {
      setConf(display, ['encoding', 'y', 'scale', 'domainMin'], min)
      setConf(display, ['encoding', 'y', 'scale', 'domainMax'], max)
    }
    setDomain(2, 5)
    expect(keyEnds(display)).toEqual(['≤2', '≥5'])
    setDomain(0, 9)
    expect(keyEnds(display)).toEqual(['0', '9'])
    setDomain(-5, 50)
    expect(keyEnds(display)).toEqual(['-5', '50'])
  })

  it('marks a log ramp’s floor, which a 0 paints as', () => {
    const display = heatmap(bins)
    setConf(display, ['encoding', 'y', 'scale', 'type'], 'log')
    expect(keyEnds(display)).toEqual(['≤1', '16'])
  })
})
