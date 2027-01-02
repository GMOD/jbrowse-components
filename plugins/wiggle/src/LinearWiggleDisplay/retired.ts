import { refuseOnWrite } from '@jbrowse/core/configuration'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  RETIRED_ROW_STATE_KEYS,
  liftRetiredRowState,
} from '@jbrowse/display-kit/retiredSettings'
import { valueScaleOf } from '@jbrowse/wiggle-core'

import {
  WIGGLE_NEG_COLOR_DEFAULT,
  WIGGLE_POS_COLOR_DEFAULT,
} from '../colorDefaults.ts'
import { WIGGLE_Y_PATHS } from '../shared/wiggleYPaths.ts'

import type {
  DisplayEntry,
  RetiredDisplayState,
  RetiredDisplayType,
} from '@jbrowse/core/pluggableElementTypes'

const isRecord = (v: unknown): v is DisplayEntry =>
  !!v && typeof v === 'object' && !Array.isArray(v)

// Lifts that may each write `encoding`, merged member by member, the first
// winning where two write the same one
function merged(...lifts: DisplayEntry[]): DisplayEntry {
  const out: DisplayEntry = {}
  for (const lift of lifts) {
    for (const [key, value] of Object.entries(lift)) {
      const held = out[key]
      out[key] =
        held === undefined
          ? value
          : isRecord(held) && isRecord(value)
            ? merged(held, value)
            : held
    }
  }
  return out
}

// v4.3.0's multi-wiggle renderings, each a plot and a layout at once
const MULTI_RENDERINGS: Record<string, readonly [string, string]> = {
  multirowxy: ['xyplot', 'source'],
  multirowdensity: ['density', 'source'],
  multirowline: ['line', 'source'],
  multiline: ['line', ''],
  xyplot: ['xyplot', ''],
}

/**
 * A `MultiLinearWiggleDisplay` entry's rendering as the plot it drew and
 * whether its sources took a row each.
 *
 * A `rows.field` the entry spells wins, so a folded entry folds to itself: a
 * session track's entry keeps the retired type and meets the fold again.
 */
export function foldMultiWiggleRendering(entry: DisplayEntry): DisplayEntry {
  const rendering = entry.defaultRendering
  const hit =
    typeof rendering === 'string' ? MULTI_RENDERINGS[rendering] : undefined
  if (!hit) {
    return entry
  }
  const [plot, field] = hit
  const { rows } = entry
  return {
    ...entry,
    defaultRendering: plot,
    rows: isRecord(rows)
      ? { field, ...rows }
      : typeof rows === 'string'
        ? rows
        : field,
  }
}

// The GC content display drew this display over a GCContentAdapter. Its
// window and step stay on the entry here for the GC plugin's track handler,
// which moves them onto the adapter that computes them.
export const retiredTypes: RetiredDisplayType[] = [
  {
    type: 'MultiLinearWiggleDisplay',
    migrate: foldMultiWiggleRendering,
    values: { defaultRendering: Object.keys(MULTI_RENDERINGS) },
  },
  { type: 'LinearGCContentDisplay' },
  { type: 'LinearGCContentTrackDisplay' },
]

const SAME_NAME = ['displayCrossHatches']

const COLOR_KEYS = ['color', 'posColor', 'negColor']

// None of this display's colors takes a callback (ADR-155), which v4's did
function withoutColorCallbacks(
  settings: DisplayEntry,
  at: string,
  owner = 'A quantitative display',
) {
  const callbacks = COLOR_KEYS.filter(key => isJexl(settings[key]))
  for (const key of callbacks) {
    refuseOnWrite(
      `${owner}: ${at}${key} is a callback, which v5's quantitative colors do not take`,
    )
  }
  return Object.fromEntries(
    Object.entries(settings).filter(([key]) => !callbacks.includes(key)),
  )
}

