import {
  normalizedRgbToABGR,
  withAbgrAlpha,
} from '@jbrowse/core/util/colorBits'
import { LINK_NO_REGION, linkFeet } from '@jbrowse/render-core/marks'

import { makeTestPalette } from '../../LinearAlignmentsDisplay/testUtils.ts'
import {
  ARC_SLOT_CATEGORY,
  buildArcColorPalette,
} from '../../shaders/palettes.ts'
import {
  ARC_COLOR_DEFAULT,
  ARC_COLOR_INTERCHROM,
  ARC_COLOR_LONG_INSERT,
  ARC_COLOR_SPLIT_INSERTION,
  ARC_COLOR_SPLIT_INV_LL,
} from './arcColors.ts'
import { arcsToRegionMap } from './arcRegions.ts'
import { CLOUD_LINE_ALPHA, buildArcBandFeeds } from './bandFeed.ts'
import {
  ARC_SHAPE_ARC,
  ARC_SHAPE_FLAT,
  ARC_SHAPE_FLAT_SPLIT,
} from './shapes.ts'

import type { ComputedArc, CrossRegionArc, RegionInfo } from './arcTypes.ts'

const colors = makeTestPalette({
  readCategoryColors: Object.fromEntries(
    ARC_SLOT_CATEGORY.map((category, i) => [category, [i / 16, 0.5, 1]]),
  ),
})
const slotColor = (slot: number) => {
  const [r, g, b] = buildArcColorPalette(colors)[slot]!
  return normalizedRgbToABGR(r, g, b)
}

const displayed: RegionInfo[] = [
  { refName: 'chr1', start: 0, end: 1000, displayedRegionIndex: 0 },
  { refName: 'chr1', start: 5000, end: 6000, displayedRegionIndex: 1 },
  { refName: 'chr2', start: 0, end: 1000, displayedRegionIndex: 2 },
]

function arc(
  p1: number,
  p2: number,
  shapeType = ARC_SHAPE_ARC,
  over: Partial<ComputedArc> = {},
): ComputedArc {
  return {
    p1: { refName: 'chr1', bp: p1 },
    p2: { refName: 'chr1', bp: p2 },
    colorType: ARC_COLOR_LONG_INSERT,
    shapeType,
    yBp: 300,
    spanBp: 310,
    support: 4,
    key: `${p1}-${p2}-${shapeType}`,
    p1Dir: -1,
    p2Dir: 1,
    ...over,
  }
}

function feeds(
  arcs: ComputedArc[],
  crossRegion: CrossRegionArc[] = [],
  lines: Parameters<typeof arcsToRegionMap>[0]['lines'] = [],
) {
  return buildArcBandFeeds({
    byRegion: arcsToRegionMap({ arcs, lines }, displayed.slice(0, 2)),
    crossRegion,
    displayed,
    colors,
  })
}

test('an arc inside one region draws once, its far foot through that region', () => {
  const f = feeds([arc(100, 400), arc(900, 950)])
  expect([...f.keys()]).toEqual([0, 1])
  const { links, markers, linkHits } = f.get(0)!
  expect([...links.x]).toEqual([100, 900])
  expect([...links.x2Region]).toEqual([0, 0])
  expect([...links.size!]).toEqual([4, 4])
  expect((links.color as Uint32Array)[0]).toBe(slotColor(ARC_COLOR_LONG_INSERT))
  expect(markers.count).toBe(0)
  expect(linkHits[0]).toMatchObject({ kind: 'arc', spanBp: 310, support: 4 })
  expect(f.get(1)!.links.count).toBe(0)
})

