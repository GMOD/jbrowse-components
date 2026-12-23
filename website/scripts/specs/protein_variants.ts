import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

import { UCSC_HG38_CONFIG } from '../screenshot-spec-helpers.ts'
import { PARK_CURSOR } from '../screenshot-spec-types.ts'
import { pageTrack } from './pageTrack.ts'

import type {
  Annotation,
  ScreenshotSpec,
  SessionUrlSpec,
} from '../screenshot-spec-types.ts'

// Captions name a direction; these numbers, read off the tracks' files, back it:
//   HBB rs334 (codon 7 GAG>GTG): 182 het, 1 hom of 3,202 genomes; rs713040
//   (His3, synonymous) 1,143 het, 1,725 hom. The GWAS filter keeps one row per
//   trait at the codon.
//   SOD1 E40K (canFam4): no wolf or coyote carries it; 198 of the 1,920 dogs
//   (breed, village, mixed) do. The intronic SNV at chr31:27,122,819 is in 62
//   of 63 wolves and all 4 coyotes.
//   AGL11 codon 197: Arg in Pinot Noir, Leu in A0A217EJJ0 (cv. Sultanina);
//   AlphaFold pLDDT 57.6 there.

const MAPPED_CHAIN = { color: { field: 'mappedChain' } }

export interface ViewJson {
  [key: string]: unknown
}

interface LayoutPanel {
  id: string
  size: number
  activeTabId: string
  tabs: { id: string; viewIds: string[] }[]
}

export interface SessionJson {
  layout?: { children: LayoutPanel[] }
  useWorkspaces?: boolean
  activePanelId?: string
  views: ViewJson[]
  sessionTracks?: object[]
  highlights?: object[]
}

export function readSession(file: string): SessionJson {
  return JSON.parse(
    readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8'),
  )
}

export function residueNames({
  marked,
  rest,
  key,
  title,
}: {
  marked: Record<number, string>
  rest: string
  key: { name: string; color: string }[]
  title: string
}) {
  return {
    transform: [{ type: 'lookup', from: { values: marked }, default: rest }],
    encoding: {
      color: {
        field: 'value',
        scale: {
          domain: key.map(({ name }) => name),
          range: key.map(({ color }) => color),
        },
        legend: { title },
      },
    },
  }
}

interface SessionOptions {
  loc: string
  tracks: object[]
  sessionTracks?: object[]
  msaHeight?: number
  domains?: boolean
  legend?: boolean
  turnedOff?: string[]
  proteinColor?: object
  hideTracks?: string[]
  pairStructure?: object
  pairColor?: object
  highlights?: object[]
  msaReference?: string
  // keep the genome view alone, for a step that changes only its tracks
  genomeOnly?: boolean
}

function linkedSession(
  base: SessionJson,
  config: string,
  msaName: string,
  region: object,
  {
    loc,
    tracks,
    sessionTracks = [],
    msaHeight = 560,
    domains = false,
    turnedOff = [],
    proteinColor,
    hideTracks = [],
    pairStructure,
    pairColor,
    highlights,
    msaReference,
    genomeOnly = false,
  }: SessionOptions,
) {
  const session = structuredClone(base)
  const [lgv, msa, protein] = session.views as [ViewJson, ViewJson, ViewJson]
  lgv.loc = loc
  lgv.tracks = tracks
  lgv.axis = { grid: true }
  msa.height = msaHeight
  msa.displayName = msaName
  msa.showDomains = domains
  msa.region = region
  if (msaReference) {
    msa.relativeTo = msaReference
  }
  if (turnedOff.length > 0) {
    msa.turnedOffFeatures = Object.fromEntries(turnedOff.map(a => [a, true]))
  }
  protein.height = 780
  if (proteinColor) {
    protein.encoding = { color: proteinColor }
  }
  if (domains) {
    lgv.translation = { frame: false }
    msa.domainsOnGenome = true
    protein.encoding = { color: { field: 'alignmentDomain' } }
  }
  if (hideTracks.length > 0) {
    msa.turnedOffTracks = {
      ...(msa.turnedOffTracks as object | undefined),
      ...Object.fromEntries(hideTracks.map(t => [t, true])),
    }
  }
  if (pairStructure) {
    const pair = structuredClone(protein)
    pair.id = `${protein.id as string}-pair`
    pair.structures = (protein.structures as object[]).map(st => ({
      ...st,
      ...pairStructure,
    }))
    if (pairColor) {
      pair.encoding = { color: pairColor }
    }
    session.views.push(pair)
    const [left, right] = session.layout!.children as [LayoutPanel, LayoutPanel]
    left.size = 34
    right.size = 33
    session.layout!.children.push({
      id: 'panel-right-pair',
      size: 33,
      activeTabId: 'tab-right-pair',
      tabs: [{ id: 'tab-right-pair', viewIds: [pair.id as string] }],
    })
  }
  session.sessionTracks = sessionTracks
  if (highlights) {
    session.highlights = highlights
  }
  if (genomeOnly) {
    session.views = [lgv]
    delete session.layout
    delete session.useWorkspaces
    delete session.activePanelId
  }
  return `?config=${encodeURIComponent(config)}&session=encoded-${deflateSync(
    JSON.stringify(session),
  ).toString('base64url')}`
}

