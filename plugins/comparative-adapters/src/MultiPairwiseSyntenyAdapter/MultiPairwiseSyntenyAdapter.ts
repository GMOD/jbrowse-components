import {
  cachedSetup,
  isFeatureAdapter,
  memberRegion,
} from '@jbrowse/core/data_adapters/BaseAdapter'
import { createStatusFanOut } from '@jbrowse/core/util'
import { ObservableCreate } from '@jbrowse/core/util/rxjs'
import { adapterAssemblyNames } from '@jbrowse/core/util/tracks'
import { declaredLanes, readLodTierInfo } from '@jbrowse/synteny-core'
import { defer, forkJoin } from 'rxjs'
import { map, mergeMap, toArray } from 'rxjs/operators'

import { ComparativeAdapterBase } from '../ComparativeAdapterBase.ts'
import { AssemblyNotInAdapterError } from '../PairwiseAdapterBase.ts'
import SyntenyFeature from '../SyntenyFeature/index.ts'

import type { MultiPairwiseSyntenyAdapterConfig } from './configSchema.ts'
import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { Feature, SimpleFeatureSerialized } from '@jbrowse/core/util'
import type { AugmentedRegion as Region } from '@jbrowse/core/util/types'
import type {
  ComparativeOptions,
  DeclaredLane,
  LodTierInfo,
} from '@jbrowse/synteny-core'
import type { Observable } from 'rxjs'

export interface StarChild<T = BaseFeatureDataAdapter> {
  index: number
  assemblyNames: string[]
  adapter: T
}

export interface Star<T = BaseFeatureDataAdapter> {
  anchor: string
  children: StarChild<T>[]
}

/**
 * What `CoreGetInfo` answers for the star: the tier facts the LOD resolver
 * reads, plus the anchor and the lane assemblies, which the main thread can
 * otherwise only learn by reading every child config itself. `lanes` is every
 * mate in child order, so a multiway picker offers the whole star before a
 * window has placed any of it.
 */
export interface MultiPairwiseSyntenyInfo extends LodTierInfo {
  anchorAssemblyName: string
  assemblyNames: string[]
  lanes: DeclaredLane[]
}

/**
 * `haplotypes` narrows a call to the children aligning the anchor to the
 * mates it lists, spelled as the children spell them; undefined is every
 * child. The header's tier facts and the refNames narrow with the features,
 * since each child's answer is its index: a 241-child star asked about eight
 * lanes reads eight indexes. The multiway display sends its lane selection
 * under this name for any adapter declaring `headerLanes`.
 */
export interface MultiPairwiseSyntenyOptions extends ComparativeOptions {
  haplotypes?: string[]
}

export class NoCommonAssemblyError extends Error {
  override name = 'NoCommonAssemblyError'

  constructor(common: string[], childNames: string[][]) {
    super(
      common.length === 0
        ? `MultiPairwiseSyntenyAdapter children share no assembly, so there is no anchor: ${childNames.map(names => `[${names.join(', ')}]`).join(' ')}`
        : `MultiPairwiseSyntenyAdapter children share ${common.length} assemblies (${common.join(', ')}) where the anchor has to be the only one`,
    )
  }
}

/**
 * The one assembly every child names. Reading it off the children rather than
 * a slot means the config never states it twice, and a child with a typo in
 * its pair raises an error naming every child's pair rather than leaving a lane
 * undrawn.
 */
export function commonAssembly(childNames: string[][]) {
  const [first = [], ...rest] = childNames
  const common = [...new Set(first)].filter(name =>
    rest.every(names => names.includes(name)),
  )
  if (common.length !== 1) {
    throw new NoCommonAssemblyError(common, childNames)
  }
  return common[0]!
}

/**
 * The children a region query reaches: those naming the queried assembly, and
 * when a target is named, those naming both. That one rule covers every case
 * a star has — anchor with no target reaches every child, anchor with a target
 * reaches the child holding that pair, a mate reaches its own child (which a
 * PIF answers from the mate side, with the anchor as the mate), and two mates
 * reach nothing, which is the empty answer rather than an error the display
 * expects when it asks adjacent mate lanes for a direct link.
 */
