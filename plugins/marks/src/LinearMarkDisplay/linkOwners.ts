import { sameItems } from '@jbrowse/core/util/sameStrings'
import {
  LINK_ELSEWHERE,
  LINK_NO_REGION,
  reachesRegion,
} from '@jbrowse/render-core/marks'

import type { MarkRegionData, StoredLayer } from './markList.ts'

export interface OwnerRegion {
  refName: string
  start: number
  end: number
  assemblyName: string
}

/** A displayed region as a link's far foot is looked up in it. */
export interface MateRegion extends OwnerRegion {
  index: number
}

/**
 * The displayed regions a link's far foot may place in: those on an assembly
 * the track is on, each keeping its index among all displayed regions.
 */
export function mateRegionsOf(
  displayedRegions: readonly OwnerRegion[],
  onTrack: (assemblyName: string) => boolean,
): MateRegion[] {
  return displayedRegions
    .map(({ refName, start, end, assemblyName }, index) => ({
      index,
      refName,
      start,
      end,
      assemblyName,
    }))
    .filter(r => onTrack(r.assemblyName))
}

// The region a foot at `pos` places through: the block's own where it holds the
// foot, else the nearest to it that does, on the assembly of the first.
function regionHolding(
  onRef: readonly MateRegion[],
  pos: number,
  ownIndex: number,
) {
  let found: MateRegion | undefined
  for (const r of onRef) {
    if (pos >= r.start && pos < r.end) {
      if (r.index === ownIndex) {
        return r
      }
      if (
        !found ||
        (r.assemblyName === found.assemblyName &&
          Math.abs(r.index - ownIndex) < Math.abs(found.index - ownIndex))
      ) {
        found = r
      }
    }
  }
  return found
}

/**
 * Each link layer's `x2Region`: the region the far foot places through, its
 * refName read through the assembly's aliases. The block's own region when it
 * holds the foot, else the nearest displayed region that does, else the
 * block's own region when the foot is on its contig past its edge, else none.
 * Beside it, `x2CanonicalRefNames`, each far refName as a displayed region
 * names it, the block's own assembly's first, else read through the block's
 * own assembly. A record the block holds by its far foot alone is turned to
 * stand on that foot, so it places as a pair's second record would. Once per
 * fetch or region change, so a pan places through the shader's table alone.
 */
export function withMateRegions(
  data: MarkRegionData,
  regions: readonly MateRegion[],
  canonical: (assemblyName: string, refName: string) => string,
  ownIndex: number,
): MarkRegionData {
  const byRef = new Map<string, MateRegion[]>()
  for (const region of regions) {
    const list = byRef.get(region.refName)
    if (list) {
      list.push(region)
    } else {
      byRef.set(region.refName, [region])
    }
  }
  const assemblies = [...new Set(regions.map(r => r.assemblyName))]
  const own = regions.find(r => r.index === ownIndex)
  const ownAssembly = own?.assemblyName
  const onOwnRef = own
    ? byRef.get(own.refName)!.filter(r => r.assemblyName === ownAssembly)
    : []
  return {
    ...data,
    layers: data.layers.map(layer => {
      const { x2Ref, x2RefNames } = layer
      if (!x2Ref || !x2RefNames) {
        return layer
      }
      const candidates = x2RefNames.map(name => {
        const found: MateRegion[] = []
        for (const assemblyName of assemblies) {
          for (const region of byRef.get(canonical(assemblyName, name)) ?? []) {
            if (region.assemblyName === assemblyName) {
              found.push(region)
            }
          }
        }
        return found
      })
      const x2Region = new Uint32Array(layer.count)
      let turned: Pick<StoredLayer, 'x' | 'x2' | 'feet'> | undefined
      for (let i = 0; i < layer.count; i++) {
        const near = layer.x[i]!
        const far = layer.x2[i]!
        const onRef = candidates[x2Ref[i]!] ?? []
        const holder = regionHolding(onRef, far, ownIndex)
        const turns =
          own && holder === own && (near < own.start || near >= own.end)
        const region = turns
          ? (regionHolding(onOwnRef, near, ownIndex) ?? own)
          : (holder ?? onRef.find(r => r.index === ownIndex))
        x2Region[i] = region?.index ?? LINK_NO_REGION
        if (turns) {
          turned ??= {
            x: layer.x.slice(),
            x2: layer.x2.slice(),
            feet: layer.feet?.slice(),
          }
          turned.x[i] = far
          turned.x2[i] = near
          if (turned.feet) {
            const feet = turned.feet[i]!
            turned.feet[i] = ((feet & 3) << 2) | (feet >> 2)
          }
        }
      }
      const x2CanonicalRefNames = x2RefNames.map((name, ref) => {
        const found = candidates[ref] ?? []
        return (
          (found.find(r => r.assemblyName === ownAssembly) ?? found[0])
            ?.refName ??
          (ownAssembly === undefined ? name : canonical(ownAssembly, name))
        )
      })
      return { ...layer, ...turned, x2Region, x2CanonicalRefNames }
    }),
  }
}

