import SerializableFilterChain from '@jbrowse/core/pluggableElementTypes/renderers/util/serializableFilterChain'
import { SimpleFeature } from '@jbrowse/core/util'
import { MISCONFIGURED_COLOR } from '@jbrowse/core/util/color'
import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import { DEFAULT_CANONICAL_TRANSCRIPTS } from '@jbrowse/core/util/isoformRank'
import createJexlInstance from '@jbrowse/core/util/jexl'
import { colorSnapshotOf } from '@jbrowse/display-kit/colorConfigSchema'
import { buildFeatureRenderData } from '@jbrowse/plugin-features/band'

import { configSchemaFactory } from './configSchema.ts'
import { geneColorEncodingOf, geneColors } from './geneColor.ts'
import { LaneGene, laneGeneFeatures, laneGeneFilter } from './geneGlyph.ts'
import { buildLaneCells } from './multiwayGeometry.ts'
import { PX_ORIGIN } from './multiwayRenderTypes.ts'

import type { GeneColors } from './geneColor.ts'
import type { Lane } from './laneStack.ts'
import type { SimpleFeatureSerializedNoId } from '@jbrowse/core/util'
import type { DisplayConfig } from '@jbrowse/plugin-features'

// An identity px map: a lane's px less PX_ORIGIN is the feature track's bp, and
// a flipped lane's is its mirror in WIDTH.
const WIDTH = 1000
const HEIGHT = 10
const GENE_START = 100
const GENE_END = 900

const goldenrod = { css: 'goldenrod', packed: cssColorToABGR('goldenrod') }
const fills = { fill: () => goldenrod, utr: () => goldenrod.packed }

const oneTranscript = new SimpleFeature({
  uniqueId: 'geneA',
  refName: 'chr1',
  start: GENE_START,
  end: GENE_END,
  strand: 1,
  name: 'geneA',
  type: 'gene',
  subfeatures: [
    {
      uniqueId: 'tA',
      refName: 'chr1',
      start: GENE_START,
      end: GENE_END,
      strand: 1,
      type: 'mRNA',
      subfeatures: [
        { uniqueId: 'e1', refName: 'chr1', start: 100, end: 300, type: 'exon' },
        { uniqueId: 'e2', refName: 'chr1', start: 500, end: 700, type: 'exon' },
        { uniqueId: 'e3', refName: 'chr1', start: 800, end: 900, type: 'exon' },
        { uniqueId: 'c1', refName: 'chr1', start: 200, end: 300, type: 'CDS' },
        { uniqueId: 'c2', refName: 'chr1', start: 500, end: 700, type: 'CDS' },
        { uniqueId: 'c3', refName: 'chr1', start: 800, end: 850, type: 'CDS' },
      ],
    },
  ],
})

const part = (uniqueId: string, type: string, start: number, end: number) => ({
  uniqueId,
  refName: 'chr1',
  start,
  end,
  type,
})

// The union of these isoforms matches none of them. The MANE-tagged one wins
// over the longest protein, which wins over the widest span, and it ends short
// of the gene.
const isoforms = new SimpleFeature({
  uniqueId: 'geneB',
  refName: 'chr1',
  start: GENE_START,
  end: GENE_END,
  strand: 1,
  name: 'geneB',
  type: 'gene',
  subfeatures: [
    {
      uniqueId: 'wide',
      refName: 'chr1',
      start: 100,
      end: 900,
      strand: 1,
      type: 'mRNA',
      subfeatures: [
        part('w1', 'exon', 100, 200),
        part('w2', 'exon', 800, 900),
        part('wc1', 'CDS', 150, 200),
        part('wc2', 'CDS', 800, 820),
      ],
    },
    {
      uniqueId: 'longest',
      refName: 'chr1',
      start: 100,
      end: 700,
      strand: 1,
      type: 'mRNA',
      subfeatures: [
        part('l1', 'exon', 100, 300),
        part('l2', 'exon', 400, 700),
        part('lc1', 'CDS', 200, 300),
        part('lc2', 'CDS', 400, 650),
      ],
    },
    {
      uniqueId: 'select',
      refName: 'chr1',
      start: 150,
      end: 600,
      strand: 1,
      type: 'mRNA',
      tag: 'MANE Select',
      subfeatures: [
        part('s1', 'exon', 150, 250),
        part('s2', 'exon', 350, 450),
        part('s3', 'exon', 550, 600),
        part('sc1', 'CDS', 200, 250),
        part('sc2', 'CDS', 350, 450),
        part('sc3', 'CDS', 550, 580),
      ],
    },
  ],
})

