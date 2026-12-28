/**
 * JBrowse's colors, as plain data.
 *
 * This module is the single place a color is decided. It imports no UI toolkit,
 * so it loads in an RPC worker, in a GPU renderer, and in an embedding app that
 * has never heard of Material UI. `theme.ts` is a *consumer*: it takes what
 * `resolvePalette` produces and splices it into an MUI theme, so JBrowse's own
 * Material UI chrome and JBrowse's renderers cannot disagree about what
 * `highlight` means.
 *
 * The color math below reproduces MUI's `augmentColor` exactly, because the
 * config `theme` slot is public API shaped as MUI `ThemeOptions` and a user who
 * writes `primary: { main: '#0D233F' }` has to keep getting the same light,
 * dark and contrastText shades they got before. `palette.test.ts` asserts that
 * value by value against a real MUI theme, so a drift shows up as a test
 * failure rather than as a slightly different browser.
 *
 * The neutral tokens (text, background, divider, action) are JBrowse's own,
 * declared here rather than read off MUI. They start at the values MUI happens
 * to use, which is why the parity test passes, but they are ours: a renderer
 * asking for "the color text is drawn in" should not have to reach into a
 * component library to find out.
 */
import {
  getAlpha,
  getBlue,
  getGreen,
  getRed,
  newColor,
} from '../util/color-bits/core.ts'
import { isCssColor, parseCssColorOr } from '../util/cssColorParse.ts'

/** A resolved color and the three shades MUI-shaped consumers expect. */
export interface ColorQuad {
  main: string
  light: string
  dark: string
  contrastText: string
}

/**
 * What a theme may supply for an augmentable color: a bare CSS string, a
 * `{ main }` object, or a full MUI-style shade map (`{ 300, 500, 700 }`).
 */
export type ColorInput = string | ShadeInput

export interface ShadeInput {
  main?: string
  light?: string
  dark?: string
  contrastText?: string
  300?: string
  500?: string
  700?: string
}

/**
 * `[null, f1, f2, f3, f-3, f-2, f-1]`. Slot 0 is unused so positive frames read
 * as `.at(1/2/3)` and negative frames fall out of JS negative-index semantics.
 */
export type FrameTuple<T> = [
  null,
  T | undefined,
  T | undefined,
  T | undefined,
  T | undefined,
  T | undefined,
  T | undefined,
]

export type BaseKey = 'A' | 'C' | 'G' | 'T' | 'N'

/**
 * The read fills a theme sets, keyed as `insertSizeAndOrientation`'s
 * `scale.domain` names the levels they paint.
 */
export interface AlignmentFill {
  /** The plain read, and an LR (→ ←) pair of normal insert size */
  read: string
  /** RL (← →): mates point away from each other */
  RL: string
  /** LL (→ →): both mates on the forward strand */
  LL: string
  /** RR (← ←): both mates on the reverse strand */
  RR: string
  /** The other end of the pair aligned nowhere, so no orientation is honest */
  mateUnmapped: string
  /** A secondary alignment (SAM flag 0x100) that would take the plain read fill */
  secondary: string
}

// ---------------------------------------------------------------------------
// MUI-compatible color math
//
// Reimplemented rather than imported so this module stays toolkit-free. The
// constants and the truncation behavior are MUI's, deliberately: see the module
// comment and the parity test.
// ---------------------------------------------------------------------------

const TONAL_OFFSET = 0.2
const CONTRAST_THRESHOLD = 3
// MUI picks contrast text between the two defaults below, not between the
// active mode's text colors, so this stays mode-independent
const CONTRAST_DARK_TEXT = '#fff'
const CONTRAST_LIGHT_TEXT = 'rgba(0, 0, 0, 0.87)'

/**
 * MUI recomposes a channel with `parseInt`, which truncates toward zero rather
 * than rounding. Matching that is the difference between `rgb(61, 79, 101)` and
 * `rgb(61, 79, 102)` for the default primary, so it is not a detail.
 */
function recompose(r: number, g: number, b: number, a: number) {
  const [rr, gg, bb] = [r, g, b].map(Math.trunc)
  return a < 1 ? `rgba(${rr}, ${gg}, ${bb}, ${a})` : `rgb(${rr}, ${gg}, ${bb})`
}

const BLACK = newColor(0, 0, 0, 255)

function channels(color: string) {
  const c = parseCssColorOr(color, BLACK)
  return { r: getRed(c), g: getGreen(c), b: getBlue(c), a: getAlpha(c) / 255 }
}

function shiftChannels(color: string, fn: (channel: number) => number) {
  const { r, g, b, a } = channels(color)
  return recompose(fn(r), fn(g), fn(b), a)
}

export function lighten(color: string, coefficient: number) {
  return shiftChannels(color, v => v + (255 - v) * coefficient)
}

export function darken(color: string, coefficient: number) {
  return shiftChannels(color, v => v * (1 - coefficient))
}

/**
 * The fill shared by a close-up's marker band in its source view and the
 * connector joining the two
 */
export function zoomLinkColor(tertiaryLight: string) {
  return alpha(tertiaryLight, 0.2)
}

/** Restate a color at a given opacity, as `rgba(r, g, b, a)`. */
export function alpha(color: string, value: number) {
  const { r, g, b } = channels(color)
  const a = Math.min(Math.max(value, 0), 1)
  return `rgba(${r}, ${g}, ${b}, ${a})`
}

