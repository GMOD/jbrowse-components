import { keyedValueInForce } from '@jbrowse/core/configuration'
import { scaleEndsOf } from '@jbrowse/core/util/colorScale'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import { confNodeAt } from '@jbrowse/wiggle-core'

import { markProblems, problemText } from './markProblems.ts'
import { NORMAL_ROW_PROPORTION } from './markVocabulary.ts'
import { MARK_Y_PATHS } from './markYPaths.ts'
import { ROW_GROUP_FIELD } from './rowGroups.ts'

import type {
  AxisSnapshot,
  FacetSnapshot,
  MarkSnapshot,
  PlotSnapshot,
  RowsSnapshot,
  StepSnapshot,
} from './markProblems.ts'
import type { AnyConfigurationModel, Plot } from '@jbrowse/core/configuration'

/**
 * A partial plot as the user typed it, the display's `plot` (core's `Plot`):
 * a key left out is left alone, and `null` resets that setting.
 */
export type MarkPlot = Plot

/** Each feature's span as a line, and its blocks over it. */
export const SPLICED_MARKS: MarkSnapshot[] = [
  { mark: { type: 'rect', height: { band: 0 } } },
  {
    mark: { type: 'rect', height: { band: NORMAL_ROW_PROPORTION } },
    transform: [{ type: 'flatten', keepEmpty: true }],
  },
]

/** "Edit plot..."'s example for the spliced marks, as the dialog takes it. */
export const SPLICED_PLOT_EXAMPLE = JSON.stringify({ marks: SPLICED_MARKS })

/** What "Edit plot..." lists above the text, one line each. */
export const MARK_PLOT_EXAMPLES = [
  {
    plot: '{"marks":[{"mark":"point","encoding":{"y":"score","color":{"field":"strand"}}}]}',
    description: 'a point per feature at its score, colored by strand',
  },
  {
    plot: '{"facet":{"field":"tags.HP","transform":[{"type":"pileup"}]},"marks":[{"mark":"rect"}]}',
    description: 'one band per haplotype, each packed on its own',
  },
  {
    plot: SPLICED_PLOT_EXAMPLE,
    description:
      "each feature's blocks joined by a line, as BED12 rows and transcripts draw",
  },
  {
    plot: '{"marks":[{"mark":"bar","transform":[{"type":"bin","step":"auto"},{"type":"aggregate","ops":[{"op":"count"}]}],"minBpPerPx":100}]}',
    description: 'a count per zoom-following bin, drawn only zoomed out',
  },
  { plot: '{"facet":null}', description: 'stop faceting' },
]

/** A plot the schema has lifted, typed as the rule list reads it. */
export interface MarkPlotSettings extends PlotSnapshot {
  marks: MarkSnapshot[]
  transform: StepSnapshot[]
}

/**
 * The row attributes a config gives its rows: `group` where `rows.groups`
 * declares any.
 */
export function rowAttributesOf(
  conf: AnyConfigurationModel,
): readonly string[] {
  const { rows } = getSnapshot<{ rows?: { groups?: unknown[] } }>(conf)
  return rows?.groups?.length ? [ROW_GROUP_FIELD] : []
}

/**
 * The settings the rule list reads off a lifted config: the marks drawn, a
 * default plot's included, the rows with their field in force, the
 * snapshot's other three, and beside them the row attributes the rows carry
 * and the display's own `encoding.color`. `samplesTable` is the adapter's to
 * say.
 */
export function markPlotSettingsOf(
  conf: AnyConfigurationModel,
  samplesTable = false,
): MarkPlotSettings {
  const node = conf as unknown as Record<string, AnyConfigurationModel>
  const snapshot = getSnapshot<
    Record<string, unknown> & { encoding?: { color?: PlotSnapshot['color'] } }
  >(conf)
  return {
    marks: getSnapshot(node.marks!) as MarkSnapshot[],
    filter: snapshot.filter,
    transform: (snapshot.transform ?? []) as StepSnapshot[],
    facet: snapshot.facet as FacetSnapshot | undefined,
    rows: keyedValueInForce(node.rows, snapshot.rows) as
      | RowsSnapshot
      | undefined,
    axis: axisOf(conf),
    rowAttributes: rowAttributesOf(conf),
    samplesTable,
    color: snapshot.encoding?.color,
  }
}

/**
 * The rule list over a config holding a mark display's `marks` and
 * `encoding.y`, as lines: the mark display's own, or an entry of a display
 * that draws one plot per entry.
 */
export function markPlotProblems(
  conf: AnyConfigurationModel,
  samplesTable = false,
) {
  return markProblems(markPlotSettingsOf(conf, samplesTable)).map(problemText)
}

function axisOf(conf: AnyConfigurationModel): AxisSnapshot {
  const scalePath = MARK_Y_PATHS.members.fence.slice(0, -1)
  const fence = MARK_Y_PATHS.members.fence.at(-1)!
  const scale = getSnapshot<Record<string, unknown>>(
    confNodeAt(conf, scalePath),
  )
  return {
    where: scalePath.join('.'),
    fence,
    ends: scaleEndsOf(name => scale[name], fence),
  }
}