const spliced = (
  type: string,
  strand: number | undefined,
  subfeatures: SimpleFeatureSerializedNoId[],
) =>
  new SimpleFeature({
    uniqueId: `${type}-${strand}`,
    refName: 'chr1',
    start: GENE_START,
    end: GENE_END,
    strand,
    type,
    subfeatures,
  })

const minusStrand = spliced('mRNA', -1, [
  part('m1', 'exon', 100, 300),
  part('m2', 'exon', 500, 900),
  part('mc1', 'CDS', 250, 300),
  part('mc2', 'CDS', 500, 700),
])

// GENCODE's GTF, whose UTR rows count the stop codon its CDS rows leave out
const stopCodonApart = spliced('transcript', 1, [
  part('ge1', 'exon', 100, 300),
  part('ge2', 'exon', 500, 900),
  part('gc1', 'CDS', 250, 300),
  part('gc2', 'CDS', 500, 697),
  part('gs', 'stop_codon', 697, 700),
  part('gu1', 'UTR', 100, 250),
  part('gu2', 'UTR', 697, 900),
])

const blocks = spliced('', undefined, [
  part('b1', 'block', 100, 200),
  part('b2', 'block', 400, 500),
  part('b3', 'block', 850, 900),
])

const utrOnly = spliced('mRNA', 1, [
  part('u1', 'five_prime_UTR', 100, 300),
  part('u2', 'three_prime_UTR', 600, 900),
])

const intronRows = spliced('ncRNA', 1, [
  part('i1', 'exon', 100, 300),
  part('i2', 'intron', 300, 600),
  part('i3', 'exon', 600, 900),
])

const intronOnly = spliced('ncRNA', 1, [part('only', 'intron', 300, 600)])

const splicedTrna = spliced('gene', 1, [
  {
    ...part('trna', 'tRNA', GENE_START, GENE_END),
    subfeatures: [part('trnaIntron', 'intron', 300, 600)],
  },
])

const groupTwoIntron = spliced('gene', 1, [
  part('ribozyme', 'group_II_intron', 300, 600),
])

const config: DisplayConfig = {
  featureHeight: HEIGHT,
  subfeatureLabels: 'none',
  transcriptTypes: ['mRNA'],
  canonicalTranscriptField: DEFAULT_CANONICAL_TRANSCRIPTS.field,
  canonicalTranscriptTags: [...DEFAULT_CANONICAL_TRANSCRIPTS.tags],
  containerTypes: [],
  transcriptMode: 'all',
  tooltip: '',
  filter: [],
  color: { value: undefined, field: '' },
  utrColor: undefined,
  labels: { name: '', description: '' },
}

const jexl = createJexlInstance()

function render({
  genes,
  transcriptMode = 'all',
  flipped = false,
  color = config.color,
  colors = fills,
}: {
  genes: LaneGene[]
  transcriptMode?: 'all' | 'representative'
  flipped?: boolean
  color?: DisplayConfig['color']
  colors?: GeneColors
}) {
  const track = buildFeatureRenderData({
    features: genes.map(gene => gene.feature),
    config: { ...config, transcriptMode, color },
    jexl,
    regionStart: 0,
    regionEnd: WIDTH,
  })
  const spanOf = (_refName: string, start: number, end: number) =>
    flipped ? [WIDTH - start, WIDTH - end] : [start, end]
  const { glyphs: lane } = buildLaneCells({
    lane: {
      glyphTop: 0,
      spanOf,
      spansOf: (refName: string, start: number, end: number) => [
        spanOf(refName, start, end),
      ],
      baseline: [[0, WIDTH]],
      holes: [],
      canon: (refName: string) => refName,
      placements: new Map(),
    } as unknown as Lane,
    genes,
    glyphHeight: HEIGHT,
    width: WIDTH,
    colors: {
      genes: colors,
      boxes: fills,
      stroke: '#222',
      divider: '#ccc',
      sequence: '#888',
    },
  })
  return { track, lane, trackTop: Math.min(...track.rectYs) }
}

const drawnGene = (feature: SimpleFeature) => new LaneGene(feature, config)

