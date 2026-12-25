import { SimpleFeature } from '@jbrowse/core/util'
import { junctionRecordOf } from '@jbrowse/core/util/svAlt'
import { types } from '@jbrowse/mobx-state-tree'
import { waitFor } from '@testing-library/react'

import { makeOffscreenLayout } from '../util.ts'
import { variantPaths } from './Variants.tsx'
import { drawnVariantJunctions } from './connectedJunctions.ts'

import type { OverlayContext } from './overlayUtils.tsx'
import type { Feature } from '@jbrowse/core/util'

function pathsOf(ctx: OverlayContext) {
  return variantPaths(drawnVariantJunctions(ctx), ctx)
}

const deletion = new SimpleFeature({
  uniqueId: 'del',
  refName: 'chr1',
  start: 99,
  end: 100,
  ALT: ['<DEL>'],
  INFO: { END: [500] },
})

function context(reversed = false) {
  return {
    session: {},
    match: {
      kind: 'variant',
      layoutMatches: [
        [
          {
            record: junctionRecordOf(deletion),
            layouts: [[99, 10, 100, 20]],
          },
        ],
      ],
    },
    tracks: [{ minimized: false, displays: [{}] }],
    layouts: [{ width: 1000, bpPerPx: 1 }],
    getX: (_level: number, _refName: string, coord: number) => ({
      x: coord,
      reversed,
    }),
    getY: () => 20,
    assemblies: [undefined],
  } as unknown as OverlayContext
}

function oneRowContext(feature: SimpleFeature, layout: number[]) {
  return {
    ...context(),
    match: {
      kind: 'variant',
      layoutMatches: [
        [{ record: junctionRecordOf(feature), layouts: [layout] }],
      ],
    },
  } as unknown as OverlayContext
}

// The overlay draws what the panel does not: a symbolic call's glyph runs to
// its END, so inside one row the glyph is the link.
test('a call whose glyph reaches its mate end draws no curve in its row', () => {
  const spanning = new SimpleFeature({
    uniqueId: 'del-span',
    refName: 'chr1',
    start: 99,
    end: 500,
    ALT: ['<DEL>'],
    INFO: { END: [500] },
  })
  expect(pathsOf(oneRowContext(spanning, [99, 10, 500, 20]))).toEqual([])
})

test('a breakend whose mate lies in the same row is drawn', () => {
  const breakend = new SimpleFeature({
    uniqueId: 'bnd',
    refName: 'chr1',
    start: 99,
    end: 100,
    ALT: ['N[chr1:500['],
  })
  expect(pathsOf(oneRowContext(breakend, [99, 10, 100, 20]))).toHaveLength(1)
})

// A deletion's start keeps the sequence to its left, so its tick points left
// on a forward row and right on a reversed one.
test('a tick takes the orientation of the region its end is placed in', () => {
  const forward = pathsOf(context(false))[0]!.path
  const reversed = pathsOf(context(true))[0]!.path
  expect(forward.startsWith('M 79 20')).toBe(true)
  expect(reversed.startsWith('M 119 20')).toBe(true)
})

// Two rows, the deletion's start on one and its END on the other, with a layout
// box spanning the glyph (top 10) and the labels under it (to 40). Rows sit
// 100px apart, and the stub reads a box's `at` the way computeOverlayY does.
function twoRowContext(nearLevel: number) {
  const ctx = context()
  return {
    ...ctx,
    match: {
      kind: 'variant',
      layoutMatches: [
        [
          {
            record: junctionRecordOf(deletion),
            layouts: [
              [99, 10, 100, 40],
              [99, 10, 100, 40],
            ],
          },
        ],
      ],
    },
    getX: (level: number, _refName: string, coord: number) =>
      (coord < 300 ? nearLevel : 1 - nearLevel) === level
        ? { x: coord, reversed: false }
        : undefined,
    tracks: [
      { minimized: false, displays: [{}] },
      { minimized: false, displays: [{}] },
    ],
    layouts: [
      { width: 1000, bpPerPx: 1 },
      { width: 1000, bpPerPx: 1 },
    ],
    getY: (level: number, [, top, , bottom]: readonly number[], at = 0.5) =>
      level * 100 + top! + (bottom! - top!) * at,
    assemblies: [undefined, undefined],
  } as unknown as OverlayContext
}

function pathYs(path: string) {
  return [...path.matchAll(/[ML] [\d.]+ ([\d.]+)/g)].map(m => Number(m[1]))
}

// The labels hang under the glyph, so a connector meeting the box's middle ran
// through them: the line leaves a breakend at the box edge facing its mate.
test('a connector to a row below leaves from under the labels', () => {
  const [path] = pathsOf(twoRowContext(0))
  expect(pathYs(path!.path).slice(0, 2)).toEqual([40, 40])
})

test('a connector to a row above leaves from the glyph top', () => {
  const [path] = pathsOf(twoRowContext(1))
  expect(pathYs(path!.path).slice(0, 2)).toEqual([110, 110])
})

const descriptions = { INFO: { END: { Description: 'End position' } } }

// the record as the adapter holds it, which the overlay's slim copy is not
const record = {
  uniqueId: 'del',
  refName: 'chr1',
  start: 99,
  end: 100,
  REF: 'A',
  ALT: ['<DEL>'],
  QUAL: 60,
  INFO: { END: [500], SVTYPE: ['DEL'] },
  samples: { S1: { GT: ['0/1'] } },
}

// what either display answers on a VariantTrack, which declares this widget
const VARIANT_TRACK_WIDGET = {
  type: 'VariantFeatureWidget',
  id: 'variantFeature',
}

