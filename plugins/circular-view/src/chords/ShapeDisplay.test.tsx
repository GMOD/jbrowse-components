import PluginManager from '@jbrowse/core/PluginManager'
import { resolvePalette } from '@jbrowse/core/ui/palette'
import { SimpleFeature, measureText } from '@jbrowse/core/util'
import { act, fireEvent, render, within } from '@testing-library/react'

import configSchemaF from '../ChordVariantDisplay/models/configSchema.ts'
import ShapeDisplay from './ShapeDisplay.tsx'
import ShapePaths from './ShapePaths.tsx'

import type { ChordCell } from './chordMarks.ts'
import type { ChordStage } from './chordStage.ts'
import type { ChordShape, RibbonShape, Shape } from './shapes.ts'
import type { ShapeDisplayModel } from './types.ts'
import type { DisplayStatusPhase } from '@jbrowse/render-core/displayPhase'

const configuration = configSchemaF(new PluginManager()).create({
  type: 'ChordVariantDisplay',
  displayId: 'sv-ChordVariantDisplay',
})

const TESTID = 'shapeRenderer'

type ModelOverrides = Partial<ShapeDisplayModel> & {
  shapes?: readonly Shape[]
}

function stageAt(radiusPx: number): ChordStage {
  return {
    radiansPerBp: 1,
    gapRadians: 0,
    offsetRadians: 0,
    radiusPx,
    bezierRadiusPx: radiusPx / 2,
  }
}

function model(
  phase: DisplayStatusPhase,
  { shapes = [], radiusPx = 100, ...overrides }: ModelOverrides = {},
): ShapeDisplayModel {
  return {
    id: 'sv',
    trackName: 'Tumor SVs',
    error: undefined,
    displayError: undefined,
    view: {
      offsetRadians: 0,
      messageRoomPx: 1.8 * radiusPx,
      messageAt: () => [0, 0],
      chordDisplays: [],
      chordPass: { drew: () => true, renderError: undefined },
    },
    ready: phase === 'ready',
    displayPhase: phase,
    svgReady: phase !== 'loading',
    drawnCount: shapes.length,
    shapesAt: () => shapes,
    shapesTestId: TESTID,
    shapeFor: id => shapes.find(shape => shape.feature.id() === id),
    chordCell: undefined,
    hitAt: () => undefined,
    shapeAlpha: 1,
    selectedFeatureId: undefined,
    hoveredFeatureId: undefined,
    configuration,
    radiusPx,
    figureStage: stageAt(radiusPx),
    stageAt,
    clickFeature: () => {},
    shapeLabel: () => 'a shape',
    regionTooLarge: phase === 'tooLarge',
    regionTooLargeReason: '',
    zoomCanReleaseGate: true,
    openErrorDialog: () => {},
    reload: () => {},
    forceLoad: () => {},
    ...overrides,
  }
}

function attrs(display: ShapeDisplayModel) {
  const { container } = render(
    <svg>
      <ShapeDisplay display={display} />
    </svg>,
  )
  const g = container.querySelector<SVGElement>('[data-display-phase]')
  return {
    testid: g?.dataset.testid,
    id: g?.dataset.displayId,
    drawn: g?.dataset.displayDrawn,
    phase: g?.dataset.displayPhase,
  }
}

function bnd(uniqueId: string, start: number, mate: number) {
  return new SimpleFeature({
    uniqueId,
    refName: 'chr1',
    start,
    end: start + 1,
    ALT: [`C]chr1:${mate}]`],
  })
}

// the em row a status message's text sits on, under its middle shift
function lineEm(status: Element) {
  return Number.parseFloat(
    status.querySelector('text')?.getAttribute('y') ?? '',
  )
}

function chordsOf(...features: SimpleFeature[]): ChordShape[] {
  return features.map(feature => ({
    kind: 'chord',
    feature,
    ends: {
      startRadians: feature.get('start') / 1000,
      endRadians: Math.PI,
    },
    stroke: 'rgba(255,133,0,0.32)',
  }))
}

function alignment(strand: number, uniqueId: string) {
  return new SimpleFeature({
    uniqueId,
    assemblyName: 'hg38',
    refName: 'chr1',
    start: 1000,
    end: 3000,
    strand,
    mate: { assemblyName: 'mm39', refName: 'chr1', start: 2000, end: 5000 },
  })
}

