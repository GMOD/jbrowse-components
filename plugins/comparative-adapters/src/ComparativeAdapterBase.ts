import { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import { createStatusFanOut } from '@jbrowse/core/util'
import { from } from 'rxjs'
import { map, mergeMap, toArray } from 'rxjs/operators'

import { clipFeatureToRegion } from './clipFeatureToRegion.ts'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'
import type { Feature } from '@jbrowse/core/util'
import type { AugmentedRegion as Region } from '@jbrowse/core/util/types'
import type { ComparativeOptions } from '@jbrowse/synteny-core'
import type { Observable } from 'rxjs'

/**
 * What every adapter in this plugin answers the same way.
 *
 * `hasDataForRefName` is true unconditionally because deciding it properly is a
 * `getFeatures` — and it has to be true, or BaseFeatureDataAdapter filters the
 * track out and `getFeatures` is never called at all. Eight adapters carried
 * that method and its three-line explanation verbatim.
 *
 * Only the answers that do not depend on config live here. A base generic over
 * the config cannot prove a slot name to `getConf`, so a read shared by several
 * adapters takes the config typed as `ConfigModelForSlots` of the slots they
 * all declare, as `getAssemblyNamesFromConf` does.
 */
export abstract class ComparativeAdapterBase<
  CONF extends AnyConfigurationModel = AnyConfigurationModel,
> extends BaseFeatureDataAdapter<CONF> {
  public static capabilities = ['getFeatures', 'getRefNames']

  /**
   * Whether a record's two intervals are the aligned extents of one alignment,
   * which `clipToRegion` may cut at a region edge on both axes, or two genes,
   * whose extents are the genes and stay whole however the region falls.
   */
  protected readonly recordsAreAlignments: boolean = true

  async hasDataForRefName() {
    return true
  }

  /**
   * `clipToRegion`, `splitAtGapBp` and `keepAlignment` are honoured here and
   * nowhere below: `getFeatures` never sees them. An adapter composed of others
   * (the star) overrides this to hand them to each child, so a child of gene
   * records keeps its genes whole and an alignment is cut once.
   */
  protected getRegionFeatures(
    region: Region,
    opts: ComparativeOptions,
  ): Observable<Feature> {
    const { clipToRegion, splitAtGapBp, keepAlignment, ...rest } = opts
    const clip = clipToRegion && this.recordsAreAlignments
    const features = this.getFeatures(region, rest)
    return clip
      ? features.pipe(
          mergeMap(feature =>
            clipFeatureToRegion(feature, region, splitAtGapBp, keepAlignment),
          ),
        )
      : features
  }

  /**
   * Emission is in REGION order, not arrival order. The base class's `merge`
   * emits in arrival order, and `PIFAdapter` sorts its
   * concurrent reads to avoid it. The lane sort downstream
   * (`rowAssembliesOf`) weighs lanes with integers and tie-breaks on first
   * appearance in this list, and the weights tie exactly — at the HPRC CFH
   * window four haplotypes tie at 300,000 anchor bp and four at 215,316 — so
   * whichever region's fetch landed first decided the stack. Each region still
   * subscribes at once; only the emission waits.
   */
  getFeaturesInMultipleRegions(
    regions: Region[],
    opts: ComparativeOptions = {},
  ) {
    const slot = createStatusFanOut(opts.statusCallback)
    return from(regions).pipe(
      mergeMap((region, index) =>
        this.getRegionFeatures(region, {
          ...opts,
          statusCallback: slot(),
        }).pipe(
          toArray(),
          map(features => ({ index, features })),
        ),
      ),
      toArray(),
      mergeMap(chunks =>
        chunks
          .sort((a, b) => a.index - b.index)
          .flatMap(chunk => chunk.features),
      ),
    )
  }
}
