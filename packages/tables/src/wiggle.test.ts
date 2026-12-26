import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { rowPaletteColorAt } from '@jbrowse/core/ui/colors'
import { cssColorToHex } from '@jbrowse/core/util/colorBits'

import { createTablesEngine } from './index.ts'
import {
  COVERAGE_BIGWIG,
  MULTI_BIGWIG,
  SIGNED_BIGWIG,
} from './volvox.fixture.ts'

const engine = createTablesEngine()

test('a BigWig region comes back as the wiggle display scales and colors it', async () => {
  const t = await engine.wiggle(SIGNED_BIGWIG)
  const n = t.bins.start.length
  expect(n).toBeGreaterThan(100)
  for (const table of [t.bins, t.marks]) {
    expect(new Set(Object.values(table).map(c => c.length)).size).toBe(1)
  }
  expect([t.mark, t.interpolate, t.summaryField]).toEqual([
    'bar',
    'step',
    'score',
  ])
  expect(t.scoreScale.type).toBe('linear')
  expect(t.marks.start).toHaveLength(n)
  const pos = new Set<string>()
  const neg = new Set<string>()
  t.marks.score.forEach((score, i) => {
    ;(score < 0 ? neg : pos).add(t.marks.color[i]!)
    expect(t.marks.low[i]).toBe(0)
  })
  expect(pos.size).toBe(1)
  expect(neg.size).toBe(1)
  expect(pos).not.toEqual(neg)
  const [lo, hi] = t.scoreScale.domain
  expect(lo).toBeLessThanOrEqual(Math.min(...t.bins.score))
  expect(hi).toBeGreaterThanOrEqual(Math.max(...t.bins.score))

  const pinned = await engine.wiggle({
    ...SIGNED_BIGWIG,
    display: { encoding: { y: { scale: { domainMin: -50, domainMax: 300 } } } },
  })
  expect(pinned.scoreScale.domain).toEqual([-50, 300])

  const ruled = await engine.wiggle({
    ...SIGNED_BIGWIG,
    display: {
      encoding: {
        y: {
          rules: [{ value: 0 }, { value: 500, color: 'red', label: 'gain' }],
        },
      },
    },
  })
  expect(ruled.rules).toEqual({
    value: [0, 500],
    color: ['#787878', '#ff0000'],
    label: ['', 'gain'],
  })
})

test('a bar past a pinned domain is flagged on the side it leaves, as the display strips it', async () => {
  const free = await engine.wiggle(SIGNED_BIGWIG)
  const [lo, hi] = free.scoreScale.domain
  const scale = { domainMin: lo / 2, domainMax: hi / 2 }
  expect(new Set(free.marks.clipSide)).toEqual(new Set([0]))
  const pinned = await engine.wiggle({
    ...SIGNED_BIGWIG,
    display: { encoding: { y: { scale } } },
  })
  const { marks, scoreScale } = pinned
  const sides = new Set(marks.clipSide)
  expect(sides).toEqual(new Set([-1, 0, 1]))
  marks.clipSide.forEach((side, i) => {
    expect(side).toBe(
      marks.score[i]! > scoreScale.domain[1]
        ? 1
        : marks.score[i]! < scoreScale.domain[0]
          ? -1
          : 0,
    )
  })
  expect(pinned.clipStrip).toEqual({ color: '#c62828', px: 2 })
  const line = await engine.wiggle({
    ...SIGNED_BIGWIG,
    display: { mark: 'line', encoding: { y: { scale } } },
  })
  expect(new Set(line.marks.clipSide)).toEqual(new Set([0]))
})

test('a window inside a contig lists the bars in it and a line to its edges', async () => {
  const region = { refName: 'ctgA', start: 20_000, end: 30_000 }
  const bars = await engine.wiggle({ ...SIGNED_BIGWIG, region, bpPerPx: 20 })
  bars.marks.start.forEach((start, i) => {
    expect(start).toBeLessThan(region.end)
    expect(bars.marks.end[i]).toBeGreaterThan(region.start)
  })
  const line = await engine.wiggle({
    ...SIGNED_BIGWIG,
    region,
    bpPerPx: 20,
    display: { mark: 'line' },
  })
  expect(Math.min(...line.marks.start)).toBeLessThan(region.start)
  expect(Math.max(...line.marks.end)).toBeGreaterThan(region.end)
  expect(line.marks.start.length - bars.marks.start.length).toBe(2)
})