/** px of the ends of each primitive as a lane at identity holds them */
const laneXs = (positions: ArrayLike<number>) =>
  Array.from(positions, x => x - PX_ORIGIN)

/** the track's bp on screen, the way a reversed view mirrors them */
function trackXs(positions: ArrayLike<number>, flipped: boolean) {
  const xs = Array.from(positions)
  return flipped
    ? xs.map((_, i) => WIDTH - xs[i % 2 === 0 ? i + 1 : i - 1]!)
    : xs
}

const mirroredStrands = (strands: ArrayLike<number>, flipped: boolean) =>
  Array.from(strands, strand => (flipped && strand ? -strand : strand))

const round = (n: number) => Number(n.toFixed(3))

// Each side measures y from its own row top; the two lay rows out differently.
function boxes(
  xs: number[],
  ys: Float32Array,
  heights: Float32Array,
  flags: Uint32Array,
  top: number,
) {
  const out: [number, number, number, number, number][] = []
  for (let i = 0; i < ys.length; i++) {
    out.push([
      xs[i * 2]!,
      xs[i * 2 + 1]!,
      round(ys[i]! - top),
      round(heights[i]!),
      flags[i]!,
    ])
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
}

function lines(
  xs: number[],
  ys: Float32Array,
  directions: number[],
  top: number,
) {
  const out: [number, number, number, number][] = []
  for (let i = 0; i < ys.length; i++) {
    out.push([xs[i * 2]!, xs[i * 2 + 1]!, round(ys[i]! - top), directions[i]!])
  }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])
}

const laneBoxes = ({ lane }: ReturnType<typeof render>) =>
  boxes(
    laneXs(lane.rectPositions),
    lane.rectYs,
    lane.rectHeights,
    lane.rectDensityFade,
    0,
  )

const trackBoxes = (
  { track, trackTop }: ReturnType<typeof render>,
  flipped = false,
) =>
  boxes(
    trackXs(track.rectPositions, flipped),
    track.rectYs,
    track.rectHeights,
    track.rectDensityFade,
    trackTop,
  )

const SHAPES = [
  ['one transcript', oneTranscript, 'all'],
  ['the representative of several', isoforms, 'representative'],
  ['a minus-strand transcript', minusStrand, 'all'],
  ['a GTF transcript, its stop codon a row apart', stopCodonApart, 'all'],
  ['the blocks of a BED row', blocks, 'all'],
  ['a transcript of UTRs alone', utrOnly, 'all'],
  ['a non-coding transcript naming its introns', intronRows, 'all'],
  ['a transcript naming an intron alone', intronOnly, 'all'],
  ['a gene whose tRNA names an intron alone', splicedTrna, 'all'],
  ['a gene of one group II intron', groupTwoIntron, 'all'],
] as const

describe.each(
  SHAPES.flatMap(([name, feature, transcriptMode]) =>
    [false, true].map(flipped => ({
      name: flipped ? `${name}, flipped` : name,
      feature,
      transcriptMode,
      flipped,
    })),
  ),
)('$name', ({ feature, transcriptMode, flipped }) => {
  const drawn = render({
    genes: [drawnGene(feature)],
    transcriptMode,
    flipped,
  })
  const { track, lane, trackTop } = drawn

  test('a lane emits the boxes the feature track emits, at its UTR height and centring', () => {
    expect(laneBoxes(drawn)).toEqual(trackBoxes(drawn, flipped))
  })

  test('a lane connects the introns the feature track connects, on the box centre', () => {
    // the lane's own baseline has no counterpart on the feature track
    const laneIntrons = lines(
      laneXs(lane.linePositions),
      lane.lineYs,
      [...lane.lineDirections],
      0,
    ).filter(([start, end]) => start >= GENE_START && end <= GENE_END)
    expect(laneIntrons).toEqual(
      lines(
        trackXs(track.linePositions, flipped),
        track.lineYs,
        mirroredStrands(track.lineDirections, flipped),
        trackTop,
      ),
    )
    // rectYs is a box top and lineYs its centre, half a height below
    expect(laneIntrons.every(l => l[2] === HEIGHT / 2)).toBe(true)
  })

  test('a lane anchors the strand arrow where the feature track does', () => {
    const arrows = (
      xs: number[],
      ys: Float32Array,
      directions: number[],
      top: number,
    ) => [...ys].map((y, i) => [xs[i]!, round(y - top), directions[i]!])
    expect(
      arrows(laneXs(lane.arrowXs), lane.arrowYs, [...lane.arrowDirections], 0),
    ).toEqual(
      arrows(
        Array.from(track.arrowXs, x => (flipped ? WIDTH - x : x)),
        track.arrowYs,
        mirroredStrands(track.arrowDirections, flipped),
        trackTop,
      ),
    )
  })
})

