import { getSession } from '@jbrowse/core/util'
import { getRpcSessionId } from '@jbrowse/core/util/tracks'

import { junctionFromFeature } from './walkBreakendChain.ts'

import type { FindJunctionsNear, Junction } from './walkBreakendChain.ts'
import type { FieldPredicate } from '@jbrowse/core/util/fieldPredicate'
import type { IStateTreeNode } from '@jbrowse/mobx-state-tree'

/**
 * The `findJunctionsNear` a display hands `launchBreakpointSplitView`, so its
 * dialog can offer to open a whole chain of co-located junctions. Any model
 * exposing an `adapterConfig` over a record-bearing file can supply one.
 *
 * Queries the ADAPTER, since the loci a chain hops to are off screen.
 *
 * It answers with the records filed AT the window, not every record with an end
 * there: a BND filed at chr1 naming a mate on chr2 is unreachable from chr2.
 * Reciprocal BND pairs and adapters filing a row under both contigs
 * (`BedpeAdapter`, `StarFusionAdapter`) cover that. A record with neither (a
 * filtered VCF missing one mate, a one-record `<TRA>`) ends the chain early:
 * finding it by its mate coordinate would scan the whole callset, which may be
 * a germline VCF of millions of records.
 *
 * `filters` are the display's record predicates, so a hop skips a record the
 * track hides. A window off screen is no display's, so this cannot read a
 * display's `junctionRecords`, and it reads no genotype: a site field
 * (`minorAlleleFrequency`, `missingness`) cannot be among them.
 */
export function makeFindJunctionsNear(
  self: IStateTreeNode & { adapterConfig: Record<string, unknown> },
  assemblyName: string,
  filters?: FieldPredicate[],
): FindJunctionsNear {
  return async region => {
    const { rpcManager, assemblyManager } = getSession(self)
    // require, not wait: raw refNames would end the chain silently
    const assembly = await assemblyManager.requireAssembly(assemblyName)
    const features = await rpcManager.call(
      getRpcSessionId(self),
      'CoreGetFeatures',
      // No status or stop handle: a hop reads one small window and the dialog
      // that starts the walk has already closed. A surface that stays up while
      // the chain resolves would want both, through `FindJunctionsNear`.
      // eslint-disable-next-line no-restricted-syntax
      {
        adapterConfig: self.adapterConfig,
        regions: [{ ...region, assemblyName }],
        filters,
      },
    )
    return features
      .map(f => junctionFromFeature(f, assembly))
      .filter((j): j is Junction => j !== undefined)
  }
}