test('summaryField names the bin summary encoding.y plots, and scoreScale its axis', async () => {
  const t = await engine.wiggle({
    ...SIGNED_BIGWIG,
    display: {
      encoding: { y: { field: 'maxScore', scale: { type: 'symlog' } } },
    },
  })
  expect(t.summaryField).toBe('maxScore')
  expect(t.scoreScale.type).toBe('symlog')
  expect(t.scoreScale.symlogConstant).toBeGreaterThan(0)
})

test('a zoomed-out min-max extent draws the max and min bands around the mean', async () => {
  const wide = { ...COVERAGE_BIGWIG, bpPerPx: 1000 }
  const plain = await engine.wiggle({
    ...wide,
    display: { mark: { extent: 'none' } },
  })
  expect(new Set(plain.marks.layer).size).toBe(1)
  const t = await engine.wiggle({
    ...wide,
    display: { mark: { extent: 'min-max' } },
  })
  expect(new Set(t.marks.layer).size).toBe(3)
  t.bins.score.forEach((score, i) => {
    expect(t.bins.min[i]).toBeLessThanOrEqual(score)
    expect(t.bins.max[i]).toBeGreaterThanOrEqual(score)
  })
  expect(t.bins.max.some((max, i) => max > t.bins.score[i]!)).toBe(true)
  expect(new Set(t.marks.color).size).toBe(3)
  expect(t.scoreScale.domain[1]).toBeGreaterThanOrEqual(Math.max(...t.bins.max))

  const max = await engine.wiggle({
    ...wide,
    display: {
      encoding: { y: { field: 'maxScore' } },
      mark: { extent: 'none' },
    },
  })
  expect(max.marks.score).toEqual(t.bins.max)

  const line = await engine.wiggle({
    ...wide,
    display: { mark: { type: 'line', extent: 'min-max' } },
  })
  const band = line.marks.band.map((b, i) => i).filter(i => line.marks.band[i])
  expect(band).toHaveLength(line.bins.start.length)
  for (const i of band) {
    expect(line.marks.low[i]).toBeLessThanOrEqual(line.marks.score[i]!)
    expect(line.marks.opacity[i]).toBeGreaterThan(0)
    expect(line.marks.opacity[i]).toBeLessThan(1)
  }
  expect(
    new Set(line.marks.opacity.filter((_, i) => !line.marks.band[i])),
  ).toEqual(new Set([1]))
})

test('density fades each bin from white at the origin to the side it is on', async () => {
  const t = await engine.wiggle({ ...SIGNED_BIGWIG, display: { mark: 'rect' } })
  expect(t.mark).toBe('rect')
  const lightness = (hex: string) =>
    Math.min(...[1, 3, 5].map(k => Number.parseInt(hex.slice(k, k + 2), 16)))
  for (const side of [1, -1]) {
    const byMagnitude = t.marks.score
      .map((score, i) => ({ score, light: lightness(t.marks.color[i]!) }))
      .filter(m => Math.sign(m.score) === side)
      .sort((a, b) => Math.abs(a.score) - Math.abs(b.score))
    expect(byMagnitude.length).toBeGreaterThan(10)
    for (let i = 1; i < byMagnitude.length; i++) {
      expect(byMagnitude[i]!.light).toBeLessThanOrEqual(
        byMagnitude[i - 1]!.light,
      )
    }
    expect(byMagnitude[0]!.light).toBeGreaterThan(byMagnitude.at(-1)!.light)
  }
  expect(new Set(t.marks.color).size).toBeGreaterThan(20)
})

