import { fitDrops, fitLadderNote, labelFitHints } from './fitNotes.ts'

import type { FitStage } from './fitLadder.ts'

const stage = (
  level: FitStage['level'],
  scale = 1,
  { fixed = false, bodyScale = 1 } = {},
): Pick<
  FitStage,
  | 'level'
  | 'scale'
  | 'bodyScale'
  | 'showLabels'
  | 'showDescriptions'
  | 'dropBelowLabelRows'
> => ({
  level,
  scale,
  bodyScale,
  showLabels: level !== 'bodies' && level !== 'bare',
  showDescriptions:
    level === 'full' ||
    level === 'descriptions' ||
    (level === 'isoforms' && fixed),
  dropBelowLabelRows: level === 'bare',
})

const drops = (
  at: ReturnType<typeof stage>,
  showLabels: boolean,
  showDescriptions: boolean,
  labelRoomFactor = 1,
) =>
  fitDrops(
    at,
    { name: showLabels, description: showDescriptions, subfeature: true },
    { labelRoomFactor },
    false,
    undefined,
  )

describe('fitDrops', () => {
  it('reports nothing at the full rung', () => {
    expect(drops(stage('full'), true, true)).toEqual({
      names: 'none',
      descriptions: 'none',
      subfeatureLabels: false,
      squeezePct: undefined,
    })
  })

  it('counts only the label kinds the settings reserved', () => {
    expect(drops(stage('labels'), true, false).descriptions).toBe('none')
    expect(drops(stage('bodies'), false, false)).toEqual({
      names: 'none',
      descriptions: 'none',
      subfeatureLabels: false,
      squeezePct: undefined,
    })
  })

  it('reports nothing when a fixed track trims isoforms', () => {
    expect(
      fitDrops(
        stage('isoforms', 1, { fixed: true }),
        { name: true, description: true, subfeature: true },
        undefined,
        false,
        undefined,
      ),
    ).toEqual({
      names: 'none',
      descriptions: 'none',
      subfeatureLabels: false,
      squeezePct: undefined,
    })
  })

  it('reports the below-label rows dropped at the bare rung', () => {
    expect(drops(stage('bare'), true, false)).toMatchObject({
      names: 'all',
      subfeatureLabels: true,
    })
    expect(drops(stage('bare'), false, false).subfeatureLabels).toBe(true)
  })

  it('reports no names hidden at a decimated factor of 0', () => {
    expect(drops(stage('decimated'), true, false, 0).names).toBe('none')
    expect(fitLadderNote(drops(stage('decimated'), true, false, 0))).toBe(
      undefined,
    )
    expect(drops(stage('decimated'), true, false, 0.5).names).toBe('some')
  })

  it('walks names from some to all down the ladder', () => {
    expect(drops(stage('decimated'), true, true)).toMatchObject({
      names: 'some',
      descriptions: 'all',
    })
    expect(drops(stage('bodies'), true, true)).toMatchObject({
      names: 'all',
      descriptions: 'all',
    })
  })

  it('reports a squeeze only when it rounds below 100%', () => {
    expect(drops(stage('bodies', 0.384), false, false).squeezePct).toBe(38)
    expect(drops(stage('bodies', 0.999), false, false).squeezePct).toBe(
      undefined,
    )
    expect(drops(stage('full', 1.5), false, false).squeezePct).toBe(undefined)
  })

  it('counts the bodies the thinned rung shortened as a squeeze', () => {
    const thinned = drops(stage('thinned', 1, { bodyScale: 0.6 }), true, false)
    expect(thinned.names).toBe('none')
    expect(thinned.squeezePct).toBe(60)
  })
})

it('counts some descriptions hidden only where the cutoff dropped any', () => {
  const at = (factor: number) =>
    fitDrops(
      stage('descriptions'),
      { name: true, description: true, subfeature: false },
      undefined,
      false,
      factor,
    )
  expect(fitLadderNote(at(0))).toBeUndefined()
  expect(fitLadderNote(at(0.5))).toBe('some descriptions hidden')
  expect(labelFitHints(at(0.5)).descriptions).toBe('some hidden to fit')
})

describe('fitLadderNote', () => {
  it('is absent when the ladder gave nothing up', () => {
    expect(fitLadderNote(drops(stage('full'), true, true))).toBeUndefined()
  })

  it('names what went and the lever that brings it back', () => {
    expect(fitLadderNote(drops(stage('labels'), true, true))).toBe(
      'descriptions hidden',
    )
    expect(fitLadderNote(drops(stage('decimated'), true, true))).toBe(
      'some names + descriptions hidden',
    )
    expect(fitLadderNote(drops(stage('bodies', 0.5), true, false))).toBe(
      'names hidden, squeezed to 50%',
    )
    expect(fitLadderNote(drops(stage('bodies', 0.5), false, false))).toBe(
      'squeezed to 50%',
    )
    expect(fitLadderNote(drops(stage('bare'), true, false))).toBe(
      'names + subfeature labels hidden',
    )
  })
})

describe('labelFitHints', () => {
  it('is absent when the ladder gave nothing up', () => {
    expect(labelFitHints(drops(stage('full'), true, true))).toEqual({
      names: undefined,
      descriptions: undefined,
    })
  })

  it('says on each checkbox which of its labels went', () => {
    expect(labelFitHints(drops(stage('labels'), true, true))).toEqual({
      names: undefined,
      descriptions: 'hidden to fit',
    })
    expect(labelFitHints(drops(stage('decimated'), true, false))).toEqual({
      names: 'some hidden to fit',
      descriptions: undefined,
    })
    expect(labelFitHints(drops(stage('bodies'), true, true))).toEqual({
      names: 'hidden to fit',
      descriptions: 'hidden to fit',
    })
    expect(labelFitHints(drops(stage('labels'), false, true))).toEqual({
      names: undefined,
      descriptions: 'hidden to fit',
    })
  })

  it('leaves the subfeature-label drop to the track-sizing note', () => {
    expect(labelFitHints(drops(stage('bare'), false, false))).toEqual({
      names: undefined,
      descriptions: undefined,
    })
  })
})
