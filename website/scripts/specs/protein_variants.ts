import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { deflateSync } from 'node:zlib'

import { UCSC_HG38_CONFIG, sessionSpec } from '../screenshot-spec-helpers.ts'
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
  // a figure's views without what does not carry its point: the genome
  // view's toolbar, the protein view's track panel and sequence strip, and
  // the alignment's computed tracks
  compact?: boolean
  proteinHeight?: number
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
    compact = false,
    proteinHeight = 780,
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
  protein.height = proteinHeight
  if (compact) {
    lgv.hideHeader = true
    protein.showProteinTracks = false
    protein.showAlignment = false
    msa.turnedOffTracks = {
      conservation: true,
      'property-conservation': true,
    }
  }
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
// READY, with Mol*'s viewport controls and the alignment-quality chip off too
const READY_FIGURE = {
  ...READY,
  hideSelectors: [
    ...READY.hideSelectors,
    '.msp-viewport-controls',
    '.msp-viewport-top-left-controls',
    '[data-testid="header-alignment-quality"]',
  ],
} satisfies Partial<SessionUrlSpec>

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
const GWAS = 'hg38-gwasCatalog'
const KG = 'kgp3202_chr11_snv'
const SICKLE_CELL_PAGE = 'tutorials/protein_variants_sickle_cell.md'
const KG_TRACK = pageTrack(SICKLE_CELL_PAGE, KG)
export const GWAS_SUBSET = 'gwasCatalog_sickle_cell_traits'
export const GWAS_SUBSET_TRACK = pageTrack(SICKLE_CELL_PAGE, GWAS_SUBSET)
const RS334 = 'chr11:5,227,002'
// Inside the run of rs334 heterozygotes the sort puts under the one
// homozygote.
const SICKLE_CARRIER = { trackId: KG, row: 'HG03445', loc: RS334 }
const MALARIA_GWAS_HIT = { trackId: GWAS_SUBSET, feature: 'Malaria' }
const RS713040 = 'chr11:5,227,013'
const KG_SORTED = {
  trackId: KG,
  type: 'LinearVariantDisplay',
  height: 330,
  sortRowsBy: { refName: 'chr11', pos: 5_227_001 },
}
const HBB_GENE_TRACK = { trackId: HBB_GENES, height: 60 }
const HBB_DOMAINS = 'msaview-domains-msa-HBB'
const HBB_CODON_7 = 'chr11:5226956-5227046[rev]'
const HBB_EXON_2_START = 'chr11:5226750-5226799[rev]'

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

// The five beta-like globins of the chr11 locus in their genome order, as the
// page's paste-in fence gives them. All are 147 residues and align without
// gaps. Column 88 (mature residue 87): Thr in beta, Gln in both gammas and
// delta, Lys in epsilon. Column 7 (mature Glu6): Glu in all five.
const HBB_PARALOGS = [
  '>HBE1_epsilon',
  'MVHFTAEEKAAVTSLWSKMNVEEAGGEALGRLLVVYPWTQRFFDSFGNLSSPSAILGNPKVKAHGKKVLTSFGD',
  'AIKNMDNLKPAFAKLSELHCDKLHVDPENFKLLGNVMVIILATHFGKEFTPEVQAAWQKLVSAVAIALAHKYH',
  '>HBG2_gamma',
  'MGHFTEEDKATITSLWGKVNVEDAGGETLGRLLVVYPWTQRFFDSFGNLSSASAIMGNPKVKAHGKKVLTSLGD',
  'AIKHLDDLKGTFAQLSELHCDKLHVDPENFKLLGNVLVTVLAIHFGKEFTPEVQASWQKMVTGVASALSSRYH',
  '>HBG1_gamma',
  'MGHFTEEDKATITSLWGKVNVEDAGGETLGRLLVVYPWTQRFFDSFGNLSSASAIMGNPKVKAHGKKVLTSLGD',
  'ATKHLDDLKGTFAQLSELHCDKLHVDPENFKLLGNVLVTVLAIHFGKEFTPEVQASWQKMVTAVASALSSRYH',
  '>HBD_delta',
  'MVHLTPEEKTAVNALWGKVNVDAVGGEALGRLLVVYPWTQRFFESFGDLSSPDAVMGNPKVKAHGKKVLGAFSD',
  'GLAHLDNLKGTFSQLSELHCDKLHVDPENFRLLGNVLVCVLARNFGKEFTPQMQAAYQKVVAGVANALAHKYH',
  '>HBB_beta',
  'MVHLTPEEKSAVTALWGKVNVDEVGGEALGRLLVVYPWTQRFFESFGDLSTPDAVMGNPKVKAHGKKVLGAFSD',
  'GLAHLDNLKGTFATLSELHCDKLHVDPENFRLLGNVLVCVLAHHFGKEFTPPVQAAYQKVVAGVANALAHKYH',
].join('\n')
// codon 88 on the genome, mature Thr87 on the structure
const T87 = {
  assemblyName: 'hg38',
  refName: 'chr11',
  start: 5226627,
  end: 5226630,
  label: 'T87',
}
const HBB_CODON_88 = 'chr11:5226600-5226660[rev]'
const HBB_T87 = 'chr11:5,226,629'