// A heatmap over source: a row with a color fades it from white at the
// origin by the score's size, on both sides; a row with none fades to the
// score's pair, the side's color.
test('a heatmap over source fades each row from white to its own color, an uncolored one to the pair', async () => {
  const OWN = '#2ca02c'
  const PAIR = { pos: '#0068d1', neg: '#e01e26' }
  const t = await engine.wiggle({
    ...MULTI_BIGWIG,
    display: {
      mark: 'rect',
      encoding: { color: { field: 'source' } },
      rows: { field: 'source', colors: { posneg_rw2: OWN } },
    },
  })
  const channels = (hex: string) =>
    [1, 3, 5].map(k => Number.parseInt(hex.slice(k, k + 2), 16))
  // How far from white toward `target` a color has come, and whether every
  // channel sits on that one fade.
  const fadeOf = (hex: string, target: string) => {
    const got = channels(hex)
    const to = channels(target)
    const k = to.reduce(
      (best, c, i) => (255 - c > 255 - to[best]! ? i : best),
      0,
    )
    const amount = (255 - got[k]!) / (255 - to[k]!)
    const onFade = got.every(
      (c, i) => Math.abs(c - (255 + (to[i]! - 255) * amount)) <= 1.5,
    )
    return { amount, onFade }
  }
  const marksOf = (name: string) =>
    t.marks.score
      .map((score, i) => ({ score, color: t.marks.color[i]! }))
      .filter((_, i) => t.marks.source[i] === name)

  const check = (name: string, targetOf: (score: number) => string) => {
    const marks = marksOf(name).filter(m => m.score !== 0)
    expect(marks.length).toBeGreaterThan(10)
    for (const side of [1, -1]) {
      const fades = marks
        .filter(m => Math.sign(m.score) === side)
        .map(m => ({
          size: Math.abs(m.score),
          ...fadeOf(m.color, targetOf(m.score)),
        }))
        .sort((a, b) => a.size - b.size)
      expect(fades.length).toBeGreaterThan(5)
      for (const [i, fade] of fades.entries()) {
        expect(fade.onFade).toBe(true)
        expect(fade.amount).toBeGreaterThanOrEqual(-0.01)
        expect(fade.amount).toBeLessThanOrEqual(1.01)
        if (i > 0) {
          expect(fade.amount).toBeGreaterThanOrEqual(
            fades[i - 1]!.amount - 0.01,
          )
        }
      }
      expect(fades[0]!.amount).toBeLessThan(fades.at(-1)!.amount)
    }
  }
  check('posneg_rw2', () => OWN)
  for (const name of ['posneg_rw1', 'posneg_rw3']) {
    check(name, score => (score > 0 ? PAIR.pos : PAIR.neg))
  }
})

test('density keys its ramp as the display does, and a bar plot keys none', async () => {
  const t = await engine.wiggle({ ...SIGNED_BIGWIG, display: { mark: 'rect' } })
  expect(t.ramps).toHaveLength(1)
  const [ramp] = t.ramps
  expect(ramp!.title).toBe('Score')
  expect([ramp!.minLabel, ramp!.maxLabel]).toEqual(
    t.scoreScale.domain.map(String),
  )
  expect(ramp!.offset[0]).toBe(0)
  expect(ramp!.offset.at(-1)).toBe(1)
  expect(ramp!.color).toHaveLength(ramp!.offset.length)
  expect(new Set(ramp!.color).size).toBeGreaterThan(8)

  expect((await engine.wiggle(SIGNED_BIGWIG)).ramps).toEqual([])
})

test('a line takes the color of the band between the cuts its score is in', async () => {
  const encoding = {
    color: {
      scale: {
        type: 'threshold',
        domain: [-200, 200],
        range: ['blue', 'grey', 'red'],
      },
    },
  }
  const bandOf = (score: number) =>
    score < -200 ? '#0000ff' : score < 200 ? '#808080' : '#ff0000'
  for (const mark of ['bar', 'line']) {
    const t = await engine.wiggle({
      ...SIGNED_BIGWIG,
      bpPerPx: 1000,
      display: { mark: { type: mark, extent: 'none' }, encoding },
    })
    t.marks.score.forEach((score, i) => {
      if (!t.marks.band[i]) {
        expect(t.marks.color[i]).toBe(bandOf(score))
      }
    })
    expect(new Set(t.marks.color).size).toBe(3)
  }
  const line = await engine.wiggle({
    ...SIGNED_BIGWIG,
    bpPerPx: 1000,
    display: { mark: 'line', encoding },
  })
  const pieces = line.marks.band
    .map((b, i) => i)
    .filter(i => line.marks.band[i])
  expect(pieces.length).toBeGreaterThan(line.bins.score.length)
  for (const i of pieces) {
    expect(bandOf(line.marks.low[i]!)).toBe(line.marks.color[i])
    expect(line.marks.low[i]).toBeLessThanOrEqual(line.marks.score[i]!)
  }
})