const READY = {
  readySelector:
    'body:has([data-testid="protein-view-ready"]):has([data-testid="msa_canvas"])',
  readyTimeout: 300000,
  hideSelectors: ['.msp-background-tasks', '.msp-highlight-info'],
  tooltip: 'hide',
  viewportWidth: 2000,
  viewportHeight: 1050,
} satisfies Partial<SessionUrlSpec>

// A figure of the genome view alone, for a step that only adds its tracks
const READY_GENOME = {
  readyTimeout: 300000,
  tooltip: 'hide',
  viewportWidth: 1500,
} satisfies Partial<SessionUrlSpec>

const RESET_ZOOM = [
  { type: 'click' as const, selector: 'button[title="Reset Zoom"]' },
  PARK_CURSOR,
  { type: 'delay' as const, ms: 1500 },
]

function hoverAlignment({ dx, dy }: { dx?: number; dy: number }) {
  return [
    ...RESET_ZOOM,
    {
      type: 'hover' as const,
      anchor: {
        selector: '[data-testid="msa_canvas"]',
        ...(dx === undefined ? {} : { alignX: 'left' as const, dx }),
        alignY: 'top' as const,
        dy,
      },
    },
    { type: 'delay' as const, ms: 1500 },
  ]
}

function codonCallout(
  text: string,
  trackId: string,
  gene: string,
  loc: string,
  fontSize = 18,
): Annotation {
  return {
    type: 'text',
    text,
    fontSize,
    leader: true,
    anchor: { trackId, feature: gene, loc },
    dx: 150,
    dy: 30,
  }
}

const HBB_SESSION = readSession('protein_browser_hbb.session.json')
const HBB_GENES = 'hg38-ncbiRefSeqSelect'
const KG = 'kgp3202_chr11_snv'
const SICKLE_CELL_PAGE = 'tutorials/protein_variants_sickle_cell.md'
const KG_TRACK = pageTrack(SICKLE_CELL_PAGE, KG)
export const GWAS_SUBSET = 'gwasCatalog_sickle_cell_traits'
export const GWAS_SUBSET_TRACK = {
  type: 'FeatureTrack',
  trackId: GWAS_SUBSET,
  name: 'GWAS Catalog at rs334, one record per trait',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BedTabixAdapter',
    bedGzLocation: {
      uri: 'https://jbrowse.org/ucsc/hg38/gwasCatalog.bed.gz',
    },
    index: {
      indexType: 'CSI',
      location: {
        uri: 'https://jbrowse.org/ucsc/hg38/gwasCatalog.bed.gz.csi',
      },
    },
  },
  displayDefaults: {
    filter: [
      "jexl:feature.name == 'rs334'",
      "jexl:feature.trait in ['Malaria', 'Hereditary hemolytic anemias (PheCode 282)', 'Glycated hemoglobin levels', 'Chronic Kidney Disease, Stage III (PheCode 585.33)']",
      "jexl:feature.pValue in ['4E-69', '1E-323', '3E-39', '9E-31']",
    ],
    labels: {
      name: 'trait',
      description:
        "jexl:'p=' + feature.pValue + ', ' + substring(feature.pubDate, 0, 4) + ', ' + feature.author",
    },
  },
}
const RS334 = 'chr11:5,227,002'
// Inside the run of rs334 heterozygotes the sort puts under the one
// homozygote.
const SICKLE_CARRIER = { trackId: KG, row: 'HG03445', loc: RS334 }
const RS713040 = 'chr11:5,227,013'
const KG_SORTED = {
  trackId: KG,
  type: 'LinearVariantDisplay',
  height: 330,
  sortRowsBy: { refName: 'chr11', pos: 5_227_001 },
}
const HBB_GENE_TRACK = { trackId: HBB_GENES, height: 60 }
const HBB_CODON_7 = 'chr11:5226956-5227046[rev]'