export function childrenFor<T>(
  star: Star<T>,
  assemblyName: string | undefined,
  targetAssemblyName: string | undefined,
) {
  const named = star.children.filter(
    child =>
      assemblyName !== undefined && child.assemblyNames.includes(assemblyName),
  )
  if (named.length === 0) {
    throw new AssemblyNotInAdapterError(assemblyName, starAssemblyNames(star))
  }
  return targetAssemblyName === undefined
    ? named
    : named.filter(child => child.assemblyNames.includes(targetAssemblyName))
}

/**
 * the children whose far side from the queried assembly is one of `lanes`, or
 * all of them. The far side rather than the non-anchor side, since a view on a
 * mate asks for the anchor as its lane
 */
export function childrenForLanes<T>(
  children: StarChild<T>[],
  queried: string | undefined,
  lanes: string[] | undefined,
) {
  if (lanes === undefined) {
    return children
  }
  const wanted = new Set(lanes)
  return children.filter(child =>
    child.assemblyNames.some(name => name !== queried && wanted.has(name)),
  )
}

export function starAssemblyNames<T>(star: Star<T>) {
  return [
    star.anchor,
    ...new Set(
      star.children.flatMap(child =>
        child.assemblyNames.filter(name => name !== star.anchor),
      ),
    ),
  ]
}

function isAdapterConf(
  conf: unknown,
): conf is Record<string, unknown> & { type: string } {
  return (
    typeof conf === 'object' &&
    conf !== null &&
    'type' in conf &&
    typeof conf.type === 'string'
  )
}

function readChildConfs(conf: unknown) {
  if (!Array.isArray(conf) || conf.length === 0) {
    throw new Error(
      'MultiPairwiseSyntenyAdapter needs `subadapters`: a non-empty array of pairwise synteny adapter configs',
    )
  }
  return conf.map((child: unknown, i) => {
    if (!isAdapterConf(child)) {
      throw new Error(
        `MultiPairwiseSyntenyAdapter subadapters[${i}] is not an adapter config with a \`type\``,
      )
    }
    return child
  })
}

/**
 * A child's feature re-keyed so the star's ids stay distinct: the indexed
 * adapters key on a file offset, and two files have the same offsets. The
 * multiway display groups pairwise records on `syntenyId` before `id()`, and
 * joins pieces sharing a `recordId`, so all three carry the child index or two
 * children's rows would fold into one group.
 *
 * It takes the queried contig's name too, which a child spelling that contig
 * another way answers under its own: the callers match a feature to the region
 * they asked for by name.
 */
function rekey(index: number, refName: string, feature: Feature) {
  const data: SimpleFeatureSerialized = {
    ...feature.toJSON(),
    refName,
    uniqueId: `${index}-${feature.id()}`,
  }
  if (data.syntenyId !== undefined) {
    data.syntenyId = `${index}:${data.syntenyId}`
  }
  if (data.recordId !== undefined) {
    data.recordId = `${index}-${data.recordId}`
  }
  return new SyntenyFeature(data)
}

export default class MultiPairwiseSyntenyAdapter extends ComparativeAdapterBase<MultiPairwiseSyntenyAdapterConfig> {
  private star = cachedSetup({
    setup: async () => {
      const getSubAdapter = this.getSubAdapter
      if (getSubAdapter === undefined) {
        throw new Error('no getSubAdapter available')
      }
      const confs = readChildConfs(this.getConf('subadapters'))
      const children = await Promise.all(
        confs.map(async (conf, index): Promise<StarChild> => {
          const { dataAdapter } = await getSubAdapter(conf)
          if (!isFeatureAdapter(dataAdapter)) {
            throw new Error(
              `MultiPairwiseSyntenyAdapter subadapters[${index}] (${conf.type}) does not serve features`,
            )
          }
          return {
            index,
            assemblyNames: adapterAssemblyNames(conf),
            adapter: dataAdapter,
          }
        }),
      )
      const star: Star = {
        anchor: commonAssembly(children.map(child => child.assemblyNames)),
        children,
      }
      return star
    },
  })