function ribbonsOf(...features: SimpleFeature[]): RibbonShape[] {
  return features.map(feature => ({
    kind: 'ribbon',
    feature,
    angles:
      feature.get('strand') === -1
        ? { a1: 1, a2: 3, m1: 5, m2: 8 }
        : { a1: 1, a2: 3, m1: 8, m2: 5 },
    fill: '#4682b4',
    opacity: 1,
  }))
}

// `PENDING_DISPLAYS` (@jbrowse/browser-test-utils) is
// `[data-display-drawn="false"]`, so a display publishing only a phase is
// counted as zero pending displays rather than as one — a circular view with an
// unpainted chord track read as finished, and `displayPainted` had nothing to
// target.
test('an unpainted chord track is pending, not absent', () => {
  expect(attrs(model('loading'))).toEqual({
    testid: 'circular-chord-display',
    id: 'sv-ChordVariantDisplay',
    drawn: 'false',
    phase: 'loading',
  })
})

// the canvas holds the display's cell, so its frame is drawn when the canvas
// has painted that cell and not before; a ready display with no cell has
// nothing left to paint
test('a ready display is drawn once the canvas has painted its cell', () => {
  const cell = { kind: 'ribbon' } as ChordCell
  const drawnWith = (painted: boolean) =>
    attrs(
      model('ready', {
        chordCell: cell,
        view: {
          offsetRadians: 0,
          messageRoomPx: 180,
          messageAt: () => [0, 0] as [number, number],
          chordDisplays: [],
          chordPass: {
            drew: c => painted && c === cell,
            renderError: undefined,
          },
        },
      }),
    ).drawn
  expect(drawnWith(false)).toBe('false')
  expect(drawnWith(true)).toBe('true')
  expect(attrs(model('ready'))).toEqual({
    testid: 'circular-chord-display',
    id: 'sv-ChordVariantDisplay',
    drawn: 'true',
    phase: 'ready',
  })
})

// The states that never paint are terminal, so `painted` answers finished
// rather than pending — the rule `foundationPaintInert` states for the canvas
// families, which a capture would otherwise wait out in silence.
test('the error terminal is finished rather than pending', () => {
  expect(
    attrs(model('error', { displayError: new Error('adapter fell over') })),
  ).toEqual({
    testid: 'circular-chord-display',
    id: 'sv-ChordVariantDisplay',
    drawn: 'true',
    phase: 'error',
  })
})

function renderFailed(error: Error, reload: () => void) {
  return render(
    <svg>
      <ShapeDisplay
        display={model('error', { error, displayError: error, reload })}
      />
    </svg>,
  )
}

test('a failed chord track retries through reload', () => {
  const reload = jest.fn()
  const { getByText } = renderFailed(new Error('adapter fell over'), reload)
  fireEvent.click(getByText('Retry'))
  expect(reload).toHaveBeenCalledTimes(1)
})

test('a chord track whose error a retry cannot clear offers none', () => {
  const { queryByText } = renderFailed(
    Object.assign(new Error('Too many chords'), { regionTooLarge: true }),
    () => {},
  )
  expect(queryByText('Retry')).toBeNull()
})

test('a gated chord track is finished, says which it is and why, and force loads on a click', () => {
  const forceLoad = jest.fn()
  const display = model('tooLarge', {
    regionTooLargeReason: 'Requested too much data (83.9 MB)',
    tooLargeRelease: 'Show fewer chromosomes to see chords',
    forceLoad,
  })
  expect(attrs(display)).toEqual({
    testid: 'circular-chord-display',
    id: 'sv-ChordVariantDisplay',
    drawn: 'true',
    phase: 'tooLarge',
  })
  const { container } = render(
    <svg>
      <ShapeDisplay display={display} />
    </svg>,
  )
  expect(container.querySelector('title')?.textContent).toBe(
    'Tumor SVs: Requested too much data (83.9 MB). Show fewer chromosomes to see chords, or force load this track for the rest of the session (may be slow)',
  )
  fireEvent.click(within(container).getByRole('button', { name: 'Force load' }))
  expect(forceLoad).toHaveBeenCalledTimes(1)
})