// codon 7 on the genome; the structure labels Val6
const E6V = {
  assemblyName: 'hg38',
  refName: 'chr11',
  start: 5227000,
  end: 5227003,
  label: 'E6V',
}

function hbbSession({
  msaEnd = 31,
  assembly,
  pdbId,
  e6vBand = true,
  ...options
}: Partial<SessionOptions> &
  Pick<SessionOptions, 'tracks'> & {
    msaEnd?: number
    assembly?: string
    pdbId?: string
    // the E6V band; its tint over the genotype matrix turns blue cells teal
    e6vBand?: boolean
  }) {
  const session = structuredClone(HBB_SESSION)
  session.highlights = e6vBand ? [E6V] : []
  session.views[1]!.relativeTo = 'human_query'
  const protein = session.views[2]!
  protein.encoding = MAPPED_CHAIN
  if (assembly || pdbId) {
    protein.structures = (protein.structures as object[]).map(s => ({
      ...s,
      ...(assembly ? { assembly } : {}),
      ...(pdbId ? { pdbId } : {}),
    }))
  }
  return linkedSession(
    session,
    decodeURIComponent(UCSC_HG38_CONFIG),
    'HBB orthologs',
    { row: 'human_query', start: 1, end: msaEnd },
    { loc: HBB_CODON_7, ...options },
  )
}

const HBB_FONT_SIZE = 23
const SICKLE_CODON = 'The sickle-cell change: GAG to GTG'
const SICKLE_CARRIERS = 'Sickle allele: carriers nearly all have one copy'
const RS713040_CONTROL = 'A common synonymous variant nearby'

// The codon column's px width follows the figure's zoom, so each figure passes
// its own `controlDx`.
function kgCallouts(controlDx: number): Annotation[] {
  return [
    {
      type: 'text',
      text: SICKLE_CARRIERS,
      fontSize: HBB_FONT_SIZE,
      maxWidth: 340,
      leader: true,
      anchor: SICKLE_CARRIER,
      dx: 250,
      dy: 40,
    },
    {
      type: 'text',
      text: RS713040_CONTROL,
      fontSize: HBB_FONT_SIZE,
      maxWidth: 340,
      leader: true,
      anchor: { trackId: KG, loc: RS713040, fracY: 0.75 },
      dx: controlDx,
      dy: 0,
    },
  ]
}

const SOD1_SESSION = readSession('sod1_canfam4.session.json')
const CANFAM4_CONFIG = 'https://jbrowse.org/ucsc/canFam4/config.json'
const SOD1_GENES = 'canFam4-ncbiRefSeqCurated'
const DOG10K = 'dog10k_sod1'
const DOG10K_TRACK = pageTrack(
  'tutorials/protein_variants_dog_myelopathy.md',
  DOG10K,
)
const SOD1_CODON = 'chr31:27123013-27123103'
const SOD1_E40K = 'chr31:27,123,057'
const SOD1_CONTROL = 'chr31:27,122,819'
const SOD1_GENE_TRACK = { trackId: SOD1_GENES, height: 60 }