// a variant track's row is drawn by either display, and each one's
// `selectFeature` takes something different
const LinearVariantDisplay = types
  .model('LinearVariantDisplay', {})
  .views(() => ({
    get adapterConfig() {
      return { type: 'VcfTabixAdapter' }
    },
    get featureWidgetType() {
      return VARIANT_TRACK_WIDGET
    },
  }))
  .actions(() => ({
    selectFeature(_feature: Feature) {},
  }))

const LinearMarkDisplay = types
  .model('LinearMarkDisplay', {})
  .views(() => ({
    get adapterConfig() {
      return { type: 'VcfTabixAdapter' }
    },
    get featureWidgetType() {
      return VARIANT_TRACK_WIDGET
    },
  }))
  .actions(() => ({
    selectFeature(_hit: { regionIndex: number }) {},
  }))

function sessionWith(
  Display: typeof LinearVariantDisplay | typeof LinearMarkDisplay,
  // the adapter finds no record with the id over its first base
  idMiss = false,
) {
  const opened: unknown[][] = []
  const Session = types
    .model({
      configuration: types.frozen({}),
      view: types
        .model({
          width: 800,
          assemblyNames: types.frozen(['hg38']),
          track: types.model({
            configuration: types.frozen({ trackId: 'calls' }),
            rpcSessionId: 'rpc',
            display: Display,
          }),
        })
        .actions(() => ({
          setWidth() {},
        })),
    })
    .volatile(() => ({
      rpcManager: {
        call: async (
          _sessionId: string,
          method: string,
          args: { featureId?: string },
        ) =>
          method === 'GetBasicFeatureDetails'
            ? {
                feature:
                  !idMiss && args.featureId === record.uniqueId
                    ? record
                    : undefined,
              }
            : method === 'CoreGetFeatures'
              ? [new SimpleFeature(record)]
              : descriptions,
      },
      assemblyManager: { get: () => undefined },
      widgets: new Map(),
    }))
    .actions(() => ({
      setSelection() {},
      openWidget(...args: unknown[]) {
        opened.push(args)
      },
    }))
  return {
    session: Session.create({ view: { track: { display: {} } } }),
    opened,
  }
}

test.each([
  ['LinearVariantDisplay', false, LinearVariantDisplay],
  ['LinearMarkDisplay', false, LinearMarkDisplay],
  ['LinearVariantDisplay', true, LinearVariantDisplay],
])(
  'clicking a call drawn by a %s opens the variant widget on the full record, with its view, track and descriptions (id lookup missing: %s)',
  async (_name, idMiss, Display) => {
    const { session, opened } = sessionWith(Display, idMiss)
    const { track } = session.view
    const [spec] = pathsOf({
      ...context(),
      tracks: [{ minimized: false, displays: [track.display] }],
    } as unknown as OverlayContext)
    spec!.openWidget!()
    await waitFor(() => {
      expect(opened).toHaveLength(1)
    })
    expect(opened[0]).toEqual([
      'VariantFeatureWidget',
      'variantFeature',
      expect.objectContaining({
        featureData: expect.objectContaining({
          uniqueId: 'del',
          REF: 'A',
          samples: { S1: { GT: ['0/1'] } },
        }),
        view: session.view,
        track,
        descriptions,
      }),
    ])
  },
)

// A panel keeps its whole contig as displayed regions, so another call on the
// contig is placed in both rows, far to either side of the window, and a line
// between those ends would cross the view.
describe('a connector with an end on screen', () => {
  const call = (id: string, start: number, alt: string) =>
    junctionRecordOf(
      new SimpleFeature({
        uniqueId: id,
        name: id,
        refName: 'chr1',
        start,
        end: start + 1,
        ALT: [alt],
      }),
    )
  const near = call('b', 1000, 'N]chr1:51001]')
  const far = call('m', 51_000, 'N]chr1:1001]')
  const BOXES = [
    [0, 10, 1, 40],
    [0, 10, 1, 40],
  ]
  // the near end is in the upper row's window or beside it, the far end in the
  // lower one's, and the other window lies far off either
  function ctxAt(nearX: number, farX: number) {
    return {
      ...context(),
      match: {
        kind: 'variant',
        layoutMatches: [
          [
            { record: near, layouts: BOXES },
            { record: far, layouts: BOXES },
          ],
        ],
      },
      tracks: [
        { minimized: false, displays: [{}] },
        { minimized: false, displays: [{}] },
      ],
      layouts: [
        { width: 1000, bpPerPx: 1 },
        { width: 1000, bpPerPx: 1 },
      ],
      getX: (level: number, _refName: string, coord: number) => ({
        x:
          coord < 10_000 ? nearX - level * 50_000 : farX + (1 - level) * 50_000,
        reversed: false,
      }),
      getY: (level: number) => level * 100,
      assemblies: [undefined, undefined],
    } as unknown as OverlayContext
  }

  test('is drawn when both ends are in view', () => {
    expect(pathsOf(ctxAt(300, 600))).toHaveLength(1)
  })

  test('is drawn when one end is off screen', () => {
    expect(pathsOf(ctxAt(300, 5000))).toHaveLength(1)
    expect(pathsOf(ctxAt(-4000, 600))).toHaveLength(1)
  })

  test('is not drawn when both ends are off screen, even across the view', () => {
    expect(pathsOf(ctxAt(-4000, 5000))).toEqual([])
  })

  test('is not drawn when both ends are off screen in a display with no layout', () => {
    const ctx = ctxAt(-4000, 5000)
    const offscreen = makeOffscreenLayout(0, 1)
    expect(
      pathsOf({
        ...ctx,
        match: {
          kind: 'variant',
          layoutMatches: [
            [
              { record: near, layouts: [offscreen, offscreen] },
              { record: far, layouts: [offscreen, offscreen] },
            ],
          ],
        },
      } as unknown as OverlayContext),
    ).toEqual([])
  })
})