// the banner it replaced was cut off top and bottom, its first lines with it
test('a gated track in a small circle keeps its name and button, not its advice', () => {
  const linesAt = (radiusPx: number) => {
    const { container } = render(
      <svg>
        <ShapeDisplay
          display={model('tooLarge', {
            radiusPx,
            regionTooLargeReason: 'Requested too much data (83.9 MB)',
            tooLargeRelease: 'Show fewer chromosomes to see chords',
          })}
        />
      </svg>,
    )
    return [...container.querySelectorAll('tspan')].map(t => t.textContent)
  }
  expect(linesAt(70)).toEqual([
    expect.stringMatching(/^Tumor SVs: .*…$/),
    'Force load',
  ])
  // smaller print keeps the size the reader is asked to load
  expect(linesAt(150)[0]).toBe('Tumor SVs: Requested too much data (83.9 MB)')
  const roomy = linesAt(250)
  expect(roomy[0]).toBe('Tumor SVs: Requested too much data (83.9 MB)')
  expect(roomy.slice(1, -1).join(' ')).toMatch(/^Show fewer.*\(may be slow\)$/)
})

// each one's advice ran into the next one's name and button
test('two gated tracks say what they are and offer their buttons, no advice', () => {
  const chordDisplays = [
    { id: 'a', displayPhase: 'tooLarge' as const },
    { id: 'b', displayPhase: 'tooLarge' as const },
  ]
  const { container } = render(
    <svg>
      {chordDisplays.map(({ id }) => (
        <ShapeDisplay
          key={id}
          display={model('tooLarge', {
            id,
            radiusPx: 250,
            regionTooLargeReason: 'Requested too much data (83.9 MB)',
            view: {
              offsetRadians: 0,
              messageRoomPx: 450,
              messageAt: () => [0, 0],
              chordDisplays,
              chordPass: { drew: () => true, renderError: undefined },
            },
          })}
        />
      ))}
    </svg>,
  )
  expect(
    [...container.querySelectorAll('tspan')].map(t => t.textContent),
  ).toEqual([
    'Tumor SVs: Requested too much data (83.9 MB)',
    'Force load',
    'Tumor SVs: Requested too much data (83.9 MB)',
    'Force load',
  ])
})

test("a failing and a gated track share the first one's disc, a line each", () => {
  const chordDisplays = [
    { id: 'a', displayPhase: 'error' as const },
    { id: 'b', displayPhase: 'tooLarge' as const },
    { id: 'c', displayPhase: 'error' as const },
  ]
  const view = {
    offsetRadians: 0,
    messageRoomPx: 180,
    messageAt: () => [0, 0] as [number, number],
    chordDisplays,
    chordPass: { drew: () => true, renderError: undefined },
  }
  const { container } = renderPastLoadingDelay(
    <svg>
      {chordDisplays.map(({ id, displayPhase }) => (
        <ShapeDisplay
          key={id}
          display={model(displayPhase, {
            id,
            displayError: new Error(`${id} fell over`),
            view,
          })}
        />
      ))}
    </svg>,
  )
  const [first, second, third] = container.querySelectorAll(
    '[data-display-phase]',
  )
  expect(first!.querySelector('g[opacity]')?.getAttribute('opacity')).toBe(
    '0.35',
  )
  expect(second!.querySelector('circle')).toBeNull()
  expect(third!.querySelector('circle')).toBeNull()
  expect(lineEm(second!) - lineEm(first!)).toBeCloseTo(3, 6)
  expect(lineEm(third!) - lineEm(first!)).toBeCloseTo(6, 6)
})

test("a failure's Details opens them without reaching the chord under it", () => {
  const openErrorDialog = jest.fn()
  const onFigure = jest.fn()
  const { getByText } = render(
    <svg onClick={onFigure}>
      <ShapeDisplay
        display={model('error', {
          displayError: new Error('HTTP 404'),
          openErrorDialog,
        })}
      />
    </svg>,
  )
  fireEvent.click(getByText('Details'))
  expect(openErrorDialog).toHaveBeenCalledTimes(1)
  expect(onFigure).not.toHaveBeenCalled()
})

// the disc hid the chords of every other track on the circle
test('a failed track draws no disc over the chords of one that drew', () => {
  const { container } = render(
    <svg>
      <ShapeDisplay
        display={model('error', {
          displayError: new Error('HTTP 404'),
          view: {
            offsetRadians: 0,
            messageRoomPx: 180,
            messageAt: () => [0, 0] as [number, number],
            chordDisplays: [
              { id: 'other', displayPhase: 'ready' },
              { id: 'sv', displayPhase: 'error' },
            ],
            chordPass: { drew: () => true, renderError: undefined },
          },
        })}
      />
    </svg>,
  )
  expect(container.querySelector('circle')).toBeNull()
  expect(container.querySelector('text')?.textContent).toContain('Tumor SVs')
})