// 500 is in region 0 and 8000 in no displayed region, so the span crosses
// region 1 without a foot there. A multi-locus view makes one of these at every
// window edge a pair straddles: its far end runs off the block along region 0's
// own axis, never onto region 1, and never as a tick-like stem.
test('an arc whose far foot no region displays is clipped to the region holding the other', () => {
  const f = feeds([arc(500, 8000)])
  const { links, clippedLinks, clippedLinkHits } = f.get(0)!
  expect(links.count).toBe(0)
  expect([
    clippedLinks.x[0],
    clippedLinks.x2[0],
    clippedLinks.x2Region[0],
  ]).toEqual([500, 8000, 0])
  expect(clippedLinkHits[0]).toMatchObject({ kind: 'arc', x1: 500, x2: 8000 })
  expect(f.get(1)!.clippedLinks.count).toBe(0)
})

test('the near foot is the one in the region, whichever end the worker put first', () => {
  const f = feeds([arc(3000, 5100)])
  const { clippedLinks } = f.get(1)!
  expect([
    clippedLinks.x[0],
    clippedLinks.x2[0],
    clippedLinks.x2Region[0],
  ]).toEqual([5100, 3000, 1])
})

test('a clipped read cloud bar keeps squares at both mates, a split one drawn solid like a pair', () => {
  const f = feeds([
    arc(500, 8000, ARC_SHAPE_FLAT),
    arc(600, 9000, ARC_SHAPE_FLAT_SPLIT),
  ])
  const { clippedLinks, markers } = f.get(0)!
  expect([...clippedLinks.x]).toEqual([500, 600])
  expect([...markers.x]).toEqual([500, 8000, 600, 9000])
})

test('a read cloud bar takes its category color at the cloud alpha, squares at each mate, a split one solid', () => {
  const f = feeds([
    arc(100, 400, ARC_SHAPE_FLAT),
    arc(200, 300, ARC_SHAPE_FLAT_SPLIT),
  ])
  const { links, markers, markerHits } = f.get(0)!
  expect([...links.x]).toEqual([100, 200])
  expect((links.color as Uint32Array)[0]).toBe(
    withAbgrAlpha(
      slotColor(ARC_COLOR_LONG_INSERT),
      Math.round(CLOUD_LINE_ALPHA * 255),
    ),
  )
  expect([...links.y!]).toEqual([300, 300])
  expect([...markers.x]).toEqual([100, 400, 200, 300])
  expect([...markers.x2]).toEqual([...markers.x])
  expect((markers.color as Uint32Array)[0]).toBe(
    slotColor(ARC_COLOR_LONG_INSERT),
  )
  expect(markerHits[0]).toBe(f.get(0)!.linkHits[0])
})

test('ticks are stems in the interchromosomal color, a mark of their own, with their breakend foot', () => {
  const f = feeds(
    [arc(100, 400)],
    [],
    [
      {
        x: { refName: 'chr1', bp: 700 },
        dir: 1,
        support: 3,
        partnerRefNames: ['chr9'],
        partnerLoci: [{ refName: 'chr9', bp: 5, support: 3 }],
      },
    ],
  )
  const { ticks, links, tickHits } = f.get(0)!
  expect([...ticks.x]).toEqual([700])
  expect([...links.x]).toEqual([100])
  expect(ticks.x2Region[0]).toBe(LINK_NO_REGION)
  expect([...ticks.feet!]).toEqual([linkFeet(1, 0)])
  expect((ticks.color as Uint32Array)[0]).toBe(slotColor(ARC_COLOR_INTERCHROM))
  expect(tickHits[0]).toMatchObject({ kind: 'tick', bp: 700, support: 3 })
})

test('an interchromosomal cross-region arc draws from its first foot in its own unvalued lane, placing the second through its own region, with feet', () => {
  const cross: CrossRegionArc = {
    ...arc(900, 10, ARC_SHAPE_ARC, {
      p2: { refName: 'chr2', bp: 10 },
      colorType: ARC_COLOR_INTERCHROM,
    }),
    p1RegionIndex: 0,
    p2RegionIndex: 2,
    p1Dir: 1,
    p2Dir: -1,
  }
  const f = feeds([], [cross])
  const { links, crossLinks, crossLinkHits } = f.get(0)!
  expect(links.count).toBe(0)
  expect([crossLinks.x[0], crossLinks.x2[0], crossLinks.x2Region[0]]).toEqual([
    900, 10, 2,
  ])
  expect(crossLinks.feet![0]).toBe(linkFeet(1, -1))
  expect(crossLinkHits[0]).toMatchObject({
    endRefName: 'chr2',
    x1: 900,
    x2: 10,
  })
})