function laneColors(color: Record<string, unknown>) {
  const conf = configSchemaFactory().create(
    {
      type: 'MultiWaySyntenyDisplay',
      displayId: 'parity',
      encoding: { color },
    },
    { pluginManager: { jexl } },
  )
  return geneColors(
    conf,
    geneColorEncodingOf(colorSnapshotOf(conf.encoding.color)),
    undefined,
    jexl,
  )
}

test('a stop codon a GTF writes apart draws as coding in a lane', () => {
  const { full, thin } = drawnGene(stopCodonApart).shape
  expect(full).toEqual([
    [250, 300],
    [500, 700],
  ])
  expect(thin).toEqual([
    [100, 250],
    [700, 900],
  ])
})

test.each([intronOnly, splicedTrna, groupTwoIntron])(
  'a feature whose only parts are introns draws one box over its span',
  feature => {
    const drawn = render({ genes: [drawnGene(feature)] })
    const whole = [[GENE_START, GENE_END, 0, HEIGHT, 0]]
    expect(trackBoxes(drawn)).toEqual(whole)
    expect(laneBoxes(drawn)).toEqual(whole)
  },
)

test.each([
  "jexl:startsWith(feature.note,'k')?'red':'blue'",
  'jexl:feature.note',
])('a lane paints the boxes %s fails on as the feature track does', value => {
  const { lane, track } = render({
    genes: [drawnGene(oneTranscript)],
    color: { value, field: '' },
    colors: laneColors({ value }),
  })
  const painted = new Set(lane.rectColors)
  expect(painted).toEqual(new Set(track.rectColors))
  expect(painted).toEqual(new Set([cssColorToABGR(MISCONFIGURED_COLOR)]))
})

test('a lane files a gene under the value the feature track reads off its transcript', () => {
  const field = 'transcriptType'
  const aggregated = new SimpleFeature({
    ...part('aggregated', 'gene', GENE_START, GENE_END),
    subfeatures: [
      {
        ...part('tx', 'mRNA', GENE_START, GENE_END),
        [field]: 'protein_coding',
        subfeatures: [
          part('x', 'exon', GENE_START, GENE_END),
          part('c', 'CDS', 200, 800),
        ],
      },
    ],
  })
  const { lane, track } = render({
    genes: [drawnGene(aggregated)],
    color: { value: undefined, field },
    colors: laneColors({ field }),
  })
  expect(lane.hits.map(hit => hit.fill?.key)).toEqual(['protein_coding'])
  expect(track.colorValues!.values).toEqual(['protein_coding'])
  expect(new Set(track.rectColorValues)).toEqual(new Set([1]))
})

test("a lane draws a tRNA beside a gene, and no gene its track's filter drops", () => {
  const locus = (
    uniqueId: string,
    type: string,
    start: number,
    gene_biotype: string,
  ) =>
    new SimpleFeature({
      ...part(uniqueId, type, start, start + 100),
      gene_biotype,
    })
  const coding = locus('coding', 'gene', 100, 'protein_coding')
  const trna = locus('trna', 'tRNA', 300, 'protein_coding')
  const pseudo = locus('pseudo', 'gene', 500, 'pseudogene')
  const filters = laneGeneFilter({
    trackId: 'genes',
    type: 'FeatureTrack',
    displays: [
      {
        type: 'LinearBasicDisplay',
        filter: [
          'geneLike',
          { field: 'gene_biotype', equal: 'protein_coding' },
        ],
      },
    ],
  })
  const admitted = new SerializableFilterChain({ filters, jexl })
  const genes = laneGeneFeatures(
    [coding, trna, pseudo].filter(f => admitted.passes(f)),
    config,
  )
  expect(genes.map(gene => gene.feature.id())).toEqual(['coding', 'trna'])
  const drawn = render({ genes })
  expect(laneBoxes(drawn)).toEqual(trackBoxes(drawn))
  expect(laneBoxes(drawn)).toHaveLength(2)
})