test('a failure names its track, cut to the circle with the whole of it on hover', () => {
  const lineOn = (radiusPx: number) => {
    const { container } = render(
      <svg>
        <ShapeDisplay
          display={model('error', {
            radiusPx,
            displayError: new Error(
              'HTTP 404 fetching https://example.com/a/long/path/calls.vcf.gz.tbi',
            ),
          })}
        />
      </svg>,
    )
    expect(container.querySelector('title')?.textContent).toBe(
      'Tumor SVs: Error: HTTP 404 fetching https://example.com/a/long/path/calls.vcf.gz.tbi',
    )
    const line = container.querySelector('tspan')!
    return {
      text: line.textContent,
      widthPx: measureText(
        line.textContent,
        Number(line.getAttribute('font-size')),
      ),
    }
  }
  const cut = lineOn(100)
  expect(cut.text).toMatch(/^Tumor SVs: Error.*…$/)
  expect(cut.widthPx).toBeLessThanOrEqual(180)
  expect(lineOn(600).text).toMatch(/calls\.vcf\.gz\.tbi$/)
})

function renderPastLoadingDelay(ui: React.ReactElement) {
  jest.useFakeTimers()
  try {
    const result = render(ui)
    act(() => {
      jest.advanceTimersByTime(400)
    })
    return result
  } finally {
    jest.useRealTimers()
  }
}

test('a loading chord track says which phase it is in, and how far', () => {
  const { container } = renderPastLoadingDelay(
    <svg>
      <ShapeDisplay
        display={model('loading', {
          statusMessage: 'Downloading variants',
          statusProgress: 0.42,
        })}
      />
    </svg>,
  )
  expect(container.querySelector('text')?.textContent).toBe(
    'Downloading variants 42%',
  )
})

test('an indeterminate phase reads as its label, and no status as Loading', () => {
  const textOf = (overrides: ModelOverrides) =>
    renderPastLoadingDelay(
      <svg>
        <ShapeDisplay display={model('loading', overrides)} />
      </svg>,
    ).container.querySelector('text')?.textContent
  expect(textOf({ statusMessage: 'Processing features' })).toBe(
    'Processing features…',
  )
  expect(textOf({})).toBe('Tumor SVs: Loading…')
})

test('a loading track goes unnamed where its name would push out how far it is', () => {
  const textAt = (radiusPx: number) =>
    renderPastLoadingDelay(
      <svg>
        <ShapeDisplay
          display={model('loading', {
            radiusPx,
            statusMessage: 'Downloading variants',
            statusProgress: 0.42,
          })}
        />
      </svg>,
    ).container.querySelector('text')?.textContent
  expect(textAt(100)).toBe('Downloading variants 42%')
  expect(textAt(300)).toBe('Tumor SVs: Downloading variants 42%')
})

test('a second loading track adds a line under the first, not another spinner', () => {
  const chordDisplays = [
    { id: 'a', displayPhase: 'loading' as const },
    { id: 'b', displayPhase: 'loading' as const },
  ]
  const loading = (id: string, statusMessage: string) =>
    model('loading', {
      id,
      statusMessage,
      view: {
        offsetRadians: 0,
        messageRoomPx: 180,
        messageAt: () => [0, 0] as [number, number],
        chordDisplays,
        chordPass: { drew: () => true, renderError: undefined },
      },
    })
  const { container } = renderPastLoadingDelay(
    <svg>
      <ShapeDisplay display={loading('a', 'Downloading variants')} />
      <ShapeDisplay display={loading('b', 'Downloading features')} />
    </svg>,
  )
  const [first, second] = container.querySelectorAll('[data-display-phase]')
  expect(first!.querySelectorAll('circle').length).toBeGreaterThan(0)
  expect(second!.querySelector('circle')).toBeNull()
  expect(lineEm(second!) - lineEm(first!)).toBeCloseTo(3, 6)
  expect(second!.querySelector('text')?.textContent).toBe(
    'Downloading features…',
  )
})