function sod1Session(options: SessionOptions) {
  const session = structuredClone(SOD1_SESSION)
  const [, msa, protein] = session.views as [ViewJson, ViewJson, ViewJson]
  msa.orthologParams = { ...(msa.orthologParams as object), maxSpecies: 30 }
  protein.encoding = MAPPED_CHAIN
  return linkedSession(
    session,
    CANFAM4_CONFIG,
    'SOD1 orthologs',
    { row: 'dog_query', start: 25, end: 55 },
    options,
  )
}

const AGL11_SESSION = readSession('protein_browser_agl11.session.json')
const GRAPE_GENES = 'GCF_030704535.1-ncbiRefSeqCurated'
const AGL11_R197 = 'chr18:32,255,718'
// The model's C-terminal helix side-on, residues 182-212 across the frame:
// ~/src/protein-figure-builders/gallery/motif_cameras.py
const AGL11_ON_HELIX: SessionJson = (() => {
  const session = structuredClone(AGL11_SESSION)
  session.views[2]!.camera = {
    position: [85.938, 42.293, -102.2],
    target: [49.809, 31.465, -77.655],
    up: [-0.0985, 0.9559, 0.2766],
    mode: 'orthographic',
  }
  return session
})()

const HG38_GENES = 'hg38-ncbiRefSeqSelect'
const HG38_GENE_TRACK = { trackId: HG38_GENES, height: 60 }
const HOTSPOT_FONT_SIZE = 23

interface Hotspot {
  label: string
  refName: string
  start: number
  end: number
}

interface HotspotGene {
  session: SessionJson
  gene: string
  hotspots: Hotspot[]
}

function hotspotSession(
  { session: base, gene, hotspots }: HotspotGene,
  region: { start: number; end: number },
  options: Omit<SessionOptions, 'highlights'>,
) {
  const session = structuredClone(base)
  const [, msa, protein] = session.views as [ViewJson, ViewJson, ViewJson]
  msa.relativeTo = 'human_query'
  if (options.domains && !options.legend) {
    msa.showDomainLegend = false
  }
  protein.encoding = MAPPED_CHAIN
  return linkedSession(
    session,
    decodeURIComponent(UCSC_HG38_CONFIG),
    `${gene} orthologs`,
    { row: 'human_query', ...region },
    {
      ...options,
      highlights: hotspots.map(h => ({
        ...h,
        assemblyName: 'hg38',
      })),
    },
  )
}

function hoverCodon(loc: string) {
  return [
    ...RESET_ZOOM,
    { type: 'hover' as const, anchor: { trackId: HG38_GENES, loc } },
    { type: 'delay' as const, ms: 1500 },
  ]
}

// `grow` adds px to the domain track so every site's row shows.
const domainTrackTestid = (gene: string) =>
  `trackRenderingContainer-lgv-${gene}-msaview-domains-msa-${gene}`

const domainTrackReady = (gene: string) =>
  `:has([data-testid="${domainTrackTestid(gene)}"])`

function domainFigure(
  gene: string,
  codon: string,
  grow = 0,
  keepLegend = false,
) {
  const testid = domainTrackTestid(gene)
  const handle = {
    selector: `[data-testid="${testid}"]`,
    alignY: 'bottom' as const,
    dy: 2,
  }
  const resize = {
    type: 'drag' as const,
    fromAnchor: handle,
    toAnchor: { ...handle, dy: handle.dy + grow },
  }
  return {
    ...READY,
    readySelector: `${READY.readySelector}${domainTrackReady(gene)}`,
    viewportWidth: 2300,
    ...(keepLegend
      ? {}
      : {
          clicksChange:
            grow > 0
              ? "close the domain track's legend and grow the track"
              : "close the domain track's legend",
        }),
    actions: [
      ...(keepLegend
        ? []
        : [
            {
              type: 'click' as const,
              selector: `[data-track-overlay-slot]:has([data-testid="${testid}"]) [aria-label="Hide legend"]`,
            },
          ]),
      ...(grow > 0 ? [resize] : []),
      { type: 'waitForAppSettled' as const },
      ...hoverCodon(codon),
    ],
  }
}

