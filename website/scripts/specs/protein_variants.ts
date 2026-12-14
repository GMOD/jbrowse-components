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
//   SOD1 E40K (canFam4): no wolf or coyote carries it; 198 of 1,987 dogs do.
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
    msa.turnedOffTracks = Object.fromEntries(hideTracks.map(t => [t, true]))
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

function structureCallout(text: string, fontSize = 18): Annotation {
  return {
    type: 'text',
    text,
    maxWidth: 420,
    fontSize,
    anchor: {
      selector: '[data-testid="protein-view-molstar"]',
      alignX: 'left',
      alignY: 'top',
    },
    dx: 90,
    dy: 30,
  }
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
// Inside the run of rs334 heterozygotes the sort puts under the four
// homozygotes.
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
  ...options
}: Partial<SessionOptions> &
  Pick<SessionOptions, 'tracks'> & {
    msaEnd?: number
    assembly?: string
    pdbId?: string
  }) {
  const session = structuredClone(HBB_SESSION)
  session.highlights = [E6V]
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
const SOD1_E40K = 'chr31:27,123,058'
const SOD1_CONTROL = 'chr31:27,122,819'
// A gray wolf amid the wolves and coyotes at the top of the rows
const SOD1_WILD_CANID = 'CLUPPT000002'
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

// A hotspot with a second structure beside the first: both are gated, since a
// Reset Zoom on a structure still loading leaves its camera unfitted.
const pairedStructures = (viewId: string, extraReady = '') => {
  const container = (id: string) => `[data-testid="view-container-${id}"]`
  const resetZoom = (id: string) => ({
    type: 'click' as const,
    selector: `${container(id)} button[title="Reset Zoom"]`,
  })
  const ready = (id: string) =>
    `:has(${container(id)} [data-testid="protein-view-ready"])`
  const pairId = `${viewId}-pair`
  return {
    ...READY,
    readySelector: `${READY.readySelector}${ready(viewId)}${ready(pairId)}${extraReady}`,
    viewportWidth: 2600,
    viewportHeight: 1150,
    actions: [
      { type: 'waitForAppSettled' as const },
      resetZoom(viewId),
      resetZoom(pairId),
      PARK_CURSOR,
      { type: 'delay' as const, ms: 1500 },
    ],
  }
}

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

const BRAF: HotspotGene = {
  session: readSession('protein_browser_braf.session.json'),
  gene: 'BRAF',
  hotspots: [
    { label: 'V600', refName: 'chr7', start: 140753334, end: 140753337 },
  ],
}
const BRAF_V600E: HotspotGene = {
  ...BRAF,
  hotspots: [{ ...BRAF.hotspots[0]!, label: 'V600E' }],
}
const BRAF_V600_WINDOW = 'chr7:140753306-140753366[rev]'
const BRAF_V600 = 'chr7:140,753,336'
const BRAF_UNSHOWN = [
  '340654',
  '410421',
  '340654:putative RBD_Raf-Ras interaction site',
  '340654:putative RBD_Raf-KRas interaction site',
  '340654:homodimer interface',
  '340654:putative Ca binding site',
  '270964:active',
  '270964:polypeptide substrate binding site',
  '270964:dimer interface',
]

const CFTR: HotspotGene = {
  session: readSession('protein_browser_cftr.session.json'),
  gene: 'CFTR',
  hotspots: [
    { label: 'F508del', refName: 'chr7', start: 117559592, end: 117559595 },
  ],
}
const CFTR_F508_WINDOW = 'chr7:117559577-117559607'
const CFTR_F508 = 'chr7:117,559,593'

const APOE: HotspotGene = {
  session: readSession('protein_browser_apoe.session.json'),
  gene: 'APOE',
  hotspots: [
    { label: 'C112R', refName: 'chr19', start: 44908683, end: 44908686 },
    { label: 'R158C', refName: 'chr19', start: 44908821, end: 44908824 },
  ],
}
const APOE_WIDE = 'chr19:44400000-45400000'
const FINNGEN_AD = 'finngen_r12_ad_apoe'
const FINNGEN_AD_TRACK = {
  type: 'GWASTrack',
  trackId: FINNGEN_AD,
  name: "FinnGen R12 Alzheimer's disease",
  assemblyNames: ['hg38'],
  adapter: {
    type: 'GWASAdapter',
    uri: 'https://jbrowse.org/demos/apoe/finngen_r12_ad_apoe.bed.gz',
  },
  displayDefaults: { height: 200 },
}

const F5: HotspotGene = {
  session: readSession('protein_browser_f5.session.json'),
  gene: 'F5',
  hotspots: [
    { label: 'R506Q', refName: 'chr1', start: 169549809, end: 169549812 },
  ],
}
function withPdb(base: SessionJson, pdbId: string): SessionJson {
  const session = structuredClone(base)
  const protein = session.views[2]!
  protein.structures = (protein.structures as object[]).map(st => ({
    ...st,
    pdbId,
  }))
  return session
}

const F5_WIDE = 'chr1:169049811-170049811'
const FINNGEN_VTE = 'finngen_r12_vte_f5'
const FINNGEN_VTE_TRACK = {
  type: 'GWASTrack',
  trackId: FINNGEN_VTE,
  name: 'FinnGen R12 venous thromboembolism',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'GWASAdapter',
    uri: 'https://jbrowse.org/demos/factor_v/finngen_r12_vte_f5.bed.gz',
  },
  displayDefaults: { height: 200 },
}