function hbbParalogSession() {
  const session = structuredClone(HBB_SESSION)
  session.highlights = [E6V, T87]
  const msa = session.views[1]!
  delete msa.orthologParams
  msa.data = { msa: HBB_PARALOGS }
  msa.querySeqName = 'HBB_beta'
  msa.relativeTo = 'HBB_beta'
  msa.rowHeight = 26
  msa.colWidth = 40
  session.views[2]!.encoding = MAPPED_CHAIN
  return linkedSession(
    session,
    decodeURIComponent(UCSC_HG38_CONFIG),
    'HBB and its paralogs',
    // the pocket's neighborhood, at cells wide enough to read
    { row: 'HBB_beta', start: 78, end: 96 },
    {
      loc: `${HBB_CODON_7} ${HBB_CODON_88}`,
      tracks: [HBB_GENE_TRACK],
      msaHeight: 280,
      compact: true,
      proteinHeight: 520,
    },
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
const CLINVAR_TRACK = { trackId: 'hg38-clinvarMain', height: 300 }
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
  // the hotspots the tutorial has highlighted by this step
  labels = hotspots.map(h => h.label),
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
      highlights: hotspots
        .filter(h => labels.includes(h.label))
        .map(h => ({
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

// hoverCodon, waiting on the app rather than a fixed delay
function hoverCodonSettled(loc: string) {
  return [
    { type: 'click' as const, selector: 'button[title="Reset Zoom"]' },
    PARK_CURSOR,
    { type: 'waitForAppSettled' as const },
    { type: 'hover' as const, anchor: { trackId: HG38_GENES, loc } },
    { type: 'waitForAppSettled' as const },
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
const KRAS_G12_WINDOW = 'chr12:25245320-25245380[rev]'
const KRAS_DOMAIN_WINDOWS =
  'chr12:25245328-25245372[rev] chr12:25227320-25227364[rev]'
const KRAS_G12 = 'chr12:25,245,350'

// BTG2 NM_006763.3, plus strand: codons 80 (AGG) and 141 (GTG) both sit in
// exon 2. In the protein browser's 101-row ortholog alignment, the 11
// anthropoid primates carry R80 and V141 and 70 rows, tarsier, galago and
// flying lemur among them, carry K80 and M141. AlphaFold pLDDT at 141 is 50.
const BTG2: HotspotGene = {
  // 30 species, as the page's Rows to align step asks, fit the pane with no
  // scrolling inside it
  session: (() => {
    const session = readSession('protein_browser_btg2.session.json')
    const msa = session.views[1]!
    msa.rowHeight = 18
    // letters only: the dots and the two highlighted columns carry the
    // figure, and a residue color scheme painted every other difference
    msa.colorSchemeName = 'none'
    ;(msa.orthologParams as { maxSpecies: number }).maxSpecies = 30
    return session
  })(),
  gene: 'BTG2',
  hotspots: [
    { label: 'R80', refName: 'chr1', start: 203307198, end: 203307201 },
    { label: 'V141', refName: 'chr1', start: 203307381, end: 203307384 },
  ],
}
const BTG2_WINDOW = 'chr1:203307180-203307400'
const BTG2_V141 = 'chr1:203,307,383'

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
    // the step adds genome tracks only, so the alignment and the structure
    // stay out of frame
    mode: 'url',
    name: 'protein/hbb_gwas_catalog',
    url: hbbSession({
      tracks: [
        HBB_GENE_TRACK,
        { trackId: GWAS, height: 150 },
        { trackId: GWAS_SUBSET, height: 180 },
      ],
      sessionTracks: [GWAS_SUBSET_TRACK],
      genomeOnly: true,
    }),
    ...READY_GENOME,
    readyText: 'Glycated hemoglobin levels',
    viewportHeight: 670,
    annotations: [
      {
        type: 'text',
        text: 'Every GWAS record at rs334',
        fontSize: HBB_FONT_SIZE,
        leader: true,
        anchor: { trackId: GWAS, loc: RS334, fracY: 0.5 },
        dx: -260,
        dy: 0,
      },
      {
        type: 'text',
        text: 'The strongest record for each trait',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 300,
        leader: true,
        anchor: { ...MALARIA_GWAS_HIT, alignX: 'left' },
        dx: -260,
        dy: 0,
      },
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
    name: 'protein/hbb_domains_three_views',
    url: hbbSession({
      tracks: [HBB_GENE_TRACK],
      loc: `${HBB_CODON_7} ${HBB_EXON_2_START}`,
      msaHeight: 490,
      domains: true,
      msaEnd: 75,
      assembly: 'deposited',
    }),
    // grown so the tetramer-interface row and its label show
    ...domainFigure('HBB', RS334, 60),
    viewportHeight: 1150,
    annotations: [
      {
        type: 'text',
        text: 'Glu6: in no domain or site',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 200,
        leader: true,
        anchor: { trackId: HBB_DOMAINS, loc: RS334, fracY: 0.3 },
        dx: -210,
        dy: 20,
      },
      {
        type: 'text',
        text: 'Val6 docks into the next tetramer',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 300,
        leader: true,
        anchor: { residue: 'H:6' },
        dx: 120,
        dy: 230,
      },
    ],
  },
  {
    // five rows, so the alignment pane stays short and the structure keeps
    // its room
    mode: 'url',
    name: 'protein/hbb_paralogs',
    url: hbbParalogSession(),
    ...READY_FIGURE,
    viewportWidth: 1600,
    viewportHeight: 640,
    actions: hoverCodonSettled(HBB_T87),
    annotations: [
      {
        type: 'text',
        text: 'Thr87, at the Val6 pocket',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 220,
        leader: true,
        anchor: { residue: 'B:87' },
        dx: -40,
        dy: 250,
      },
    ],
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
        anchor: { trackId: DOG10K, row: 'Wolf', loc: SOD1_E40K },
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
    // the tutorial's `variant` spec, unchanged
    mode: 'url',
    name: 'protein/sod1_e40k_variant',
    url: sessionSpec(CANFAM4_CONFIG, {
      views: [
        {
          type: 'ProteinView',
          gene: 'SOD1',
          pdbId: '7WX0',
          variant: 'chr31:27123057 G>A',
          sideBySide: false,
          connectedView: { loc: SOD1_CODON },
        },
      ],
    }),
    ...READY,
    readySelector: '[data-testid="protein-view-ready"]',
    viewportWidth: 1500,
    viewportHeight: 1100,
    actions: [PARK_CURSOR],
    annotations: [
      {
        type: 'text',
        text: 'E40K, labeled on codon 40',
        fontSize: 20,
        leader: true,
        anchor: { text: 'E40K' },
        dx: 220,
        dy: 30,
      },
      {
        type: 'text',
        text: 'Lys40, chain A',
        fontSize: 20,
        leader: true,
        anchor: { residue: 'A:40' },
        dx: -220,
        dy: -80,
      },
      {
        type: 'text',
        text: 'Lys40, chain B',
        fontSize: 20,
        leader: true,
        anchor: { residue: 'B:40' },
        dx: -220,
        dy: 80,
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
    // G12 and G13 only: the page highlights Q61 a step later
    mode: 'url',
    name: 'protein/kras_codon_hover',
    url: hotspotSession(
      KRAS,
      { start: 1, end: 31 },
      {
        loc: KRAS_G12_WINDOW,
        // the claim reads no ClinVar color; the key sat on its records
        tracks: [
          HG38_GENE_TRACK,
          { ...CLINVAR_TRACK, height: 170, legend: { show: false } },
        ],
        msaHeight: 420,
      },
      ['G12', 'G13'],
    ),
    ...READY,
    // narrower than the 1900 it was, so the gene and alignment panes read at
    // page width
    viewportWidth: 1600,
    viewportHeight: 1040,
    actions: hoverCodon(KRAS_G12),
    // The codon on the gene and the residue on 6OIM; the alignment's column
    // is the orange band its own G12 chip names, which the msaview canvas
    // draws, so no anchor finds it.
    annotations: [
      codonCallout(
        'Codon 12 on the gene',
        HG38_GENES,
        'KRAS',
        KRAS_G12,
        HOTSPOT_FONT_SIZE,
      ),
      // wrapped: on the narrower frame one line ran past its right edge
      {
        ...residueCallout('Cys12', 'A:12', 100, 230),
        maxWidth: 220,
      },
      // MOV, the drug's component in 6OIM
      residueCallout('sotorasib', 'A:303', -90, 190),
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
  {
    // One figure, kept to the gene, ClinVar, the alignment and the model:
    // the reference row turns every residue matching human into a dot, so
    // the primate rows read as dots at both columns and the rest as K and M.
    mode: 'url',
    name: 'protein/btg2_v141m',
    url: hotspotSession(
      BTG2,
      { start: 76, end: 145 },
      {
        loc: BTG2_WINDOW,
        tracks: [
          HG38_GENE_TRACK,
          { ...CLINVAR_TRACK, height: 60, legend: { show: false } },
        ],
        msaHeight: 700,
        proteinColor: { field: 'plddt' },
        compact: true,
      },
    ),
    ...READY_FIGURE,
    viewportWidth: 1600,
    viewportHeight: 1080,
    actions: hoverCodonSettled(BTG2_V141),
    annotations: [
      {
        ...residueCallout('Val141: low confidence', 'A:141', -60, 200),
        maxWidth: 220,
      },
    ],
  },
]
