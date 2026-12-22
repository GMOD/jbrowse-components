import { loneSectionTitle } from '@jbrowse/core/ui/colorScale'
import { coarseStripHTML, getSession } from '@jbrowse/core/util'
import { getTrackName } from '@jbrowse/core/util/tracks'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type {
  LegendItem,
  LegendSection,
  LegendSpec,
} from '@jbrowse/core/ui/legendSpec'
import type { JBrowsePalette } from '@jbrowse/core/ui/palette'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * What a display on the circle offers the key: a ring composing `LegendMixin`
 * or a variant chord track painting a field answers `legendSpec` (a density
 * ramp, or the colors a field paints), and any other ring, chord track or
 * ribbon track answers the one color it paints with, or one for each of the
 * `legendSources` a ring stacks. A ring whose key takes
 * colors from the theme answers `legendSpecIn` too, for the SVG export's theme.
 */
export interface CircularLegendSource {
  legendSpec?: LegendSpec
  legendSpecIn?: (palette: JBrowsePalette) => LegendSpec
  legendColor?: string
  legendSources?: readonly { label: string; color: string }[]
}

interface LegendTrack {
  configuration: AnyConfigurationModel
  displays: ({ id: string } & CircularLegendSource)[]
}

export interface CircularLegendHost extends IStateTreeNode {
  tracks: LegendTrack[]
}

function isSwatch(item: LegendItem) {
  return item.color !== undefined || item.swatches !== undefined
}

/**
 * A track's part of the key: one row named by the track for a ramp or a single
 * color, else the sections of colors its display paints, titled by the track.
 */
function keyFor(
  display: CircularLegendSource,
  name: string,
  id: string,
  palette: JBrowsePalette | undefined,
): { row?: LegendItem; sections: LegendSection[] } {
  const spec =
    (palette && display.legendSpecIn?.(palette)) ?? display.legendSpec
  const sections = spec?.sections ?? []
  const ramp = sections.flatMap(s => s.items).find(item => item.gradient)
  if (ramp) {
    return { row: { ...ramp, label: name }, sections: [] }
  }
  const painted = sections.filter(s => s.items.some(isSwatch))
  const [only, ...rest] = painted.flatMap(s => s.items.filter(isSwatch))
  if (only && rest.length > 0) {
    return {
      sections: painted.map(s => ({
        ...s,
        id: `${id}-${s.id}`,
        title: s.title ? `${name}: ${s.title}` : name,
      })),
    }
  }
  if (!only && display.legendSources?.length) {
    return {
      sections: [{ id, title: name, items: [...display.legendSources] }],
    }
  }
  const color = only?.color ?? display.legendColor
  return {
    row: color === undefined ? undefined : { label: name, color },
    sections: [],
  }
}

/**
 * The circle's key, since a ring or a chord carries no label of its own: a row
 * per single-color or ramp track, then a section per track coloring by a field.
 * Given a palette, the key is the SVG export's, in that theme, without the
 * tracks whose displays are in `undrawnIds`.
 */
export function circularLegendSpec(
  view: CircularLegendHost,
  palette?: JBrowsePalette,
  undrawnIds: readonly string[] = [],
): LegendSpec {
  const session = getSession(view)
  const keys = view.tracks.flatMap(track => {
    const display = track.displays[0]
    const name = coarseStripHTML(getTrackName(track.configuration, session))
    return display && !undrawnIds.includes(display.id)
      ? [keyFor(display, name, display.id, palette)]
      : []
  })
  const rows = keys.flatMap(k => (k.row ? [k.row] : []))
  return {
    sections: [
      ...(rows.length ? [{ id: 'tracks', items: rows }] : []),
      ...keys.flatMap(k => k.sections),
    ],
  }
}

/**
 * The circle's key over `sections`: a lone section's title heads the box, as a
 * lone scale's does on a linear view, since a section's own title shows only
 * beside another's.
 */
export function circularKey(sections: LegendSection[]): LegendSpec {
  return { title: loneSectionTitle(sections), sections }
}