// 5MG7 (wild type) and 7B49 (R273H) share a crystal form, both DNA-bound. The
// SGE track is Funk 2025 (MaveDB urn:mavedb:00001277-a-1), where a HIGHER
// score means loss of function.
const TP53_R273H: HotspotGene = {
  session: readSession('protein_browser_tp53_r273h.session.json'),
  gene: 'TP53',
  hotspots: [
    { label: 'R273H', refName: 'chr17', start: 7673800, end: 7673803 },
  ],
}
const TP53_EXONS_5_8 = 'chr17:7673400-7676400[rev]'
const TP53_SGE = 'tp53_sge_position_mean'
const TP53_SGE_TRACK = {
  type: 'QuantitativeTrack',
  trackId: TP53_SGE,
  name: 'TP53 saturation genome editing, mean score per base',
  assemblyNames: ['hg38'],
  adapter: {
    type: 'BigWigAdapter',
    uri: 'https://jbrowse.org/demos/tp53_sge/TP53.sge.position_mean.bw',
  },
  displayDefaults: { height: 170 },
}
const TP53_CDD_UNSHOWN = [
  '462520',
  '375947',
  '462238',
  '176262:zinc binding site',
  '176262:dimerization site',
]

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
    mode: 'url',
    name: 'protein/hbb_gwas_catalog',
    url: hbbSession({
      tracks: [
        HBB_GENE_TRACK,
        { trackId: GWAS, height: 160 },
        { trackId: GWAS_SUBSET, height: 170 },
      ],
      sessionTracks: [GWAS_SUBSET_TRACK],
    }),
    ...READY,
    viewportHeight: 1300,
    actions: hoverAlignment({ dx: 193, dy: 8 }),
    annotations: [
      {
        type: 'text',
        text: 'Every GWAS hit at this codon',
        fontSize: HBB_FONT_SIZE,
        leader: true,
        anchor: { trackId: GWAS, loc: RS334, fracY: 0.5 },
        dx: -60,
        dy: 0,
      },
    ],
  },
  {
    mode: 'url',
    name: 'protein/hbb_1000_genomes',
    url: hbbSession({
      tracks: [
        HBB_GENE_TRACK,
        { trackId: GWAS_SUBSET, height: 170 },
        KG_SORTED,
      ],
      sessionTracks: [GWAS_SUBSET_TRACK, KG_TRACK],
      msaHeight: 300,
    }),
    ...READY,
    viewportHeight: 1210,
    actions: hoverAlignment({ dx: 193, dy: 8 }),
    annotations: kgCallouts(190),
  },
  {
    mode: 'url',
    name: 'protein/hbb_domains_three_views',
    url: hbbSession({
      tracks: [
        HBB_GENE_TRACK,
        { trackId: GWAS_SUBSET, height: 170 },
        KG_SORTED,
      ],
      sessionTracks: [GWAS_SUBSET_TRACK, KG_TRACK],
      loc: `${HBB_CODON_7} ${HBB_EXON_2_START}`,
      msaHeight: 490,
      domains: true,
      msaEnd: 75,
      assembly: 'deposited',
    }),
    ...READY,
    readySelector: `${READY.readySelector}:has([data-testid="trackRenderingContainer-lgv-HBB-${HBB_DOMAINS}"])`,
    // The alignment's columns widen with the viewport, so the hover's dx
    // follows it to column 7.
    viewportWidth: 2300,
    viewportHeight: 1550,
    clicksChange: "close the domain track's legend",
    actions: [
      {
        type: 'click',
        selector: `[data-track-overlay-slot]:has([data-testid="trackRenderingContainer-lgv-HBB-${HBB_DOMAINS}"]) [aria-label="Hide legend"]`,
      },
      { type: 'waitForAppSettled' },
      ...RESET_ZOOM,
    ],
    annotations: [
      {
        type: 'text',
        text: 'One copy protects against malaria; two cause sickle cell disease',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 300,
        leader: true,
        anchor: MALARIA_GWAS_HIT,
        dx: 400,
        dy: -30,
      },
      {
        type: 'text',
        text: 'Sickle allele carriers, nearly all with one copy',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 300,
        leader: true,
        anchor: SICKLE_CARRIER,
        dx: 200,
        dy: 40,
      },
      {
        type: 'text',
        text: 'No heme or interface site at glutamate 6',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 340,
        leader: true,
        anchor: {
          selector: '[data-testid="msa_canvas"]',
          alignX: 'left',
          dx: 92,
          alignY: 'top',
          dy: 152,
        },
        dx: 25,
        dy: -250,
      },
      {
        type: 'text',
        text: 'Valine 6 docks into a pocket on the next tetramer, stringing haemoglobin S into fibres',
        fontSize: HBB_FONT_SIZE,
        maxWidth: 420,
        leader: true,
        anchor: { residue: 'H:6' },
        dx: 20,
        dy: 470,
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
      structureCallout(
        'Lys40 outlined in pink: 7WX0 is the E40K protein itself',
      ),
    ],
  },
  {
    mode: 'url',
    name: 'protein/sod1_dog10k',
    url: sod1Session({
      loc: `chr31:27122805-27122834 ${SOD1_CODON}`,
      tracks: [
        SOD1_GENE_TRACK,
        {
          trackId: DOG10K,
          type: 'LinearVariantDisplay',
          height: 640,
        },
      ],
      sessionTracks: [DOG10K_TRACK],
      msaHeight: 300,
      msaReference: 'dog_query',
    }),
    ...READY,
    viewportHeight: 1300,
    actions: RESET_ZOOM,
    annotations: [
      {
        type: 'text',
        text: 'E40K: no wolf or coyote carries it',
        fontSize: 18,
        leader: true,
        anchor: { trackId: DOG10K, row: SOD1_WILD_CANID, loc: SOD1_E40K },
        dx: -80,
        dy: 120,
      },
      {
        type: 'text',
        text: 'Intronic SNV, in every category',
        fontSize: 18,
        leader: true,
        anchor: { trackId: DOG10K, loc: SOD1_CONTROL, fracY: 0.5 },
        dx: 120,
        dy: 0,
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
          sideBySide: true,
          connectedView: { loc: SOD1_CODON },
        },
      ],
    }),
    ...READY,
    readySelector: '[data-testid="protein-view-ready"]',
    viewportWidth: 1600,
    viewportHeight: 870,
    actions: [PARK_CURSOR],
  },
  {
    mode: 'url',
    name: 'protein/agl11_codon_hover',
    url: linkedSession(
      AGL11_SESSION,
      'https://jbrowse.org/hubs/genark/GCF/030/704/535/GCF_030704535.1/config.json',
      'AGL11 orthologs',
      { row: 'wine_grape_query', start: 182, end: 212 },
      {
        loc: 'chr18:32255673-32255763[rev]',
        tracks: [{ trackId: GRAPE_GENES, height: 60 }],
      },
    ),
    ...READY,
    actions: hoverAlignment({ dy: 24 }),
    annotations: [
      codonCallout(
        'Codon 197, CGC in Pinot Noir',
        GRAPE_GENES,
        'MADS5',
        AGL11_R197,
      ),
      structureCallout(
        'Leu197 outlined in pink, where the model turns from blue to yellow and orange',
      ),
    ],
  },
  {
    mode: 'url',
    name: 'protein/kras_codon_hover',
    url: hotspotSession(
      KRAS,
      { start: 1, end: 31 },
      {
        loc: KRAS_G12_WINDOW,
        tracks: [HG38_GENE_TRACK, CLINVAR_TRACK],
        msaHeight: 420,
      },
    ),
    ...READY,
    viewportWidth: 2300,
    viewportHeight: 1150,
    actions: hoverCodon(KRAS_G12),
    annotations: [residueCallout('Cys12 beside sotorasib', 'A:12', 160, 260)],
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
  },
  {
    mode: 'url',
    name: 'protein/braf_v600e',
    url: hotspotSession(
      BRAF_V600E,
      { start: 570, end: 630 },
      {
        loc: BRAF_V600_WINDOW,
        tracks: [HG38_GENE_TRACK],
        msaHeight: 490,
        domains: true,
        turnedOff: BRAF_UNSHOWN,
      },
    ),
    ...domainFigure('BRAF', BRAF_V600, 0, true),
    viewportHeight: 1100,
  },
  {
    mode: 'url',
    name: 'protein/cftr_f508',
    url: hotspotSession(
      CFTR,
      { start: 488, end: 528 },
      {
        loc: CFTR_F508_WINDOW,
        tracks: [HG38_GENE_TRACK],
        msaHeight: 420,
        proteinColor: { field: 'clinvarPathogenicCount' },
      },
    ),
    ...READY,
    viewportWidth: 2300,
    viewportHeight: 1150,
    actions: hoverCodon(CFTR_F508),
  },
  {
    mode: 'url',
    name: 'protein/apoe_e4',
    url: hotspotSession(
      APOE,
      { start: 120, end: 185 },
      {
        loc: APOE_WIDE,
        tracks: [{ trackId: FINNGEN_AD, height: 220 }, HG38_GENE_TRACK],
        sessionTracks: [FINNGEN_AD_TRACK],
        msaHeight: 420,
        hideTracks: ['property-conservation'],
        pairStructure: { pdbId: undefined, uniprotId: 'P02649' },
        pairColor: { field: 'plddt' },
      },
    ),
    ...pairedStructures('protein-APOE-1b68'),
  },
  {
    mode: 'url',
    name: 'protein/f5_leiden',
    url: hotspotSession(
      { ...F5, session: withPdb(F5.session, '7kxy') },
      { start: 515, end: 555 },
      {
        loc: F5_WIDE,
        tracks: [{ trackId: FINNGEN_VTE, height: 220 }, HG38_GENE_TRACK],
        sessionTracks: [FINNGEN_VTE_TRACK],
        msaHeight: 420,
        hideTracks: ['property-conservation'],
        pairStructure: { pdbId: '9mov' },
      },
    ),
    ...pairedStructures('protein-F5-9mot'),
    annotations: [
      {
        ...residueCallout('APC cuts here', 'A:506', 120, 200),
        anchor: { residue: 'A:506', view: 3 },
      },
    ],
  },
  {
    mode: 'url',
    name: 'protein/tp53_r273h',
    url: hotspotSession(
      TP53_R273H,
      { start: 240, end: 300 },
      {
        loc: TP53_EXONS_5_8,
        tracks: [{ trackId: TP53_SGE, height: 170 }, HG38_GENE_TRACK],
        sessionTracks: [TP53_SGE_TRACK],
        msaHeight: 420,
        domains: true,
        turnedOff: TP53_CDD_UNSHOWN,
        hideTracks: ['property-conservation'],
        pairStructure: { pdbId: '7b49' },
      },
    ),
    ...pairedStructures('protein-TP53-5mg7', domainTrackReady('TP53')),
  },
]