// the canvas holds the resting shapes, so the screen draws only what it
// highlights, while the group counts every one
test('on screen only the hovered and selected shapes are paths', () => {
  const { container } = render(
    <svg>
      <ShapeDisplay
        display={model('ready', {
          shapes: ribbonsOf(
            alignment(1, 'a'),
            alignment(1, 'b'),
            alignment(-1, 'c'),
          ),
          hoveredFeatureId: 'a',
          selectedFeatureId: 'c',
        })}
      />
    </svg>,
  )
  const g = container.querySelector<SVGElement>(
    `[data-testid="${CSS.escape(TESTID)}"]`,
  )!
  expect(g.dataset.chordCount).toBe('3')
  expect(
    [...container.querySelectorAll('path')].map(p => p.dataset.testid),
  ).toEqual(['ribbon-a', 'ribbon-c'])
  expect(container.querySelector('path')!.getAttribute('d')).toMatch(/^M .* Z$/)
})

// a capture waits for the display's frame to be visible, and with nothing
// highlighted the canvas holds every shape, so the group's extent is its disc
test('on screen the renderer group spans its disc with nothing highlighted', () => {
  const { container } = render(
    <svg>
      <ShapeDisplay display={model('ready')} />
    </svg>,
  )
  const g = container.querySelector(`[data-testid="${CSS.escape(TESTID)}"]`)!
  expect(g.querySelector('circle')?.getAttribute('r')).toBe('100')
  expect(g.querySelectorAll('path')).toHaveLength(0)
})

function exported(overrides: ModelOverrides) {
  const { container } = render(
    <svg>
      <ShapePaths
        display={model('ready', overrides)}
        testid={TESTID}
        only="all"
      />
    </svg>,
  )
  return [...container.querySelectorAll('path')]
}

// a hover and a selection say where the reader's pointer was, so the export
// draws both ribbons in their resting fill
test('the export leaves a hovered or selected ribbon in its resting fill', () => {
  const fills = exported({
    shapes: ribbonsOf(alignment(1, 'a'), alignment(1, 'b')),
    hoveredFeatureId: 'a',
    selectedFeatureId: 'b',
  }).map(p => p.getAttribute('fill'))
  expect(fills).toEqual(['#4682b4', '#4682b4'])
})

test('the export dims the chords in the dimmed set, and with no set none', () => {
  const opacities = (overrides: ModelOverrides) =>
    exported({
      shapes: chordsOf(bnd('a', 100, 900), bnd('b', 200, 800)),
      ...overrides,
    }).map(p => p.getAttribute('opacity'))
  expect(opacities({})).toEqual([null, null])
  expect(opacities({ dimmedFeatureIds: new Set(['a']) })).toEqual([
    '0.15',
    null,
  ])
})

test("the export draws each chord at the display's opacity, over its color's alpha and the dimming", () => {
  const paths = exported({
    shapes: chordsOf(bnd('a', 100, 900), bnd('b', 200, 800)),
    shapeAlpha: 0.45,
    dimmedFeatureIds: new Set(['a']),
  })
  expect(paths.map(p => Number(p.getAttribute('opacity')))).toEqual([
    expect.closeTo(0.45 * 0.15),
    0.45,
  ])
  expect(paths.map(p => Number(p.getAttribute('stroke-opacity')))).toEqual([
    expect.closeTo(0.32, 2),
    expect.closeTo(0.32, 2),
  ])
})

function pairModel(overrides: ModelOverrides) {
  const [shared] = chordsOf(bnd('a', 100, 900))
  return model('ready', {
    shapes: [shared!],
    shapeFor: id => (id === 'a' || id === 'a-mate' ? shared : undefined),
    ...overrides,
  })
}

test('selecting the second record of a breakend pair draws the chord the pair shares as selected', () => {
  const { container } = render(
    <svg>
      <ShapeDisplay display={pairModel({ selectedFeatureId: 'a-mate' })} />
    </svg>,
  )
  const paths = [...container.querySelectorAll('path')]
  expect(paths.map(p => p.dataset.testid)).toEqual(['chord-a'])
  expect(paths[0]!.getAttribute('stroke')).toBe(
    resolvePalette().highlight.main.toLowerCase(),
  )
})

test('a pair hovered through one record and selected through the other draws its chord once, hovered', () => {
  const { container } = render(
    <svg>
      <ShapeDisplay
        display={pairModel({
          hoveredFeatureId: 'a',
          selectedFeatureId: 'a-mate',
        })}
      />
    </svg>,
  )
  const paths = [...container.querySelectorAll('path')]
  expect(paths).toHaveLength(1)
  expect(paths[0]!.getAttribute('stroke-width')).toBe('3')
})