  async getHeader(opts: MultiPairwiseSyntenyOptions = {}) {
    const star = await this.star(opts)
    const tiers = await Promise.all(
      childrenForLanes(star.children, star.anchor, opts.haplotypes).map(
        async child => readLodTierInfo(await child.adapter.getHeader(opts)),
      ),
    )
    const gaps = tiers.flatMap(tier =>
      tier?.coarseGap === undefined ? [] : [tier.coarseGap],
    )
    const assemblyNames = starAssemblyNames(star)
    const described = new Map(
      declaredLanes(this.getConf('lanes')).map(lane => [lane.name, lane]),
    )
    const info: MultiPairwiseSyntenyInfo = {
      hasCoarseTier:
        tiers.length > 0 && tiers.every(tier => tier?.hasCoarseTier === true),
      coarseGap: gaps.length === 0 ? undefined : Math.max(...gaps),
      anchorAssemblyName: star.anchor,
      assemblyNames,
      lanes: assemblyNames
        .slice(1)
        .map(name => described.get(name) ?? { name }),
    }
    return info
  }

  async getRefNames(opts: MultiPairwiseSyntenyOptions = {}) {
    const { assemblyName } = opts
    const star = await this.star(opts)
    const holders =
      assemblyName === undefined
        ? []
        : childrenForLanes(
            star.children.filter(child =>
              child.assemblyNames.includes(assemblyName),
            ),
            assemblyName,
            opts.haplotypes,
          )
    const names = await Promise.all(
      holders.map(child => child.adapter.getRefNames(opts)),
    )
    return [...new Set(names.flat())]
  }

  /**
   * Emitted in CHILD order, not arrival order, for the reason
   * `getFeaturesInMultipleRegions` gives for regions: the multiway lane sort
   * tie-breaks on first appearance, and a star's lanes tie exactly wherever
   * each mate places the window as one gap-free run. Every child still
   * subscribes at once.
   */
  getFeatures(region: Region, opts: MultiPairwiseSyntenyOptions = {}) {
    return this.fromChildren(region, opts, (adapter, childRegion, childOpts) =>
      adapter.getFeatures(childRegion, childOpts),
    )
  }

  /**
   * Each child clips its own records, since only it knows whether they are
   * alignments to cut at the region edge or genes to keep whole.
   */
  protected override getRegionFeatures(
    region: Region,
    opts: MultiPairwiseSyntenyOptions,
  ) {
    return this.fromChildren(region, opts, (adapter, childRegion, childOpts) =>
      adapter.getFeaturesInMultipleRegions([childRegion], childOpts),
    )
  }

  private fromChildren(
    region: Region,
    opts: MultiPairwiseSyntenyOptions,
    read: (
      adapter: BaseFeatureDataAdapter,
      childRegion: Region,
      childOpts: MultiPairwiseSyntenyOptions,
    ) => Observable<Feature>,
  ) {
    return ObservableCreate<Feature>(async observer => {
      const star = await this.star(opts)
      const children = childrenForLanes(
        childrenFor(star, region.assemblyName, opts.targetAssemblyName),
        region.assemblyName,
        opts.haplotypes,
      )
      const slot = createStatusFanOut(opts.statusCallback)
      forkJoin(
        children.map(child =>
          defer(() =>
            memberRegion(child.adapter, region, {
              ...opts,
              assemblyName: region.assemblyName,
            }),
          ).pipe(
            mergeMap(childRegion =>
              read(child.adapter, childRegion, {
                ...opts,
                statusCallback: slot(),
              }),
            ),
            map(feature => rekey(child.index, region.refName, feature)),
            toArray(),
          ),
        ),
      )
        .pipe(mergeMap(perChild => perChild.flat()))
        .subscribe(observer)
    }, opts.signal)
  }
}