// A translocated mate's supplementary beside its partner paints
// inter-chromosomal, but both feet share a chromosome, so it plots on the
// band's axis like any pair: a read cloud bar at its span, not on the floor.
test('a same-chromosome link in the inter-chromosomal color keeps the valued lane and, a mate link, draws no feet', () => {
  const within = arc(100, 400, ARC_SHAPE_FLAT, {
    colorType: ARC_COLOR_INTERCHROM,
  })
  const across: CrossRegionArc = {
    ...arc(900, 5100, ARC_SHAPE_ARC, { colorType: ARC_COLOR_INTERCHROM }),
    p1RegionIndex: 0,
    p2RegionIndex: 1,
    p1Dir: 1,
    p2Dir: -1,
  }
  const { links, crossLinks } = feeds([within], [across]).get(0)!
  expect(crossLinks.count).toBe(0)
  expect([...links.x]).toEqual([100, 900])
  expect([...links.y!]).toEqual([300, 300])
  expect([...links.feet!]).toEqual([0, 0])
})

test('a split join draws its breakend feet, the near one first, and a discordant pair none', () => {
  const inversion = arc(100, 400, ARC_SHAPE_ARC, {
    colorType: ARC_COLOR_SPLIT_INV_LL,
    p1Dir: -1,
    p2Dir: -1,
  })
  const { links } = feeds([arc(500, 700), inversion]).get(0)!
  expect([...links.feet!]).toEqual([0, linkFeet(-1, -1)])
  const { clippedLinks } = feeds([
    arc(3000, 5100, ARC_SHAPE_ARC, {
      colorType: ARC_COLOR_SPLIT_INV_LL,
      p1Dir: 1,
      p2Dir: -1,
    }),
  ]).get(1)!
  expect([...clippedLinks.feet!]).toEqual([linkFeet(-1, 1)])
})

test('a grey concordant pair, a read cloud bar and a split insertion draw no feet', () => {
  const { links } = feeds([
    arc(100, 400, ARC_SHAPE_ARC, { colorType: ARC_COLOR_DEFAULT }),
    arc(500, 700, ARC_SHAPE_FLAT),
    arc(800, 801, ARC_SHAPE_ARC, { colorType: ARC_COLOR_SPLIT_INSERTION }),
  ]).get(0)!
  expect([...links.feet!]).toEqual([0, 0, 0])
})

test('a cross-region bar puts its far square in the far region', () => {
  const cross: CrossRegionArc = {
    ...arc(900, 5100, ARC_SHAPE_FLAT),
    p1RegionIndex: 0,
    p2RegionIndex: 1,
    p1Dir: 1,
    p2Dir: 1,
  }
  const f = feeds([], [cross])
  expect([...f.get(0)!.markers.x]).toEqual([900])
  expect([...f.get(1)!.markers.x]).toEqual([5100])
  expect(f.get(0)!.links.feet![0]).toBe(0)
})

test('an arc with neither foot in the region it was filed under crosses it clipped', () => {
  // filed under region 1 by the span it crosses, with a foot either side
  const f = feeds([arc(3000, 7000)])
  const { links, clippedLinks } = f.get(1)!
  expect(links.count).toBe(0)
  expect([
    clippedLinks.x[0],
    clippedLinks.x2[0],
    clippedLinks.x2Region[0],
  ]).toEqual([3000, 7000, 1])
  expect(f.get(0)!.clippedLinks.count).toBe(0)
})
