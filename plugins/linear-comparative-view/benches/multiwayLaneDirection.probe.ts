/* eslint-disable no-console */
// Does a lane face the way its alignments run?
//
//   esbuild --bundle --platform=node --format=esm --target=node22 \
//     --outfile=/tmp/lanedir.mjs \
//     plugins/linear-comparative-view/benches/multiwayLaneDirection.probe.ts
//   node /tmp/lanedir.mjs
//
// Pans a window over the eight liftOver lanes of demos/hg38_vertebrates and
// counts the lanes drawn against a strand holding over 95% of the bp they draw,
// on a fresh load at each step and with each step's decisions carried into the
// next. `turned back` is a lane that turned and turned again within six steps.
import Plugin from '@jbrowse/core/Plugin'
import PluginManager from '@jbrowse/core/PluginManager'
import { getAdapter } from '@jbrowse/core/data_adapters/dataAdapterCache'
import SimpleFeature from '@jbrowse/core/util/simpleFeature'
import { firstValueFrom, toArray } from 'rxjs'

import MultiPairwiseSyntenyAdapterF from '../../comparative-adapters/src/MultiPairwiseSyntenyAdapter/index.ts'
import PIFAdapterF from '../../comparative-adapters/src/PIFAdapter/index.ts'
import { decideLaneFrames } from '../src/MultiWaySyntenyDisplay/laneDecision.ts'
import {
  SPLIT_AT_GAP_BP,
  clipGroupToAnchor,
  groupFeatures,
  laneIndelsOf,
  rowAssembliesOf,
} from '../src/MultiWaySyntenyDisplay/layoutMultiWay.ts'

import type { LaneDecision } from '../src/MultiWaySyntenyDisplay/laneDecision.ts'
import type { MultiWayGroup } from '../src/MultiWaySyntenyDisplay/layoutMultiWay.ts'
import type { BaseFeatureDataAdapter } from '@jbrowse/core/data_adapters/BaseAdapter'
import type { ComparativeOptions } from '@jbrowse/synteny-core'

class PifOnly extends Plugin {
  name = 'PifOnly'
  install(pluginManager: PluginManager) {
    MultiPairwiseSyntenyAdapterF(pluginManager)
    PIFAdapterF(pluginManager)
  }
}

const pluginManager = new PluginManager([new PifOnly()])
pluginManager.createPluggableElements()
pluginManager.configure()

// Verbatim from demos/hg38_vertebrates' `hg38_liftover_multiway` track.
const MATES = [
  'panTro6',
  'gorGor6',
  'ponAbe3',
  'rheMac10',
  'calJac4',
  'mm39',
  'canFam6',
  'bosTau9',
]
const adapterConfig = {
  type: 'MultiPairwiseSyntenyAdapter',
  subadapters: MATES.map(mate => ({
    type: 'PIFAdapter',
    uri: `https://jbrowse.org/ucsc/hg38/liftOver/hg38To${mate[0]!.toUpperCase()}${mate.slice(1)}.over.pif.gz`,
    csi: true,
    assemblyNames: [mate, 'hg38'],
  })),
}

const WIDTH = 1500
const STRETCHES = [
  ['chr17', 10_000_000, 22_000_000],
  ['chr7', 20_000_000, 32_000_000],
] as const

type Decisions = ReadonlyMap<string, LaneDecision | undefined>

const { dataAdapter } = await getAdapter(
  pluginManager,
  'multiway-lane-direction',
  adapterConfig,
)

async function fetchGroups(refName: string, start: number, end: number) {
  const opts: ComparativeOptions = {
    clipToRegion: true,
    splitAtGapBp: SPLIT_AT_GAP_BP,
    mateShape: 'grouped',
  }
  const features = await firstValueFrom(
    (dataAdapter as BaseFeatureDataAdapter)
      .getFeaturesInMultipleRegions(
        [{ refName, start, end, assemblyName: 'hg38' }],
        opts,
      )
      .pipe(toArray()),
  )
  return groupFeatures(
    features
      .filter(f => !f.get('spansWindow'))
      .map(f => new SimpleFeature(f.toJSON())),
  )
}

/** the share of the bp a lane draws that runs against the anchor */
function reversedShare(
  groups: MultiWayGroup[],
  lane: string,
  { refName, fitMin, fitMax }: LaneDecision,
) {
  let forward = 0
  let reversed = 0
  for (const group of groups) {
    for (const p of group.mates.get(lane) ?? []) {
      if (p.refName === refName && p.end > fitMin && p.start < fitMax) {
        if (p.orientation < 0) {
          reversed += p.end - p.start
        } else {
          forward += p.end - p.start
        }
      }
    }
  }
  return reversed / (forward + reversed)
}

for (const windowBp of [50_000, 200_000]) {
  const tally = {
    fresh: { lanes: 0, against: 0 },
    panned: { lanes: 0, against: 0, turns: 0, turnedBack: 0 },
  }
  for (const [refName, from, to] of STRETCHES) {
    const fetched = await fetchGroups(refName, from, to + windowBp)
    const { openings } = laneIndelsOf(fetched)
    const lastTurn = new Map<string, number>()
    let previous: Decisions = new Map()
    let step = 0
    for (let start = from; start <= to; start += windowBp / 4) {
      step++
      const end = start + windowBp
      const groups = fetched
        .filter(g => g.anchor.end > start && g.anchor.start < end)
        .map(g => clipGroupToAnchor(g, start, end))
      const px = (bp: number) => ((bp - start) / windowBp) * WIDTH
      const centre = (g: MultiWayGroup) => (g.anchor.start + g.anchor.end) / 2
      const lanes = rowAssembliesOf(groups, MATES).filter(a => a !== 'hg38')
      const decide = (held: Decisions) =>
        decideLaneFrames({
          groups,
          assemblyNames: lanes,
          anchorX: new Map(groups.map(g => [g.key, px(centre(g))])),
          anchorCoordOf: g => ({ refName, coord: centre(g) }),
          pxOfAnchor: c => px(c.coord),
          unitBp: windowBp,
          width: WIDTH,
          previous: held,
          openingsOf: openings,
        })
      const panned = decide(previous)
      for (const [kind, decisions] of [
        ['fresh', decide(new Map())],
        ['panned', panned],
      ] as const) {
        for (const lane of lanes) {
          const d = decisions.get(lane)
          const share = d ? reversedShare(groups, lane, d) : 0.5
          if (d && (share < 0.05 || share > 0.95)) {
            tally[kind].lanes++
            const reversed = share > 0.5
            tally[kind].against += d.flipped === reversed ? 0 : 1
          }
        }
      }
      for (const lane of lanes) {
        const was = previous.get(lane)
        const is = panned.get(lane)
        if (was && is?.refName === was.refName && is.flipped !== was.flipped) {
          tally.panned.turns++
          if (step - (lastTurn.get(lane) ?? -Infinity) <= 6) {
            tally.panned.turnedBack++
          }
          lastTurn.set(lane, step)
        }
      }
      previous = panned
    }
  }
  console.log(`${windowBp / 1000} kb window`, JSON.stringify(tally))
}