function footKey(ref: string, bp: number, ref2: string, bp2: number) {
  const a = `${ref}:${bp}`
  const b = `${ref2}:${bp2}`
  return a < b ? `${a}|${b}` : `${b}|${a}`
}

// A curve is its two feet in its band: the same pair in two rows or two
// sections is two samples' curves, and both draw.
function linkKey(layer: StoredLayer, mark: number, i: number, feet: string) {
  return `${mark}#${layer.row?.[i] ?? 0}#${feet}`
}

function linkKeys(
  layer: StoredLayer,
  mark: number,
  region: OwnerRegion,
  regions: readonly OwnerRegion[],
) {
  const { x2Ref, x2CanonicalRefNames: far, x2Region } = layer
  if (!x2Ref || !far || !x2Region) {
    return undefined
  }
  const near = `${region.assemblyName}:${region.refName}`
  const keys = new Array<string>(layer.count)
  for (let i = 0; i < layer.count; i++) {
    const placed = regions[x2Region[i]!]
    const farFoot = placed
      ? `${placed.assemblyName}:${placed.refName}`
      : `${region.assemblyName}:${far[x2Ref[i]!]!}`
    keys[i] = linkKey(
      layer,
      mark,
      i,
      footKey(near, layer.x[i]!, farFoot, layer.x2[i]!),
    )
  }
  return keys
}

// The two regions a copy's feet stand in, one number whichever foot is its
// near one, or OFF_REGION where its own region holds neither foot.
// Beside the feet's key the pair is enough: a foot stands in its mate's region
// wherever that holds it, so no two copies hold the pair crosswise.
const OFF_REGION = -1

function placeOf(
  layer: StoredLayer,
  i: number,
  index: number,
  { start, end }: OwnerRegion,
) {
  const x = layer.x[i]!
  const far = layer.x2Region![i]!
  return x >= start && x < end
    ? Math.min(index, far) * 2 ** 32 + Math.max(index, far)
    : OFF_REGION
}

/**
 * The copy of a curve drawn at one place its feet are shown. One whose region
 * does not reach its far foot's draws a stem at its own foot, so it stands for
 * its region alone.
 */
interface DrawnCopy {
  place: number
  index: number
  i: number
  reaches: boolean
}

function copyOf(
  layer: StoredLayer,
  i: number,
  index: number,
  region: OwnerRegion,
  regionCount: number,
): DrawnCopy {
  const place = placeOf(layer, i, index, region)
  return {
    place,
    index,
    i,
    reaches:
      place === OFF_REGION ||
      reachesRegion(regionCount, index, layer.x2Region![i]!),
  }
}

function sameCopy(a: DrawnCopy, b: DrawnCopy) {
  return (
    a.place === b.place &&
    a.reaches === b.reaches &&
    (a.reaches || a.index === b.index)
  )
}