function residueCallout(
  text: string,
  residue: string,
  dx: number,
  dy: number,
): Annotation {
  return {
    type: 'text',
    text,
    fontSize: HOTSPOT_FONT_SIZE,
    leader: true,
    anchor: { residue },
    dx,
    dy,
  }
}

// From the GenPept CDD features and the launched ortholog alignments:
//   KRAS G12 and G13 sit in the G1 box, Q61 in Switch II.
//   HBB residue 7 lies outside every CDD domain.
//   Every aligned row keeps the hotspot residue.

// KRAS NM_004985.5, minus strand: G12 and G13 open exon 2's coding run, Q61
// sits in exon 3.
const KRAS: HotspotGene = {
  session: readSession('protein_browser_kras.session.json'),
  gene: 'KRAS',
  hotspots: [
    { label: 'G12', refName: 'chr12', start: 25245348, end: 25245351 },
    { label: 'G13', refName: 'chr12', start: 25245345, end: 25245348 },
    { label: 'Q61', refName: 'chr12', start: 25227340, end: 25227343 },
  ],
}
const KRAS_DOMAIN_WINDOWS =
  'chr12:25245328-25245372[rev] chr12:25227320-25227364[rev]'
const KRAS_G12 = 'chr12:25,245,350'

// The grant renewal's figure (grant_callout_sizes.ts) starts from the
// three-view 1000 Genomes capture the tutorial used to show.
export const HBB_1000G_THREE_VIEWS: SessionUrlSpec = {
  mode: 'url',
  name: 'protein/hbb_1000_genomes',
  url: hbbSession({
    tracks: [HBB_GENE_TRACK, { trackId: GWAS_SUBSET, height: 170 }, KG_SORTED],
    sessionTracks: [GWAS_SUBSET_TRACK, KG_TRACK],
    msaHeight: 300,
  }),
  ...READY,
  viewportHeight: 1210,
  actions: hoverAlignment({ dx: 193, dy: 8 }),
  annotations: kgCallouts(190),
}

// What tour-specs.ts opens: hbb_1000_genomes before its rows are sorted, at the
// row height that fits them all in the track.
export const sickleTourFixtures = {
  trackId: KG,
  // the variant's record above the genotypes: a reference cell opens no menu
  record: { trackId: KG, loc: RS334, fracY: 0.13 },
  unsorted: hbbSession({
    tracks: [
      HBB_GENE_TRACK,
      {
        trackId: KG,
        type: 'LinearVariantDisplay',
        height: 440,
        legend: { show: false },
      },
    ],
    sessionTracks: [KG_TRACK],
    genomeOnly: true,
    e6vBand: false,
  }),
}