test('a min-max band splits at a cut no float32 holds, each piece in its own band', async () => {
  const line = await engine.wiggle({
    ...SIGNED_BIGWIG,
    bpPerPx: 1000,
    display: {
      mark: 'line',
      encoding: {
        color: {
          scale: {
            type: 'threshold',
            domain: [-0.1, 0.1],
            range: ['blue', 'grey', 'red'],
          },
        },
      },
    },
  })
  const bandOf = (score: number) =>
    score < Math.fround(-0.1)
      ? '#0000ff'
      : score < Math.fround(0.1)
        ? '#808080'
        : '#ff0000'
  const pieces = line.marks.band
    .map((b, i) => i)
    .filter(i => line.marks.band[i])
  const { low, score, color } = line.marks
  for (const i of pieces) {
    expect(color[i]).toBe(bandOf((low[i]! + score[i]!) / 2))
  }
  expect(pieces.some(i => low[i] === Math.fround(0.1))).toBe(true)
})

test("a min-max band under a gradient comes back in pieces in the ramp's colors", async () => {
  const read = (display: Record<string, unknown>) =>
    engine.wiggle({ ...SIGNED_BIGWIG, bpPerPx: 1000, display })
  const bandPieces = ({ marks }: Awaited<ReturnType<typeof read>>) =>
    marks.band.map((b, i) => i).filter(i => marks.band[i])
  const plain = await read({ mark: 'line' })
  const plainColors = new Set(bandPieces(plain).map(i => plain.marks.color[i]))
  const t = await read({
    mark: 'line',
    encoding: { color: { scale: { type: 'linear', scheme: 'viridis' } } },
  })
  const { low, score, color, start } = t.marks
  const pieces = bandPieces(t)
  expect(pieces.length).toBeGreaterThan(t.bins.score.length)
  const colors = new Set(pieces.map(i => color[i]))
  expect(colors.size).toBeGreaterThan(8)
  for (const c of colors) {
    expect(plainColors.has(c)).toBe(false)
  }
  for (let k = 1; k < pieces.length; k++) {
    const [prev, i] = [pieces[k - 1]!, pieces[k]!]
    if (start[i] === start[prev]) {
      expect(low[i]).toBe(score[prev])
      expect(color[i]).not.toBe(color[prev])
    }
  }
})

test('a samples file leaving out a subtrack warns, as the display does', async () => {
  const tsv = path.join(mkdtempSync(path.join(tmpdir(), 'samples-')), 's.tsv')
  writeFileSync(tsv, 'name\tgroup\nposneg_rw1\ta\nposneg_rw2\tb\n')
  const t = await engine.wiggle({
    ...MULTI_BIGWIG,
    adapterConfig: {
      ...MULTI_BIGWIG.adapterConfig,
      samplesTsvLocation: { uri: pathToFileURL(tsv).href },
    },
  })
  expect(t.sources.name).toEqual(['posneg_rw1', 'posneg_rw2'])
  expect(t.warnings).toHaveLength(1)
  expect(t.warnings[0]).toContain('posneg_rw3')
  expect((await engine.wiggle(MULTI_BIGWIG)).warnings).toEqual([])
})

test('a multi-wiggle stacks its sources in the order rows.sort gives', async () => {
  const domain = ['posneg_rw3', 'posneg_rw1', 'posneg_rw2']
  const t = await engine.wiggle({
    ...MULTI_BIGWIG,
    display: { rows: { field: 'source', sort: domain } },
  })
  expect(t.sources.name).toEqual(domain)
  expect([...new Set(t.bins.source)]).toEqual(domain)
  domain.forEach((name, row) => {
    const rows = t.marks.row.filter((_, i) => t.marks.source[i] === name)
    expect(rows.length).toBeGreaterThan(0)
    expect(new Set(rows)).toEqual(new Set([row]))
  })
  const shared = await engine.wiggle({
    ...MULTI_BIGWIG,
    display: { rows: { field: '' } },
  })
  expect(new Set(shared.marks.row)).toEqual(new Set([0]))
  expect(new Set(shared.marks.source).size).toBe(3)
  expect(t.rowsField).toBe('source')
  expect(t.rows).toEqual({ index: [0, 1, 2], name: domain, label: domain })
  expect(shared.rowsField).toBe('')
  expect(shared.rows).toEqual({ index: [0], name: [''], label: [''] })
})