/**
 * Each link drawn once per place its feet are shown over the loaded regions.
 * The copies of one curve share their two feet, unordered, and their row: a
 * pair whose two ends both have records, one record fetched into two regions,
 * or a stretch the view shows twice. Of the copies whose feet stand in the
 * same two regions the lowest region's first draws of those that reach the far
 * foot, and the rest are set to {@link LINK_ELSEWHERE}; where none reaches, each
 * region draws its own foot's stem. A copy whose own region holds neither foot draws
 * only where no other copy does, from the lowest region. The feet read through
 * the assembly's aliases, so a pair whose ALT spells its own CHROM another way,
 * which the worker's mate step cannot fold, folds here inside one region as it
 * does across two. A region whose hidden set did not move keeps its payload, so
 * a fetch elsewhere uploads nothing here.
 */
export function createLinkOwners() {
  const cache = new Map<
    number,
    { from: MarkRegionData; out: MarkRegionData; hidden: number[][] }
  >()
  // Each payload's keys, which only it and the view's regions decide, so a
  // region arriving keys itself alone.
  let keyed = new WeakMap<MarkRegionData, (string[] | undefined)[]>()
  let last:
    | {
        mated: ReadonlyMap<number, MarkRegionData>
        regions: readonly OwnerRegion[]
        out: ReadonlyMap<number, MarkRegionData>
      }
    | undefined
  return (
    mated: ReadonlyMap<number, MarkRegionData>,
    regions: readonly OwnerRegion[],
  ): ReadonlyMap<number, MarkRegionData> => {
    if (last?.mated === mated && last.regions === regions) {
      return last.out
    }
    if (last?.regions !== regions) {
      keyed = new WeakMap()
    }
    const keysOf = new Map<number, (string[] | undefined)[]>()
    const copiesOf = new Map<string, DrawnCopy[]>()
    for (const [index, data] of mated) {
      const region = regions[index]
      if (!region) {
        continue
      }
      const perLayer =
        keyed.get(data) ??
        data.layers.map((layer, li) => linkKeys(layer, li, region, regions))
      keyed.set(data, perLayer)
      for (const [li, keys] of perLayer.entries()) {
        const layer = data.layers[li]!
        if (keys) {
          for (let i = 0; i < keys.length; i++) {
            const copy = copyOf(layer, i, index, region, regions.length)
            const copies = copiesOf.get(keys[i]!)
            const had = copies?.find(c => sameCopy(c, copy))
            if (!copies) {
              copiesOf.set(keys[i]!, [copy])
            } else if (!had) {
              copies.push(copy)
            } else if (index < had.index) {
              had.index = index
              had.i = i
            }
          }
        }
      }
      keysOf.set(index, perLayer)
    }
    const out = new Map<number, MarkRegionData>()
    for (const [index, data] of mated) {
      const perLayer = keysOf.get(index)
      const region = regions[index]
      if (!perLayer || !region) {
        out.set(index, data)
        continue
      }
      const hidden = perLayer.map((keys, li) => {
        const layer = data.layers[li]!
        const list: number[] = []
        if (keys) {
          for (let i = 0; i < keys.length; i++) {
            const copy = copyOf(layer, i, index, region, regions.length)
            const { place, reaches } = copy
            const copies = copiesOf.get(keys[i]!)!
            const drawn = copies.find(c => sameCopy(c, copy))!
            if (
              drawn.index !== index ||
              drawn.i !== i ||
              (place === OFF_REGION && copies.length > 1) ||
              (!reaches && copies.some(c => c.place === place && c.reaches))
            ) {
              list.push(i)
            }
          }
        }
        return list
      })
      const prior = cache.get(index)
      if (prior?.from === data && sameItems(hidden, prior.hidden, sameItems)) {
        out.set(index, prior.out)
        continue
      }
      const owned = hidden.every(h => h.length === 0)
        ? data
        : {
            ...data,
            layers: data.layers.map((layer, li) => {
              const list = hidden[li]!
              if (list.length === 0 || !layer.x2Region) {
                return layer
              }
              const x2Region = layer.x2Region.slice()
              for (const i of list) {
                x2Region[i] = LINK_ELSEWHERE
              }
              return { ...layer, x2Region }
            }),
          }
      cache.set(index, { from: data, out: owned, hidden })
      out.set(index, owned)
    }
    for (const key of cache.keys()) {
      if (!mated.has(key)) {
        cache.delete(key)
      }
    }
    last = { mated, regions, out }
    return out
  }
}
