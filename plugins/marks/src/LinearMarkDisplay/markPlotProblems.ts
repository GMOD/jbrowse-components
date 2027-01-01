import { markPlotSettingsOf } from './markPlot.ts'
import { markProblems, problemText } from './markProblems.ts'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

/**
 * The rule list over a config holding a mark display's `marks` and
 * `encoding.y`, as lines: the mark display's own, or an entry of a display
 * that draws one plot per entry. Apart from `markPlot.ts`, which the plugin
 * loads at startup and the rule list should not.
 */
export function markPlotProblems(
  conf: AnyConfigurationModel,
  samplesTable = false,
) {
  return markProblems(markPlotSettingsOf(conf, samplesTable)).map(problemText)
}