/** WCAG relative luminance, truncated to three digits the way MUI does. */
export function getLuminance(color: string) {
  const { r, g, b } = channels(color)
  const [rr, gg, bb] = [r, g, b].map(channel => {
    const v = channel / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return Number((0.2126 * rr! + 0.7152 * gg! + 0.0722 * bb!).toFixed(3))
}

export function getContrastRatio(foreground: string, background: string) {
  const a = getLuminance(foreground)
  const b = getLuminance(background)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

export function getContrastText(background: string) {
  return getContrastRatio(background, CONTRAST_DARK_TEXT) >= CONTRAST_THRESHOLD
    ? CONTRAST_DARK_TEXT
    : CONTRAST_LIGHT_TEXT
}

const mainShade = (entry: ShadeInput) => entry.main ?? entry[500]

/**
 * Expand a color into its four shades. A shade map supplies `light`/`dark`
 * directly from its 300/700 entries, anything else derives them by tonal
 * offset, and `contrastText` is chosen by contrast ratio against `main`.
 */
export function augmentColor(input: ColorInput): ColorQuad {
  const entry: ShadeInput = typeof input === 'string' ? { main: input } : input
  const main = mainShade(entry)
  if (!main) {
    throw new Error(
      `palette color needs a \`main\` or a \`500\` shade, got ${JSON.stringify(
        input,
      )}`,
    )
  }
  return {
    main,
    light: entry.light ?? entry[300] ?? lighten(main, TONAL_OFFSET),
    dark: entry.dark ?? entry[700] ?? darken(main, TONAL_OFFSET * 1.5),
    contrastText: entry.contrastText ?? getContrastText(main),
  }
}

// ---------------------------------------------------------------------------
// Palette shade maps
//
// The handful of MUI shade values JBrowse's defaults are built from, inlined so
// this module owns them. They are the standard Material palette stops.
// ---------------------------------------------------------------------------

const green = {
  300: '#81c784',
  400: '#66bb6a',
  500: '#4caf50',
  700: '#388e3c',
  800: '#2e7d32',
  900: '#1b5e20',
}
const blue = { 300: '#64b5f6', 500: '#2196f3', 700: '#1976d2' }
const orange = {
  300: '#ffb74d',
  400: '#ffa726',
  500: '#ff9800',
  700: '#f57c00',
  900: '#e65100',
}
const red = {
  300: '#e57373',
  400: '#ef5350',
  500: '#f44336',
  700: '#d32f2f',
  800: '#c62828',
}
const lightBlue = {
  300: '#4fc3f7',
  400: '#29b6f6',
  500: '#03a9f4',
  700: '#0288d1',
  900: '#01579b',
}
const brown = { 300: '#a1887f', 500: '#795548', 700: '#5d4037' }
export const grey = {
  50: '#fafafa',
  100: '#f5f5f5',
  200: '#eeeeee',
  300: '#e0e0e0',
  400: '#bdbdbd',
  500: '#9e9e9e',
  600: '#757575',
  700: '#616161',
  800: '#424242',
  900: '#212121',
}

// ---------------------------------------------------------------------------
// Neutral tokens
//
// The subset of the standard neutral palette JBrowse's renderers actually read.
// A config theme overrides these the same way it overrides anything else.
// ---------------------------------------------------------------------------

export interface NeutralTokens {
  text: { primary: string; secondary: string; disabled: string }
  background: { paper: string; default: string }
  divider: string
  common: { black: string; white: string }
  grey: typeof grey
  action: {
    active: string
    hover: string
    hoverOpacity: number
    selected: string
    selectedOpacity: number
    disabled: string
    disabledBackground: string
    disabledOpacity: number
    focus: string
    focusOpacity: number
    activatedOpacity: number
  }
}

/**
 * The four states a UI conveys with color rather than with words. Not domain
 * colors — nothing renders a feature in `warning.main` — but the styling
 * layer's, and JBrowse's own rather than borrowed from Material UI at read
 * time, for the same reason every other color here is.
 */
export interface SemanticColors {
  error: ColorQuad
  warning: ColorQuad
  info: ColorQuad
  success: ColorQuad
}

// Material's own semantic stops, one set per mode. Stated with explicit
// light/dark shades because MUI states them that way: `warning.main` in light
// mode is not orange[800] but the nearest value that passes 3:1 against white.
const lightSemantics = {
  error: { main: red[700], light: red[400], dark: red[800] },
  warning: { main: '#ed6c02', light: orange[500], dark: orange[900] },
  info: { main: lightBlue[700], light: lightBlue[500], dark: lightBlue[900] },
  success: { main: green[800], light: green[500], dark: green[900] },
} satisfies Record<keyof SemanticColors, ShadeInput>

const darkSemantics = {
  error: { main: red[500], light: red[300], dark: red[700] },
  warning: { main: orange[400], light: orange[300], dark: orange[700] },
  info: { main: lightBlue[400], light: lightBlue[300], dark: lightBlue[700] },
  success: { main: green[400], light: green[300], dark: green[700] },
} satisfies Record<keyof SemanticColors, ShadeInput>

// A theme that declares no primary/secondary at all (a config `extraThemes`
// entry, in practice) falls back to the stock Material defaults rather than to
// JBrowse's brand colors, which is what it did when MUI owned this resolution.
const lightBrandFallback = {
  primary: { main: '#1976d2', light: '#42a5f5', dark: '#1565c0' },
  secondary: { main: '#9c27b0', light: '#ba68c8', dark: '#7b1fa2' },
}
const darkBrandFallback = {
  primary: { main: '#90caf9', light: '#e3f2fd', dark: '#42a5f5' },
  secondary: { main: '#ce93d8', light: '#f3e5f5', dark: '#ab47bc' },
}

const lightNeutrals: NeutralTokens = {
  text: {
    primary: 'rgba(0, 0, 0, 0.87)',
    secondary: 'rgba(0, 0, 0, 0.6)',
    disabled: 'rgba(0, 0, 0, 0.38)',
  },
  background: { paper: '#fff', default: '#fff' },
  divider: 'rgba(0, 0, 0, 0.12)',
  common: { black: '#000', white: '#fff' },
  grey,
  action: {
    active: 'rgba(0, 0, 0, 0.54)',
    hover: 'rgba(0, 0, 0, 0.04)',
    hoverOpacity: 0.04,
    selected: 'rgba(0, 0, 0, 0.08)',
    selectedOpacity: 0.08,
    disabled: 'rgba(0, 0, 0, 0.26)',
    disabledBackground: 'rgba(0, 0, 0, 0.12)',
    disabledOpacity: 0.38,
    focus: 'rgba(0, 0, 0, 0.12)',
    focusOpacity: 0.12,
    activatedOpacity: 0.12,
  },
}

const darkNeutrals: NeutralTokens = {
  text: {
    primary: '#fff',
    secondary: 'rgba(255, 255, 255, 0.7)',
    disabled: 'rgba(255, 255, 255, 0.5)',
  },
  background: { paper: '#121212', default: '#121212' },
  divider: 'rgba(255, 255, 255, 0.12)',
  common: { black: '#000', white: '#fff' },
  grey,
  action: {
    active: '#fff',
    hover: 'rgba(255, 255, 255, 0.08)',
    hoverOpacity: 0.08,
    selected: 'rgba(255, 255, 255, 0.16)',
    selectedOpacity: 0.16,
    disabled: 'rgba(255, 255, 255, 0.3)',
    disabledBackground: 'rgba(255, 255, 255, 0.12)',
    disabledOpacity: 0.38,
    focus: 'rgba(255, 255, 255, 0.12)',
    focusOpacity: 0.12,
    activatedOpacity: 0.24,
  },
}

// ---------------------------------------------------------------------------
// Static domain colors
//
// Colors that do not vary with the theme. Already plain strings, already
// imported directly by worker code, kept here so every color in the system has
// one home. `theme.ts` re-exports them, so existing imports are unaffected.
// ---------------------------------------------------------------------------

/** #color alignments-strand | Forward strand | Read maps to the forward strand */
export const colorFwdStrand = '#EC8B8B'
/** #color alignments-strand | Reverse strand | Read maps to the reverse strand */
export const colorRevStrand = '#8F8FD8'
/** #color alignments-pair-orientation | LR (→ ←) | Normal proper pair */
export const colorPairLR = '#d3d3d3'
// Below #d3d3d3, which glares on a dark track, and light enough that
// insertions, soft clips and deletions stay darker than the read, the order the
// light theme draws them in.
export const colorPairLRDark = '#b0b0b0'
/** #color alignments-pair-orientation | RL (← →) | Mates point away from each other */
export const colorPairRL = '#0099bb'
/** #color alignments-pair-orientation | LL (→ →) | Both mates on the forward strand */
export const colorPairLL = '#4d9a4d'
/** #color alignments-pair-orientation | RR (← ←) | Both mates on the reverse strand */
export const colorPairRR = '#5555bb'
/**
 * #color alignments-pair-orientation | Inter-chromosomal | Mate on another chromosome
 * #color alignments-insert-size | Inter-chromosomal | Mate on another chromosome
 */
// Clear of colorLongInsert's red and colorSupplementary's tan
export const colorInterchrom = '#8f3a0e'
// the light value is 2.5:1 on #121212
export const colorInterchromDark = '#af4d19'
/** #color alignments-insert-size | Insert larger than expected | Deletion between the mates */
export const colorLongInsert = '#ff0000'
/** #color alignments-insert-size | Insert smaller than expected | Insertion between the mates */
// Between colorLongInsert's red and colorPairLR's grey
export const colorShortInsert = '#f582c0'
/**
 * #color alignments-pair-orientation | Mate unmapped | Mate aligned nowhere
 * #color alignments-insert-size | Mate unmapped | Mate aligned nowhere
 */
// A neutral past the read greys: darkest on white, clear of the ground on dark
export const colorUnmappedMate = '#000000'
export const colorUnmappedMateDark = '#4a4a4a'
export const colorLongreadInv = '#7755bb'
/** #color alignments-pair-orientation | Split read (inverted) | Supplementary segment on the opposite strand to its primary */
export const colorSplitReadInversion = '#9b30b0'
// The pair or mate color of a split's junction class, 40% of the way to white
// (inter-chromosomal from its dark theme's, the light one's going muddy):
// the class its connector paints, told apart from an unsplit pair's own color
export const colorSplitReadInversionLL = '#94c294'
export const colorSplitReadInversionRR = '#9999d6'
export const colorSplitReadDuplication = '#66c2d6'
export const colorSplitReadInterchrom = '#cf9475'
export const colorSupplementary = '#f0b878'
// Past the read grey on white, between it and the deletion box on #121212
const colorSecondary = '#e1e6ef'
const colorSecondaryDark = '#7c89a3'

// Qualitative palette for coloring reads by an arbitrary tag value (e.g. the HP
// haplotype tag). Pale "tol_light" scheme:
// https://cran.r-project.org/web/packages/khroma/vignettes/tol.html
export const tagColorPalette = [
  '#BBCCEE',
  'pink',
  '#CCDDAA',
  '#EEEEBB',
  '#FFCCCC',
  'lightblue',
  'lightgreen',
  'tan',
  '#CCEEFF',
  'lightsalmon',
]

/**
 * #color theme-colors | Feature (default) | A feature with no `color` slot and no BED itemRgb
 *
 * What an uncolored feature is painted. Lives here rather than in the display
 * that draws most of them because it is not one display's default: the feature
 * display resolves it through `plugins/features`, and the variant display's
 * worker bakes it into the color array it ships. Two copies of a color two displays are supposed to agree on is exactly
 * the "never a fallback copy" this module exists to prevent.
 */
export const featureDefaultColor = 'goldenrod'

/**
 * #color theme-colors | UTR (default) | The untranslated ends of a gene glyph when no `utrColor` slot is set
 *
 * Same reasoning as featureDefaultColor: the canvas gene track and the
 * multi-way synteny lanes both draw UTRs, and the two must be the same blue or
 * a lane's gene models read as a different annotation from the gene track
 * above them.
 */
export const utrDefaultColor = '#357089'

/** #color theme-methylation | methylated5mC | 5-methylcytosine, methylated */
export const methylated5mC = '#ff0000'
/** #color theme-methylation | unmethylated5mC | 5-methylcytosine, unmethylated */
export const unmethylated5mC = '#0000ff'
/** #color theme-methylation | methylated5hmC | 5-hydroxymethylcytosine */
export const methylated5hmC = '#ff00ff'

// ---------------------------------------------------------------------------
// Theme-varying colors
// ---------------------------------------------------------------------------

/** Plain string colors that a theme may override wholesale. */
export interface StringColors {
  /** Stop codon in gene/CDS tracks */
  stopCodon: string
  /** Start codon in gene/CDS tracks */
  startCodon: string
  /** MAF codon view: the species' amino acid differs from the reference */
  codonNonsynonymous: string
  /** MAF codon view: the codon differs but the amino acid does not */
  codonSynonymous: string
  /** MAF codon view: a stop the reference codon is not */
  codonStop: string
  /** Coverage histogram fill */
  coverage: string
  /** Insertion markers in alignments */
  insertion: string
  /** Soft-clipped bases (clipped bases retained in the read) */
  softclip: string
  /** Skipped regions, such as introns in RNA-seq reads */
  skip: string
  /** Hard-clipped bases (clipped bases removed from the read) */
  hardclip: string
  /** Deletion markers in alignments */
  deletion: string
  /** MAF alignment-gap cells, where a species has no base */
  mafGap: string
  /** Span where two segments of one molecule both align (view-as-pairs / chains), at least one of them a split or supplementary segment */
  readOverlap: string
  /** Span where the two mates of a pair both align (view-as-pairs / chains): the fragment is shorter than two reads */
  readMateOverlap: string
  /** A split-read connector joining two segments across a segment of the read the view never fetched */
  readThroughHidden: string
  /** Base modifications on the forward strand */
  modificationFwd: string
  /** Base modifications on the reverse strand */
  modificationRev: string
  /** SNP bases muted when show-modifications coloring is on */
  mutedSnpBase: string
  /** MAF bridged-row fill where a species has no alignment */
  missingData: string
  /** Minor vertical gridlines behind the genome */
  gridlineMinor: string
  /** Major vertical gridlines behind the genome */
  gridlineMajor: string
  /**
   * Minor coordinate gridlines inside a plot area, e.g. the dotplot's. Lighter
   * than the genome gridlines above: a 2D grid crosses itself, so it lays down
   * far more ink at the same alpha than one running behind a linear genome
   */
  plotGridlineMinor: string
  /** Major coordinate gridlines inside a plot area. See plotGridlineMinor */
  plotGridlineMajor: string
  /**
   * Line marking a chromosome or region boundary, well above both plot gridline
   * weights: it is the landmark the coordinates hang off, so it has to stay
   * readable as a boundary on a plot that also draws a full grid
   */
  regionBoundary: string
  /**
   * Opaque bar between two displayed regions of a linear genome view. Opaque
   * because it paints over track data on both sides and has to mask it
   */
  regionSeparator: string
  /** Cell and header rules in JBrowse's own tables, e.g. the track table */
  tableBorder: string
  /** Hover shading over a single feature */
  featureHover: string
  /** Hover shading over a feature group, e.g. a linked-read chain */
  featureHoverStrong: string
  /** Border accent around the click-selected feature */
  featureSelected: string
  /** Feature description labels, e.g. gene descriptions */
  featureDescription: string
  /** Intron lines, strand chevrons and strand arrows in feature tracks */
  featureConnector: string
  /** A variant call's junction line in the breakpoint split view */
  variantCall: string
}

/** #color theme-colors | Stop codon | Stop codon in gene/CDS tracks */
const stopCodon = '#e22'
/** #color theme-colors | Start codon | Start codon in gene/CDS tracks */
const startCodon = '#3e3'
/** #color maf | Nonsynonymous codon | MAF codon view: the species' amino acid differs from the reference (nonsynonymous) */
const codonNonsynonymous = '#e8930c'
/** #color maf | Synonymous codon | MAF codon view: the codon differs from the reference but the amino acid is unchanged (silent) */
const codonSynonymous = '#3a7bd5'
/** #color maf | Stop gained | MAF codon view: a stop the reference codon is not */
const codonStop = '#cc2222'
/** #color alignments-indicators | Insertion | Reads with an insertion relative to the reference */
const insertion = '#800080'
/** #color theme-colors | Deletion | Deletion markers in alignments */
const deletion = '#808080'
/** #color alignments-indicators | Soft clip | Reads are soft-clipped (clipped bases retained in the read) */
const softclip = '#00f'
/** #color alignments-indicators | Hard clip | Reads are hard-clipped (clipped bases removed from the read) */
const hardclip = '#f00'
/** #color theme-colors | Skip (intron) | Skipped regions such as introns in RNA-seq reads */
const skip = '#009a8a'
/**
 * #color alignments-indicators | Split segments overlap | Two segments of one molecule, at least one of them a split or supplementary alignment, both align here — so the breakpoint between them is this span rather than a point
 *
 * A pale yellow lighter than the read, so it never reads as a grey deletion box
 */
const readOverlap = '#f2e66b'
/**
 * #color alignments-indicators | Mates overlap | The two reads of a pair both align here: the fragment is shorter than two reads, and these bases are read twice from one molecule
 *
 * One step darker than colorPairLR
 */
const readMateOverlap = '#b4b4b4'
/**
 * #color alignments-pair-orientation | Split read (skips parts out of view) | A connector joining two parts of a split read whose other parts, between them, align outside the view, so it is no junction of the read; its hover names the skipped parts and states how its two ends relate
 *
 * A neutral past the read greys: dark on white, light on dark
 */
const readThroughHidden = '#2e2e2e'
/** #color theme-colors | Base modification (fwd) | Base modifications on the forward strand */
const modificationFwd = '#c8c8c8'
/** #color theme-colors | Base modification (rev) | Base modifications on the reverse strand */
const modificationRev = '#c8dcc8'
/** #color theme-colors | Muted SNP base | SNP bases muted when show-modifications coloring is on */
const mutedSnpBase = '#888'
// MAF bridged-row fill where the species has no alignment (à la UCSC)
const missingData = '#ffffcc'
/** #color theme-colors | Variant call | A variant call's junction line in the breakpoint split view */
const variantCall = green[800]

const lightStringColors: StringColors = {
  stopCodon,
  startCodon,
  codonNonsynonymous,
  codonSynonymous,
  codonStop,
  coverage: grey[400],
  insertion,
  deletion,
  mafGap: deletion,
  readOverlap,
  readMateOverlap,
  readThroughHidden,
  softclip,
  hardclip,
  skip,
  modificationFwd,
  modificationRev,
  mutedSnpBase,
  missingData,
  // vertical gridlines behind the genome
  gridlineMinor: 'rgba(0,0,0,0.12)',
  gridlineMajor: 'rgba(0,0,0,0.26)',
  // a plot area's own coordinate grid, and the region boundary that has to read
  // as a landmark through it — three steps apart on purpose, so the boundary is
  // never mistaken for a major and the grid stays under the data
  plotGridlineMinor: 'rgba(0,0,0,0.06)',
  plotGridlineMajor: 'rgba(0,0,0,0.13)',
  regionBoundary: 'rgba(0,0,0,0.42)',
  regionSeparator: grey[600],
  tableBorder: grey[300],
  // hover shading over a feature
  featureHover: 'rgba(0,0,0,0.15)',
  // stronger shade for a hovered group (e.g. a linked-read chain), so the group
  // reads more prominently than a single-feature hover
  featureHoverStrong: 'rgba(0,0,0,0.4)',
  // border accent around the click-selected feature
  featureSelected: 'rgba(0,100,255,0.8)',
  // blue accent for feature description labels (e.g. gene descriptions)
  featureDescription: 'blue',
  featureConnector: 'rgba(0, 0, 0, 0.6)',
  variantCall,
}

// Dark overrides. White-on-dark reads far stronger than dark-on-white at the
// same alpha, so the gridlines and hover shades are gentler and inverted rather
// than reused, and the colors that would otherwise vanish are lightened.
const darkStringColors: Partial<StringColors> = {
  // above the L* 55-72 band the base colors occupy, so the SNP ticks drawn on
  // it keep a lightness step; a mid grey inside that band hides them
  coverage: '#cccccc',
  gridlineMinor: 'rgba(255,255,255,0.06)',
  gridlineMajor: 'rgba(255,255,255,0.15)',
  plotGridlineMinor: 'rgba(255,255,255,0.05)',
  plotGridlineMajor: 'rgba(255,255,255,0.1)',
  regionBoundary: 'rgba(255,255,255,0.3)',
  regionSeparator: grey[500],
  tableBorder: '#515151',
  featureHover: 'rgba(255,255,255,0.25)',
  featureHoverStrong: 'rgba(255,255,255,0.4)',
  featureSelected: 'rgba(120,180,255,0.9)',
  // plain CSS 'blue' reads as near-black against a dark track
  featureDescription: blue[300],
  // a 1px light line on a dark ground reads thinner than the same line dark on
  // white, so this runs at more ink than the light value's 0.6
  featureConnector: 'rgba(255, 255, 255, 0.9)',
  // drawn over a read, so it keeps the light theme's step below the read fill:
  // #d3d3d3 to #808080 is 31 L*, #b0b0b0 to this is 33
  deletion: '#5c5c5c',
  // MAF gap cells sit beside match cells painted `action.disabledBackground`,
  // which is dark here, so the gap is the lighter of the two
  mafGap: '#c8c8c8',
  // as far above colorPairLRDark as readMateOverlap, so it does not glare
  readOverlap: '#d6c752',
  // one step lighter than colorPairLRDark
  readMateOverlap: '#c8c8c8',
  // as far past the read greys as the scale goes
  readThroughHidden: '#ffffff',
  // the pale yellow glares across whole MAF rows; this keeps its hue and, as
  // the light value does, sits nearer the ground than the match cells
  missingData: '#221f0b',
  // the deep green sinks into the dark ground
  variantCall: green[400],
}

const lightAlignmentFill: AlignmentFill = {
  read: colorPairLR,
  RL: colorPairRL,
  LL: colorPairLL,
  RR: colorPairRR,
  mateUnmapped: colorUnmappedMate,
  secondary: colorSecondary,
}

// read because the light #d3d3d3 reads as glaring near-white blocks;
// mateUnmapped because its black is inside the #121212 ground's own noise and
// paints a hole
const darkAlignmentFill: AlignmentFill = {
  ...lightAlignmentFill,
  read: colorPairLRDark,
  mateUnmapped: colorUnmappedMateDark,
  secondary: colorSecondaryDark,
}

// ---------------------------------------------------------------------------
// Brand colors
// ---------------------------------------------------------------------------

const midnight = '#0D233F'
const grape = '#721E63'
const forest = '#135560'
const mandarin = '#FFB11D'
const textHighlightYellow = '#ffe066'
const lightgrey = '#aaa'

const defaultBases: Record<BaseKey, ShadeInput> = {
  A: green,
  C: blue,
  G: orange,
  T: red,
  // N / ambiguous bases: muted brown, a distinct hue so it never blends into
  // the grey coverage histogram the way mutedSnpBase does
  N: brown,
}

const defaultFramesCDS: FrameTuple<ShadeInput> = [
  null,
  { main: '#F46868' },
  { main: '#2EAA2E' },
  { main: '#8080FF' },
  { main: '#8080FF' },
  { main: '#2EAA2E' },
  { main: '#F46868' },
]

const defaultFrames: FrameTuple<ShadeInput> = [
  null,
  { main: '#8f8f8f' },
  { main: '#adadad' },
  { main: '#d8d8d8' },
  { main: '#d8d8d8' },
  { main: '#adadad' },
  { main: '#8f8f8f' },
]

// The same order as the light greys, with the outer frames nearest the ground
const defaultFramesDark: FrameTuple<ShadeInput> = [
  null,
  { main: '#6e6e6e' },
  { main: '#525252' },
  { main: '#303030' },
  { main: '#303030' },
  { main: '#525252' },
  { main: '#6e6e6e' },
]

// ---------------------------------------------------------------------------
// The palette itself
// ---------------------------------------------------------------------------

/**
 * Every color JBrowse renders, resolved. Plain strings throughout, so this
 * crosses the RPC worker boundary as itself rather than as arguments something
 * on the far side has to rebuild.
 */
export interface JBrowsePalette
  extends StringColors, NeutralTokens, SemanticColors {
  mode: 'light' | 'dark'
  primary: ColorQuad
  /**
   * The primary color where it marks something on the page's own ground,
   * such as a checked box or a selected row. `primary.main` in light mode. In
   * dark mode a primary as deep as midnight vanishes against the background,
   * so it is the secondary text color, which the Material controls take there
   * too.
   */
  accent: string
  secondary: ColorQuad
  tertiary: ColorQuad
  quaternary: ColorQuad
  highlight: ColorQuad
  textHighlight: ColorQuad
  bases: Record<BaseKey, ColorQuad>
  frames: FrameTuple<ColorQuad>
  framesCDS: FrameTuple<ColorQuad>
  alignmentFill: AlignmentFill
}

/**
 * The colors a palette wants when JBrowse draws it dark. Only the slots that
 * differ: the neutrals, the semantics and two dozen string colors already
 * follow the mode on their own, so a palette that states nothing here still
 * has a working dark half.
 *
 * What does not survive a mode flip is a brand color. `primary` is the case —
 * a deep navy reads at 1.2:1 against a dark background where it reads at 16:1
 * against a light one — and it is the reason this exists rather than a `mode`
 * flag being the whole story.
 */
export type DarkPaletteInput = Omit<PaletteInput, 'mode' | 'dark'>

/**
 * The palette half of what a theme may declare. Structurally compatible with
 * MUI's `PaletteOptions`, which is what the config `theme` slot carries, so a
 * config theme is assignable here without a cast.
 */
export interface PaletteInput extends Partial<StringColors> {
  mode?: 'light' | 'dark'
  /** what changes when this palette is drawn dark; see {@link DarkPaletteInput} */
  dark?: DarkPaletteInput
  primary?: ShadeInput
  accent?: string
  secondary?: ShadeInput
  tertiary?: ShadeInput
  quaternary?: ShadeInput
  highlight?: ShadeInput
  textHighlight?: ShadeInput
  error?: ShadeInput
  warning?: ShadeInput
  info?: ShadeInput
  success?: ShadeInput
  bases?: Partial<Record<BaseKey, ShadeInput>>
  frames?: FrameTuple<ShadeInput>
  framesCDS?: FrameTuple<ShadeInput>
  alignmentFill?: Partial<AlignmentFill>
  text?: Partial<NeutralTokens['text']>
  background?: Partial<NeutralTokens['background']>
  divider?: string
  common?: Partial<NeutralTokens['common']>
  grey?: Partial<NeutralTokens['grey']>
  action?: Partial<NeutralTokens['action']>
}

/** A theme, as far as the palette is concerned. */
export interface ThemeInput {
  palette?: PaletteInput
}

/**
 * The palette half of the built-in themes. `theme.ts` composes these with the
 * display names and MUI component overrides that make up `defaultThemes`, so
 * the preset colors are stated once.
 */
// The JBrowse-branded colors every built-in preset starts from. Deliberately
// does NOT carry the string colors, alignmentFill or frames: those have light and dark
// variants that `resolvePalette` picks off `mode`, and baking the light ones in
// here would shadow the dark set for any theme built on top.
const brandDefaults: PaletteInput = {
  primary: { main: midnight },
  secondary: { main: grape },
  tertiary: { main: forest },
  quaternary: { main: mandarin },
  highlight: { main: mandarin },
  textHighlight: { main: textHighlightYellow },
  bases: defaultBases,
  framesCDS: defaultFramesCDS,
}

// Each palette states its colors once and, where a brand cannot survive the
// flip, the `dark` delta. Stock needs none: measured, its dark half is the
// light one with `mode: 'dark'` and nothing else, because the neutrals,
// semantics and string colors already follow the mode. Minimal needs one
// shade, grey[900] being too near the dark background to read as chrome.
export const palettePresets = {
  default: { ...brandDefaults },
  stock: { ...brandDefaults },
  minimal: {
    ...brandDefaults,
    primary: { main: grey[900] },
    secondary: { main: grey[800] },
    tertiary: { main: grey[900] },
    dark: { primary: { main: grey[700] } },
  },
} satisfies Record<string, PaletteInput>

/**
 * The theme names from before light and dark were an axis, as the palette and
 * mode each one meant. A stored selection, a share link, an admin's
 * `configuration.theme` and a saved figure spec all
 * carry these, so they keep resolving rather than falling back to the default.
 */
export const legacyThemeNames = {
  lightStock: { themeName: 'stock', mode: 'light' },
  darkStock: { themeName: 'stock', mode: 'dark' },
  lightMinimal: { themeName: 'minimal', mode: 'light' },
  darkMinimal: { themeName: 'minimal', mode: 'dark' },
} as const satisfies Record<string, { themeName: string; mode: PaletteMode }>

export type PaletteMode = 'light' | 'dark'
export type LegacyThemeName = keyof typeof legacyThemeNames

// indexed through hasOwn so the miss is a value rather than a lie the key cast
// tells the checker
function legacyEntry(name: string | undefined) {
  return name !== undefined && Object.hasOwn(legacyThemeNames, name)
    ? legacyThemeNames[name as LegacyThemeName]
    : undefined
}

/**
 * What a name and a mode mean together, with a name that predates the axis
 * resolved to the pair it stood for. An explicit `mode` still wins — a user
 * picking Dark over a stored `lightStock` gets dark stock, not light.
 *
 * `themes` is whatever map the caller looks names up in, so an admin's
 * `extraThemes` entry taking one of the retired names wins over the alias it
 * would otherwise shadow.
 */
export function resolveThemeSelection(
  themeName?: string,
  mode?: PaletteMode,
  themes?: Record<string, unknown>,
): { themeName: string; mode?: PaletteMode } {
  if (themeName !== undefined && themes?.[themeName]) {
    return { themeName, mode }
  }
  const legacy = legacyEntry(themeName)
  return legacy
    ? { themeName: legacy.themeName, mode: mode ?? legacy.mode }
    : { themeName: themeName ?? 'default', mode }
}

/**
 * What `resolvePalette` reads. Structurally the minimum of the public
 * `SerializableThemeArgs` (declared in `theme.ts`, where the MUI `ThemeOptions`
 * type is available), so a caller passes the public type straight in and this
 * module still imports no toolkit.
 */
export interface PaletteArgs {
  configTheme?: ThemeInput
  themeName?: string
  extraThemes?: Record<string, ThemeInput>
  /**
   * Draw the named palette light or dark, whatever mode it declares. This is
   * the axis a user picks along, so it wins over a `mode` written into the
   * palette or the config `theme` slot; leaving it out keeps reading the mode
   * off the palette, which is how every theme named `dark*` still resolves
   * dark.
   */
  mode?: 'light' | 'dark'
}

/**
 * Resolve a frame tuple. A theme's tuple replaces the default wholesale rather
 * than splicing entry by entry onto stale shades, so slots it leaves out are
 * filled from the default here. Consumers index by frame number and assume
 * every slot resolves.
 */
function resolveFrames(
  entry: FrameTuple<ShadeInput> | undefined,
  fallback: FrameTuple<ShadeInput>,
): FrameTuple<ColorQuad> {
  const source = entry ?? fallback
  const frame = (i: 1 | 2 | 3 | 4 | 5 | 6) => {
    const value = source[i] ?? fallback[i]
    return value === undefined ? undefined : augmentColor(value)
  }
  return [null, frame(1), frame(2), frame(3), frame(4), frame(5), frame(6)]
}

// `base` with each of its keys `input` defines replaced; a key set to
// undefined keeps the base value
function overlayDefined<T extends object>(base: T, input: Partial<T>) {
  const out = { ...base }
  for (const key in base) {
    const value = input[key]
    if (value !== undefined) {
      out[key] = value
    }
  }
  return out
}

// The forms MUI's own color parser reads whatever they hold. It throws on most
// others, taking down the app when a component lightens or fades one
const MUI_COLOR = /^(#[\da-fA-F]+|(rgb|hsl)a?\([^,]+,.*\))$/

// Read by the page's CSS alone for a background, which nothing lightens or fades
const CSS_ONLY = /^(var|color-mix)\(/

/**
 * A supplied palette with every color in a form MUI reads. A color nothing can
 * read is left out with a warning, so the stock one shows; an unreadable `main`
 * leaves out its whole shade map, which derives from it.
 */
function readableColors<T extends object>(supplied: T, path: string): T {
  const copy = Array.isArray(supplied) ? [...supplied] : { ...supplied }
  const out = copy as Record<string, unknown>
  for (const [key, value] of Object.entries(out)) {
    if (typeof value === 'string' && key !== 'mode') {
      if (path.endsWith('.background') && CSS_ONLY.test(value)) {
        continue
      }
      if (!isCssColor(value)) {
        console.warn(
          `${path}.${key}: "${value}" is not a color JBrowse can read, so the stock color is used`,
        )
        delete out[key]
      } else if (!MUI_COLOR.test(value)) {
        const { r, g, b, a } = channels(value)
        out[key] = recompose(r, g, b, a)
      }
    } else if (typeof value === 'object' && value !== null) {
      const entry = readableColors(value, `${path}.${key}`)
      if (
        key !== 'grey' &&
        mainShade(value) !== undefined &&
        !mainShade(entry)
      ) {
        delete out[key]
      } else {
        out[key] = entry
      }
    }
  }
  return out as T
}

/**
 * Build the palette for a set of theme arguments.
 *
 * Only the `default` theme draws from `configTheme`. Every other named theme is
 * a fixed preset and intentionally ignores it, which is what the picker entry
 * "Default (from config)" means. Do not "fix" that.
 */
export function resolvePalette(args: PaletteArgs = {}): JBrowsePalette {
  const { configTheme, extraThemes } = args
  const presets: Record<string, PaletteInput> = {
    ...palettePresets,
    ...Object.fromEntries(
      Object.entries(extraThemes ?? {}).map(([k, v]) => [k, v.palette ?? {}]),
    ),
  }
  const selection = resolveThemeSelection(args.themeName, args.mode, presets)
  const themeName = selection.themeName
  const preset = readableColors(
    presets[themeName] ?? presets.default ?? {},
    `extraThemes.${themeName}.palette`,
  )
  const declared: PaletteInput =
    themeName === 'default'
      ? {
          ...preset,
          ...readableColors(configTheme?.palette ?? {}, 'theme.palette'),
        }
      : preset

  // A palette that declares a `mode` is pinned to it: an admin who registers a
  // dark `extraThemes` entry picked its colors for dark, and the light half
  // they never wrote is not JBrowse's to invent. A `mode` in the config `theme`
  // slot is the opposite — the site's starting point for the one palette that
  // merges it — so a reader's own pick wins over that.
  const mode =
    preset.mode ?? selection.mode ?? configTheme?.palette?.mode ?? 'light'
  const isDark = mode === 'dark'
  // the palette's own dark half, over the light one it is a delta against
  const input: PaletteInput = isDark
    ? { ...declared, ...declared.dark }
    : declared
  const neutrals = isDark ? darkNeutrals : lightNeutrals
  const brandFallback = isDark ? darkBrandFallback : lightBrandFallback
  const semantics = isDark ? darkSemantics : lightSemantics
  const strings = overlayDefined<StringColors>(
    { ...lightStringColors, ...(isDark ? darkStringColors : {}) },
    input,
  )
  const base = (key: BaseKey) =>
    augmentColor(input.bases?.[key] ?? defaultBases[key])

  const text = { ...neutrals.text, ...input.text }
  const primary = augmentColor(input.primary ?? brandFallback.primary)
  return {
    ...strings,
    mode,
    text,
    background: { ...neutrals.background, ...input.background },
    divider: input.divider ?? neutrals.divider,
    common: { ...neutrals.common, ...input.common },
    grey: { ...neutrals.grey, ...input.grey },
    action: { ...neutrals.action, ...input.action },
    primary,
    accent: input.accent ?? (isDark ? text.secondary : primary.main),
    secondary: augmentColor(input.secondary ?? brandFallback.secondary),
    error: augmentColor(input.error ?? semantics.error),
    warning: augmentColor(input.warning ?? semantics.warning),
    info: augmentColor(input.info ?? semantics.info),
    success: augmentColor(input.success ?? semantics.success),
    tertiary: augmentColor(input.tertiary ?? lightgrey),
    quaternary: augmentColor(input.quaternary ?? lightgrey),
    highlight: augmentColor(input.highlight ?? { main: mandarin }),
    textHighlight: augmentColor(
      input.textHighlight ?? { main: textHighlightYellow },
    ),
    bases: {
      A: base('A'),
      C: base('C'),
      G: base('G'),
      T: base('T'),
      N: base('N'),
    },
    frames: resolveFrames(
      input.frames,
      isDark ? defaultFramesDark : defaultFrames,
    ),
    framesCDS: resolveFrames(input.framesCDS, defaultFramesCDS),
    alignmentFill: {
      ...(isDark ? darkAlignmentFill : lightAlignmentFill),
      ...input.alignmentFill,
    },
  }
}