// v4's two colors are the pair about the origin, which bars draw solid either
// side of it and a density plot fades to from white, as v4's renderers did.
function colorOf({ color, posColor, negColor }: DisplayEntry) {
  return typeof color === 'string'
    ? { encoding: { color: { value: color } } }
    : typeof posColor === 'string' || typeof negColor === 'string'
      ? {
          encoding: {
            color: {
              scale: {
                range: [
                  typeof negColor === 'string'
                    ? negColor
                    : WIGGLE_NEG_COLOR_DEFAULT,
                  typeof posColor === 'string'
                    ? posColor
                    : WIGGLE_POS_COLOR_DEFAULT,
                ],
              },
            },
          },
        }
      : {}
}

// v4's `summaryScoreMode`, which named the mean `avg`, the bin's extremes
// `min` and `max`, and drew `whiskers` as the mean inside its min and max
function summaryOf(mode: unknown): DisplayEntry {
  const field = (y: string) => ({ encoding: { y: { field: y } } })
  return typeof mode !== 'string'
    ? {}
    : mode === 'whiskers'
      ? { ...field('score'), mark: { extent: 'min-max' } }
      : {
          ...field(
            mode === 'min' ? 'minScore' : mode === 'max' ? 'maxScore' : 'score',
          ),
          mark: { extent: 'none' },
        }
}

// The renderers a v4 config's `renderers` block could configure
const V4_RENDERERS = ['XYPlotRenderer', 'LinePlotRenderer', 'DensityRenderer']

/**
 * v4's `renderers` block, as the display's `retired` reads it: its colors
 * become `encoding.color` and its `summaryScoreMode` `encoding.y.field` and
 * `mark.extent`, and everything else in it is let go. The scale slots beside it are
 * `retiredScaleSpellings`, and a display-level `color`, `posColor` or
 * `negColor` lifts as the display state it was, through `retiredState`.
 */
export const retiredConfigSpellings = {
  renderers: (renderers: unknown, owner?: string) => {
    const block = isRecord(renderers) ? renderers : {}
    const named = V4_RENDERERS.flatMap((name): DisplayEntry[] => {
      const settings = block[name]
      if (!isRecord(settings)) {
        return []
      }
      const { color, ...rest } = withoutColorCallbacks(
        settings,
        `renderers.${name}.`,
        owner,
      )
      // a DensityRenderer's one color is what its cells faded to
      return typeof color === 'string'
        ? name === 'DensityRenderer'
          ? [{ ...rest, posColor: color, negColor: color }]
          : [{ ...rest, color }]
        : [rest]
    })
    return merged(
      named
        .map(r => summaryOf(r.summaryScoreMode))
        .find(a => 'encoding' in a) ?? {},
      named.map(colorOf).find(lifted => 'encoding' in lifted) ?? {},
    )
  },
}

// `rendererTypeNameState` is the plot a reader picked, which on a multi
// display the retired type's fold splits into a plot and a layout.
export const retiredState: RetiredDisplayState = {
  keys: [
    'rendererTypeNameState',
    'scale',
    'autoscale',
    'constraints',
    'color',
    'posColor',
    'negColor',
    'summaryScoreMode',
    'resolution',
    'showSidebar',
    ...SAME_NAME,
    ...RETIRED_ROW_STATE_KEYS,
  ],
  lift: (instance, owner) =>
    merged(
      typeof instance.rendererTypeNameState === 'string'
        ? { defaultRendering: instance.rendererTypeNameState }
        : {},
      valueScaleOf(WIGGLE_Y_PATHS.members)(instance),
      colorOf(withoutColorCallbacks(instance, '', owner)),
      summaryOf(instance.summaryScoreMode),
      instance.resolution === undefined
        ? {}
        : { data: { resolution: instance.resolution } },
      Object.fromEntries(
        SAME_NAME.filter(k => instance[k] !== undefined).map(k => [
          k,
          instance[k],
        ]),
      ),
      // the multi display's "Show sidebar": its score axes and key, the row
      // labels staying
      instance.showSidebar === false
        ? {
            encoding: { y: { axis: { show: false } } },
            legend: { show: false },
          }
        : {},
      liftRetiredRowState(instance),
    ),
}