// Grouped rows: each drawn row is a value of the subtracks' group, its
// subtracks overlaid in it, so marks.row is the value's row, not the
// subtrack's index, and rows names what each index draws.
test('a multi-wiggle on a grouping field names its rows, each mark in its value’s row', async () => {
  const tsv = path.join(mkdtempSync(path.join(tmpdir(), 'samples-')), 's.tsv')
  writeFileSync(
    tsv,
    'name\tgroup\nposneg_rw1\ta\nposneg_rw2\tb\nposneg_rw3\ta\n',
  )
  const t = await engine.wiggle({
    ...MULTI_BIGWIG,
    adapterConfig: {
      ...MULTI_BIGWIG.adapterConfig,
      samplesTsvLocation: { uri: pathToFileURL(tsv).href },
    },
    display: { rows: { field: 'group', labels: { b: 'Group B' } } },
  })
  expect(t.rowLayout).toBe(true)
  expect(t.rowsField).toBe('group')
  expect(t.rows).toEqual({
    index: [0, 1],
    name: ['a', 'b'],
    label: ['a', 'Group B'],
  })
  const rowsOf = (name: string) =>
    new Set(t.marks.row.filter((_, i) => t.marks.source[i] === name))
  expect(rowsOf('posneg_rw1')).toEqual(new Set([0]))
  expect(rowsOf('posneg_rw2')).toEqual(new Set([1]))
  expect(rowsOf('posneg_rw3')).toEqual(new Set([0]))
})

test('a multi-wiggle stacks its sources in the order a supplied rows.tree lists', async () => {
  const t = await engine.wiggle({
    ...MULTI_BIGWIG,
    display: {
      rows: {
        field: 'source',
        tree: '((posneg_rw3,posneg_rw1),posneg_rw2);',
      },
    },
  })
  expect(t.sources.name).toEqual(['posneg_rw3', 'posneg_rw1', 'posneg_rw2'])
})

// The export narrows as the display does: rows.filter over a subtrack's
// field, then rows.kept, the rows stacking in what is left.
test('a multi-wiggle draws the sources rows.filter and rows.kept leave', async () => {
  const tsv = path.join(mkdtempSync(path.join(tmpdir(), 'samples-')), 's.tsv')
  writeFileSync(
    tsv,
    'name\tgroup\nposneg_rw1\ttumor\nposneg_rw2\tnormal\nposneg_rw3\ttumor\n',
  )
  const grouped = {
    ...MULTI_BIGWIG,
    adapterConfig: {
      ...MULTI_BIGWIG.adapterConfig,
      samplesTsvLocation: { uri: pathToFileURL(tsv).href },
    },
  }
  const filtered = await engine.wiggle({
    ...grouped,
    display: {
      rows: { field: 'source', filter: [{ field: 'group', equal: 'tumor' }] },
    },
  })
  expect(filtered.sources.name).toEqual(['posneg_rw1', 'posneg_rw3'])
  expect(new Set(filtered.marks.source)).toEqual(
    new Set(['posneg_rw1', 'posneg_rw3']),
  )
  expect(new Set(filtered.marks.row)).toEqual(new Set([0, 1]))
  const kept = await engine.wiggle({
    ...grouped,
    display: {
      rows: {
        field: 'source',
        filter: [{ field: 'group', equal: 'tumor' }],
        kept: ['posneg_rw2', 'posneg_rw3'],
      },
    },
  })
  expect(kept.sources.name).toEqual(['posneg_rw3'])
  expect(new Set(kept.marks.source)).toEqual(new Set(['posneg_rw3']))

  const keptTop = Math.max(...kept.bins.score)
  const hiddenTop = Math.max(...filtered.bins.score)
  expect(keptTop).toBeLessThan(hiddenTop)
  expect(kept.scoreScale.domain[1]).toBeGreaterThanOrEqual(keptTop)
  expect(kept.scoreScale.domain[1]).toBeLessThan(hiddenTop)
})

