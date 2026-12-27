import { readConfObject } from '@jbrowse/core/configuration'

import { laneGenome } from './copyLane.ts'
import { laneTreeProblems } from './laneTree.ts'
import { laneRowsOf, readRowSpans, rowSpanProblems } from './rowSpans.ts'

import type { LaneAssemblies } from './copyLane.ts'
import type { RowSpanContext, RowSpanHost, rowSpanViews } from './rowSpans.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

export type LaneRowProblemHost = Pick<
  RowSpanHost,
  'laneKey' | 'anchorAssemblyName' | 'lgv'
> &
  Pick<ReturnType<typeof rowSpanViews>, 'anchorSpan'> & {
    laneAssemblies: Pick<LaneAssemblies, 'has'>
    listedLanes: readonly string[]
    filedLanes: readonly string[]
    loadedContigOf: RowSpanContext['contigOf']
  }

export function laneRowProblemViews(self: LaneRowProblemHost) {
  const genomeKey = (lane: string) => self.laneKey(laneGenome(lane))
  return {
    /**
     * #method
     * each `rows` setting of `conf` that cannot draw as written: a `rows.tree`
     * that does not read, and each `rows.spans` value `rowSpanProblems` names,
     * a lane name `inFile` answers to being known
     */
    rowProblemsOf(
      conf: AnyConfigurationModel,
      inFile: (lane: string) => boolean = () => false,
    ): string[] {
      const anchor = self.laneKey(self.anchorAssemblyName)
      return [
        ...laneTreeProblems(
          readConfObject(laneRowsOf(conf), ['tree', 'newick']),
        ),
        ...rowSpanProblems(readRowSpans(conf), {
          isAnchor: lane => self.laneKey(lane) === anchor,
          laneKnown: lane => {
            const key = genomeKey(lane)
            return (
              inFile(lane) ||
              self.laneAssemblies.has(laneGenome(lane)) ||
              [...self.listedLanes, ...self.filedLanes].some(
                name => genomeKey(name) === key,
              )
            )
          },
          contigOf: (lane, refName) => self.loadedContigOf(lane, refName),
        }),
      ]
    },
    /**
     * #getter
     * where the anchor's `rows.spans` stretch is on no displayed region,
     * which leaves every spanned row undrawn
     */
    get anchorSpanNotices(): string[] {
      const span = self.anchorSpan
      const shown =
        !span ||
        self.lgv.displayedRegions.some(
          r =>
            r.refName === span.refName &&
            r.start < span.end &&
            r.end > span.start,
        )
      return shown
        ? []
        : [
            `rows.spans: the anchor's span on ${span.refName} is in no displayed region, so the spanned rows draw nothing here`,
          ]
    },
  }
}