export const proteinVariantSpecs: ScreenshotSpec[] = [
  {
    mode: 'url',
    name: 'protein/hbb_codon_hover',
    url: hbbSession({ tracks: [HBB_GENE_TRACK] }),
    ...READY,
    actions: hoverAlignment({ dx: 193, dy: 232 }),
    annotations: [
      codonCallout(SICKLE_CODON, HBB_GENES, 'HBB', RS334, HBB_FONT_SIZE),
    ],
  },
  {
    // 2 px rows: at auto-fit the 183 carriers of 3,202 genomes are a few px
    mode: 'url',
    name: 'protein/hbb_1000_genomes',
    url: hbbSession({
      tracks: [
        HBB_GENE_TRACK,
        // the caption and the callouts decode the blues; the key sat on the
        // deletion records' right ends
        {
          ...KG_SORTED,
          height: 560,
          rows: { step: 2 },
          legend: { show: false },
        },
      ],
      sessionTracks: [KG_TRACK],
      genomeOnly: true,
      e6vBand: false,
    }),
    ...READY_GENOME,
    readyText: '1000 Genomes',
    viewportHeight: 860,
    annotations: kgCallouts(260),
  },
  {
    mode: 'url',
    name: 'protein/sod1_codon_hover',
    url: sod1Session({ loc: SOD1_CODON, tracks: [SOD1_GENE_TRACK] }),
    ...READY,
    // on dog_query's row, under four other mammals
    actions: hoverAlignment({ dy: 72 }),
    annotations: [
      codonCallout(
        'Codon 40, GAA on the transcript',
        SOD1_GENES,
        'SOD1',
        SOD1_E40K,
      ),
      {
        type: 'text',
        text: 'Lys40: 7WX0 is the E40K protein',
        fontSize: 18,
        leader: true,
        anchor: { residue: 'A:40' },
        dx: -160,
        dy: -170,
      },
    ],
  },
  {
    // the step adds a genome track only; `facet` bands the rows by the
    // sheet's category, so the wolf rows can be pointed at
    mode: 'url',
    name: 'protein/sod1_dog10k',
    url: sod1Session({
      loc: `chr31:27122805-27122834 ${SOD1_CODON}`,
      tracks: [
        SOD1_GENE_TRACK,
        { trackId: DOG10K, type: 'LinearVariantDisplay', height: 1100 },
      ],
      sessionTracks: [DOG10K_TRACK],
      genomeOnly: true,
    }),
    ...READY_GENOME,
    readyText: 'Dog10K SNVs at SOD1',
    viewportHeight: 1420,
    annotations: [
      {
        type: 'text',
        text: 'No wolf carries E40K',
        fontSize: 20,
        leader: true,
        anchor: {
          trackId: DOG10K,
          row: 'Wolf',
          loc: SOD1_E40K,
          genotype: '0/0',
        },
        dx: 200,
        dy: 130,
      },
      {
        type: 'text',
        text: 'Wolves carry this intronic SNV',
        fontSize: 20,
        leader: true,
        anchor: { trackId: DOG10K, row: 'Wolf', loc: SOD1_CONTROL },
        dx: 260,
        dy: 130,
      },
    ],
  },
  {
    mode: 'url',
    name: 'protein/agl11_codon_hover',
    url: linkedSession(
      AGL11_ON_HELIX,
      'https://jbrowse.org/hubs/genark/GCF/030/704/535/GCF_030704535.1/config.json',
      'AGL11 orthologs',
      { row: 'wine_grape_query', start: 182, end: 212 },
      {
        loc: 'chr18:32255673-32255763[rev]',
        tracks: [{ trackId: GRAPE_GENES, height: 60 }],
      },
    ),
    ...READY,
    hideSelectors: [
      ...READY.hideSelectors,
      // react-msaview's load-warnings badge, about rows whose names did not
      // resolve, which the figure does not discuss
      'button[aria-label="Dismiss warnings"]',
    ],
    // the session's camera frames the helix, so no Reset Zoom
    actions: hoverAlignment({ dy: 24 }).slice(RESET_ZOOM.length),
    annotations: [
      codonCallout(
        'Codon 197, CGC in Pinot Noir',
        GRAPE_GENES,
        'MADS5',
        AGL11_R197,
      ),
      {
        type: 'text',
        text: 'Leu197: confidence drops here',
        fontSize: 18,
        leader: true,
        anchor: { residue: 'A:197' },
        dx: -220,
        dy: -120,
      },
    ],
  },
  {
    mode: 'url',
    name: 'protein/kras_domains_three_views',
    url: hotspotSession(
      KRAS,
      { start: 1, end: 75 },
      {
        loc: KRAS_DOMAIN_WINDOWS,
        tracks: [HG38_GENE_TRACK],
        msaHeight: 490,
        domains: true,
      },
    ),
    ...domainFigure('KRAS', KRAS_G12, 110),
    viewportHeight: 1220,
    annotations: [
      {
        type: 'text',
        text: 'Switch II on the gene',
        fontSize: HOTSPOT_FONT_SIZE,
        leader: true,
        anchor: {
          trackId: 'msaview-domains-msa-KRAS',
          feature: 'Switch II region',
        },
        dx: 120,
        dy: 90,
      },
      residueCallout('Switch II on 6OIM', 'A:65', 150, 330),
    ],
  },
]