// The display's corner notice on a narrowing that leaves no row reaches the
// export as a warning, so an empty `sources` is not read as an empty file.
test('a narrowing leaving no subtrack warns, as the display does', async () => {
  const kept = await engine.wiggle({
    ...MULTI_BIGWIG,
    display: { rows: { field: 'source', kept: ['posneg_rw9'] } },
  })
  expect(kept.sources.name).toEqual([])
  expect(kept.warnings).toEqual([
    'rows.kept names no row (posneg_rw9), so no row shows',
  ])
  const filtered = await engine.wiggle({
    ...MULTI_BIGWIG,
    display: {
      rows: { field: 'source', filter: [{ field: 'cohort', equal: 'x' }] },
    },
  })
  expect(filtered.sources.name).toEqual([])
  expect(filtered.warnings).toEqual([
    'rows.filter tests "cohort", which no row carries, so it filters out every row',
  ])
})

test('a multi-wiggle reads under the multi-track defaults: a row per source, no min-max extent', async () => {
  const zoomedOut = { ...MULTI_BIGWIG, bpPerPx: 500 }
  const t = await engine.wiggle(zoomedOut)
  expect(t.rowLayout).toBe(true)
  expect(t.height).toBe(200)
  expect(t.marks.band.some(Boolean)).toBe(false)
  expect(t.marks.start).toHaveLength(t.bins.start.length)
  const single = await engine.wiggle({
    ...zoomedOut,
    trackType: 'QuantitativeTrack',
  })
  expect(single.rowLayout).toBe(false)
  expect(single.marks.start.length).toBeGreaterThan(t.marks.start.length)
})

describe('sources sharing one panel take the colors the display deals them', () => {
  // the cases rowPalette.test.ts pins on the display model
  const SHARED = { rows: { field: '' } }
  const colorsOf = async (display: Record<string, unknown>) => {
    const t = await engine.wiggle({
      ...MULTI_BIGWIG,
      display: { ...SHARED, ...display },
    })
    const painted = t.sources.name.map(name => [
      ...new Set(t.marks.color.filter((_, i) => t.marks.source[i] === name)),
    ])
    return { declared: t.sources.color, painted }
  }

  it('deals each source a tableau10 color, painted on both sides of the cut', async () => {
    const tableau = [0, 1, 2].map(i => cssColorToHex(rowPaletteColorAt(i)))
    const { declared, painted } = await colorsOf({})
    expect(declared).toEqual(tableau)
    expect(painted).toEqual(tableau.map(c => [c]))
  })

  it('deals in the sources’ own order, so a reorder recolors nothing', async () => {
    const plain = await colorsOf({})
    const colorOf = new Map(
      plain.painted.map((c, i) => [`posneg_rw${i + 1}`, c]),
    )
    const domain = ['posneg_rw3', 'posneg_rw1', 'posneg_rw2']
    const reordered = await colorsOf({ rows: { field: '', sort: domain } })
    expect(reordered.painted).toEqual(domain.map(name => colorOf.get(name)))
  })

  it('labels a source by rows.labels, as the display does, and keeps its bins', async () => {
    const plain = await engine.wiggle({ ...MULTI_BIGWIG, display: SHARED })
    const t = await engine.wiggle({
      ...MULTI_BIGWIG,
      display: {
        ...SHARED,
        rows: {
          sort: ['posneg_rw3'],
          labels: { posneg_rw2: 'Second' },
        },
      },
    })
    expect(t.sources.name).toEqual(['posneg_rw3', 'posneg_rw1', 'posneg_rw2'])
    expect(t.sources.label).toEqual(['posneg_rw3', 'posneg_rw1', 'Second'])
    expect(t.bins.source.length).toBe(plain.bins.source.length)
    expect(new Set(t.bins.source)).toEqual(new Set(plain.bins.source))
  })

  it("greys the sources rows.colors leave out under rows.color's unknown", async () => {
    const { declared } = await colorsOf({
      rows: {
        colors: { posneg_rw2: '#123456' },
        color: { scale: { unknown: '#cccccc' } },
      },
    })
    expect(declared).toEqual(['#cccccc', '#123456', '#cccccc'])
  })

  it('deals nothing under None, nor over a declared color, nor while a gradient paints', async () => {
    for (const display of [
      { rows: { color: { scale: { unknown: '' } } } },
      { encoding: { color: { value: 'darkgreen' } } },
      { mark: 'rect' },
    ]) {
      expect((await colorsOf(display)).declared).toEqual(['', '', ''])
    }
  })
})

test('an interpolated line is one run, as the display draws it', async () => {
  const { marks } = await engine.wiggle({
    ...COVERAGE_BIGWIG,
    bpPerPx: 5,
    display: {
      mark: { type: 'line', interpolate: 'linear', extent: 'none' },
    },
  })
  expect(marks.run.length).toBeGreaterThan(1)
  expect(new Set(marks.run).size).toBe(1)
})

describe('several regions share the one domain the display autoscales to', () => {
  const low = { refName: 'ctgA', start: 0, end: 10000 }
  const high = { refName: 'ctgA', start: 20000, end: 30000 }
  const read = (
    regions: { refName: string; start: number; end: number }[],
    display: Record<string, unknown> = {},
  ) =>
    engine.wiggle({
      adapterConfig: SIGNED_BIGWIG.adapterConfig,
      regions,
      bpPerPx: 25,
      display,
    })

  it('colors a score alike in every region, against one ramp', async () => {
    const density = { mark: 'rect' }
    const [alone, both] = await Promise.all([
      Promise.all([read([low], density), read([high], density)]),
      read([low, high], density),
    ])
    expect(alone[0].scoreScale.domain).not.toEqual(alone[1].scoreScale.domain)
    const scores = [...alone[0].bins.score, ...alone[1].bins.score]
    expect(both.scoreScale.domain[0]).toBeLessThanOrEqual(Math.min(...scores))
    expect(both.scoreScale.domain[1]).toBeGreaterThanOrEqual(
      Math.max(...scores),
    )
    const colorOf = new Map<number, Set<string>>()
    both.marks.score.forEach((score, i) => {
      colorOf.set(
        score,
        (colorOf.get(score) ?? new Set()).add(both.marks.color[i]!),
      )
    })
    const shared = both.marks.score.filter(
      (score, i) =>
        both.marks.region[i] === 0 &&
        both.marks.score.some(
          (s, j) => s === score && both.marks.region[j] === 1,
        ),
    )
    expect(shared.length).toBeGreaterThan(0)
    for (const score of shared) {
      expect(colorOf.get(score)!.size).toBe(1)
    }
    expect(both.ramps).toHaveLength(1)
  })

  it('names each mark and bin by its region, and breaks a line between them', async () => {
    const t = await read([low, high], { mark: 'line' })
    for (const table of [t.marks, t.bins]) {
      expect(new Set(table.region)).toEqual(new Set([0, 1]))
      table.start.forEach((start, i) => {
        const r = [low, high][table.region[i]!]!
        expect(start).toBeLessThan(r.end)
        expect(table.end[i]).toBeGreaterThan(r.start)
      })
    }
    const regionsOfRun = new Map<number, Set<number>>()
    t.marks.run.forEach((run, i) => {
      regionsOfRun.set(
        run,
        (regionsOfRun.get(run) ?? new Set()).add(t.marks.region[i]!),
      )
    })
    for (const regions of regionsOfRun.values()) {
      expect(regions.size).toBe(1)
    }
  })

  it('reads one region alike as region or regions', async () => {
    const { region, ...rest } = SIGNED_BIGWIG
    expect(await engine.wiggle({ ...rest, regions: [region] })).toEqual(
      await engine.wiggle(SIGNED_BIGWIG),
    )
  })

  it('names the missing contig of each region', async () => {
    const t = await read([low, { ...high, refName: 'chrNope' }])
    expect(t.missingContigs[0]).toBe('')
    expect(t.missingContigs[1]).toMatch(/^chrNope is not a contig/)
  })
})

test('rows by a field no subtrack carries warns, as the display does', async () => {
  const { warnings } = await engine.wiggle({
    ...MULTI_BIGWIG,
    display: { rows: { field: 'popluation' } },
  })
  expect(warnings).toContain(
    'rows: no subtrack carries "popluation", so every subtrack shares one row',
  )
})
