/**
 * The scales a color object paints through, in a module that imports
 * nothing: `jbrowse validate` carries a copy of it, so the validator and the
 * displays read one statement.
 */

/**
 * The scales that run a numeric field along a color ramp. `symlog` is d3's
 * with constant 1, sign(x)·log(1 + |x|): it needs no positive floor, so a
 * count of 1 stays apart from 0 where `log` floors both together.
 */
export const RAMP_SCALES = ['linear', 'log', 'symlog'] as const

export type RampScaleName = (typeof RAMP_SCALES)[number]

export function isRampScale(scale: unknown): scale is RampScaleName {
  return scale === 'linear' || scale === 'log' || scale === 'symlog'
}

/**
 * How a color object maps its `field`, Vega-Lite's scale types: `ordinal`
 * hands each value a color of its own.
 */
export const COLOR_SCALES = ['ordinal', ...RAMP_SCALES, 'threshold'] as const

/**
 * The scale that paints each value as itself: each feature paints the CSS
 * color its `field` holds, else the color its file gives it, and the key names
 * the colors `domain` lists. Only a display whose features carry colors of
 * their own declares it.
 */
export const IDENTITY_SCALE = 'identity'

/**
 * The field whose CSS colors paint each feature: an identity scale's written
 * `field`, which paints over a `value`, on every display that declares the
 * scale.
 */
export function identityFieldOf({
  field,
  scale,
}: Pick<ColorSlots, 'field'> & { scale?: { type?: string } }) {
  return scale?.type === IDENTITY_SCALE && field ? field : undefined
}

export type ColorScaleName =
  | (typeof COLOR_SCALES)[number]
  | typeof IDENTITY_SCALE

/**
 * The categorical schemes `scale.scheme` names beside the ramps
 * (`colorSchemes.ts`), Vega's names lowercased. An ordinal scale paints with
 * their colors: `domain` values take them in order, and any other value is
 * dealt one the first time the display meets it, as the default palette is,
 * so which one can follow the order values arrive in; it never leaves the
 * scheme (its re-lit laps past its end). Listing the values in `domain` pins
 * each one's color. A ramp is sampled once per domain value instead. A
 * linear, log, symlog or threshold scale reads a ramp, and paints its default
 * under one of these.
 */
export const CATEGORICAL_SCHEMES = [
  'tableau10',
  'tableau20',
  'category10',
  'set1',
  'set2',
  'dark2',
  'okabeito',
  'tolbright',
  'tolmuted',
] as const

export type CategoricalSchemeName = (typeof CATEGORICAL_SCHEMES)[number]

/** Whether `scheme` names a categorical scheme rather than a ramp. */
export function isCategoricalScheme(
  scheme: unknown,
): scheme is CategoricalSchemeName {
  const names: readonly unknown[] = CATEGORICAL_SCHEMES
  return names.includes(scheme)
}

/** A channel's `scale` as written, Vega-Lite's scale object. */
export interface ColorScaleSlots {
  type?: string
  domain?: readonly unknown[]
  range?: readonly unknown[]
  /**
   * The key's name for each `domain` value, each threshold interval, or a
   * ramp's two ends, `domainMin`'s then `domainMax`'s.
   */
  names?: readonly unknown[]
  scheme?: string
  reverse?: boolean
  domainMin?: number
  domainMax?: number
  domainMid?: number
  domainQuantile?: number
  /** The output for a value outside `domain`, d3's `ordinal.unknown`. */
  unknown?: string
  /**
   * The output for a missing value, Vega-Lite's `invalid`, on every scale a
   * field paints through.
   */
  invalid?: string
}

/**
 * A channel's `legend` as written. `legend.values` and `legend.invalid`
 * join a color object only where its key reads them, so they stay on the mark
 * display's color (`markColorConfigSchema.ts`); protein3d declares its own.
 */
export interface ColorLegendSlots {
  title?: string
  /** A threshold key's direction: its highest interval first. */
  descending?: boolean
}

/**
 * A color channel as written, Vega-Lite's channel object: the constant
 * `value`, or the `field` it maps through `scale`, with the key it draws:
 * a constant's one entry, named `name`, or a scale's `legend`.
 */
export interface ColorSlots {
  value?: string
  name?: string
  field?: string
  scale?: ColorScaleSlots
  legend?: ColorLegendSlots
}

/**
 * A field's defaults on a display, a partial channel: the scale it paints
 * through while `scale.type` is unset, and the members that scale and its key
 * read while the config leaves them unwritten, so a field with a vocabulary
 * or ramp of its own is the color object's defaults rather than a painter
 * beside it.
 */
export interface FieldPreset<S extends string = ColorScaleName> {
  scale: Omit<ColorScaleSlots, 'domain' | 'range' | 'names'> & {
    type: S
    domain?: readonly string[]
    range?: readonly string[]
    names?: readonly string[]
  }
  legend?: ColorLegendSlots
  /** The key a feature carrying no value files under. */
  missing?: string
  /**
   * Its `domain` lists every value the field takes, so a written domain
   * naming another value names nothing a feature carries.
   */
  closed?: true
}

/** Each field's preset, `*` for any other field. */
export type FieldPresets<S extends string = ColorScaleName> = Readonly<
  Record<string, FieldPreset<S>>
>

const ORDINAL_PRESET: FieldPreset<'ordinal'> = { scale: { type: 'ordinal' } }

/**
 * The fields whose values have names, an order and colors of their own on
 * every display, beneath each display's own presets. The synteny ribbons
 * paint strand from this range too. The SV classes are
 * `svClassOf`'s, deletion red and duplication blue as dbVar and gnomAD-SV
 * paint them, insertion the pileup's purple, a breakend the
 * green of the breakpoint split view's call line, and the rest kept apart under
 * deuteranopia and protanopia. A record with no class files under `''`, so
 * each display keeps its own no-value color for it. The impact tiers are a
 * variant's most severe SnpEff (ANN) or VEP (CSQ) consequence, and a record
 * with neither files under Unannotated, its own color: "nobody looked" is
 * not MODIFIER's "we looked and it is harmless". The Giemsa stains are a
 * cytoband file's, grey by staining depth with the centromere red, as the
 * ideogram paints them.
 */
export const UNIVERSAL_FIELD_PRESETS = {
  strand: {
    scale: {
      type: 'ordinal',
      domain: ['1', '-1', '0'],
      range: ['tomato', 'cornflowerblue', 'goldenrod'],
      names: ['Forward strand', 'Reverse strand', 'No strand'],
    },
    missing: '0',
    closed: true,
  },
  svType: {
    scale: {
      type: 'ordinal',
      domain: ['DEL', 'DUP', 'INS', 'INV', 'CNV', 'TR', 'BND', 'CPX', 'OTHER'],
      range: [
        '#e41a1c',
        '#377eb8',
        '#800080',
        '#ff7f00',
        '#7e6148',
        '#e7298a',
        '#2e7d32',
        '#17becf',
        '#000000',
      ],
      names: [
        'Deletion',
        'Duplication',
        'Insertion',
        'Inversion',
        'Copy-number variable',
        'Tandem repeat',
        'Breakend / translocation',
        'Complex',
        'Other / mixed',
      ],
    },
    legend: { title: 'SV type' },
  },
  impact: {
    scale: {
      type: 'ordinal',
      domain: ['HIGH', 'MODERATE', 'LOW', 'MODIFIER', 'Unannotated'],
      range: ['#d32f2f', '#f57c00', '#fbc02d', '#9e9e9e', '#607d8b'],
    },
    legend: { title: 'Consequence impact' },
    missing: 'Unannotated',
    closed: true,
  },
  gieStain: {
    scale: {
      type: 'ordinal',
      domain: [
        'gneg',
        'gpos25',
        'gpos33',
        'gpos50',
        'gpos66',
        'gpos75',
        'gpos100',
        'gpos',
        'gvar',
        'stalk',
        'acen',
      ],
      range: [
        'rgb(227,227,227)',
        'rgb(142,142,142)',
        'rgb(142,142,142)',
        'rgb(85,85,85)',
        'rgb(85,85,85)',
        'rgb(57,57,57)',
        'rgb(0,0,0)',
        'rgb(0,0,0)',
        'rgb(0,0,0)',
        'rgb(127,127,127)',
        '#800',
      ],
      unknown: 'rgb(160,160,160)',
    },
    legend: { title: 'Giemsa stain' },
  },
} as const satisfies FieldPresets<'ordinal'>

/** The universal preset of `field`, if it has one. */
export function universalPresetOf(
  field: string,
): FieldPreset<'ordinal'> | undefined {
  return Object.hasOwn(UNIVERSAL_FIELD_PRESETS, field)
    ? UNIVERSAL_FIELD_PRESETS[field as keyof typeof UNIVERSAL_FIELD_PRESETS]
    : undefined
}

/** Every field ordinal while `scale.type` is unset, with nothing preset. */
export const CATEGORICAL_FIELD_PRESETS = {
  '*': ORDINAL_PRESET,
} as const satisfies FieldPresets

/**
 * What a feature's field paints through while `scale.type` is unset: `score`
 * a ramp, any other field categories.
 */
export const FEATURE_FIELD_PRESETS = {
  score: { scale: { type: 'linear' } },
  '*': ORDINAL_PRESET,
} as const satisfies FieldPresets

/**
 * Mapping quality's bins, each keyed by its lowest score and confident reads
 * first: real MAPQ is bimodal at the aligner's ceiling and at 0, and these
 * are the cuts people filter on (`samtools view -q 10` / `-q 30`).
 */
export const MAPQ_BINS = [
  { key: '30', min: 30, label: 'MAPQ 30+ (high confidence)' },
  { key: '10', min: 10, label: 'MAPQ 10-29' },
  { key: '1', min: 1, label: 'MAPQ 1-9 (low)' },
  { key: '0', min: 0, label: 'MAPQ 0 (multi-mapping)' },
] as const

const MAPQ_BINS_ASCENDING = [...MAPQ_BINS].reverse()

/**
 * The measurements whose scale is part of what they mean, for a display
 * whose features carry them to spread into its own presets: `mapq` in the
 * bins above; `identity` a fraction from 0 to 1, red where it diverges and
 * blue where it is conserved, as conservation tracks paint it, through a grey
 * middle that stays visible on a white page and under a faint ribbon, where
 * viridis's bright top washed out; and `dnds` read against 1, its ramp's pale
 * middle, up to 2, past which a few fast-evolving genes would flatten the
 * rest into one blue; and `syntenicDepth` grey where a gene pair is
 * one-to-one, so genes sharing one ortholog are what takes color. Opt-in rather
 * than universal, since a column another file names `identity` need not be a
 * fraction.
 */
export const MEASURE_FIELD_PRESETS = {
  mapq: {
    scale: {
      type: 'threshold',
      domain: MAPQ_BINS_ASCENDING.slice(1).map(bin => bin.key),
      scheme: 'cividis',
      names: MAPQ_BINS_ASCENDING.map(bin => bin.label),
    },
    legend: { title: 'Mapping quality', descending: true },
  },
  identity: {
    scale: {
      type: 'linear',
      domainMin: 0,
      domainMax: 1,
      scheme: 'redgreyblue',
    },
    legend: { title: 'Identity' },
  },
  dnds: {
    scale: {
      type: 'linear',
      domainMin: 0,
      domainMax: 2,
      domainMid: 1,
      scheme: 'redyellowblue',
      reverse: true,
    },
    legend: { title: 'dN/dS' },
  },
  syntenicDepth: {
    scale: {
      type: 'threshold',
      domain: ['2', '3'],
      range: ['#bdbdbd', '#fdae6b', '#e6550d'],
      names: ['One-to-one', 'Shared by 2 genes', 'Shared by 3 or more'],
    },
    legend: { title: 'Syntenic depth' },
  },
} as const satisfies FieldPresets<'linear' | 'threshold'>

/**
 * A field's preset under `presets`: its own, else a universal one, else
 * `*`'s, else ordinal.
 */
export function presetOf<S extends string>(
  presets: FieldPresets<S>,
  field: string,
): FieldPreset<S | 'ordinal'> {
  return (
    (Object.hasOwn(presets, field)
      ? presets[field]
      : (universalPresetOf(field) ?? presets['*'])) ?? ORDINAL_PRESET
  )
}

/** What a field paints through under `presets` while `scale.type` is unset. */
export function fieldScaleOf<S extends string>(
  presets: FieldPresets<S>,
  field: string,
): S | 'ordinal' {
  return presetOf(presets, field).scale.type
}

function unwritten(value: unknown) {
  return value === undefined || (Array.isArray(value) && value.length === 0)
}

function unwrittenOf<P extends object>(
  preset: P,
  written: object | undefined,
  keep: (key: string) => boolean,
): Partial<P> {
  const own = new Map<string, unknown>(Object.entries(written ?? {}))
  return Object.fromEntries(
    Object.entries(preset).filter(
      ([key]) => keep(key) && unwritten(own.get(key)),
    ),
  ) as Partial<P>
}

/**
 * A color object with its field's preset under it: each `scale` and `legend`
 * member the preset names and the config leaves unwritten, an empty list
 * counting as unwritten. Only while the color paints through the preset's own
 * scale, so the cuts of a threshold preset never reach a field read through a
 * ramp. An ordinal preset's `range` and `names` name its `domain`'s values in
 * order, and a threshold preset's `names` its intervals, so they fill only
 * while `domain` does too: a written order keeps each value's own color and
 * name, and written cuts keep the preset's palette and lose its interval
 * names.
 */
export function withPreset<C extends ColorSlots>(
  color: C,
  presets: FieldPresets<string>,
): C {
  const field = color.field ?? ''
  const preset = presetOf(presets, field)
  if (
    !field ||
    (color.scale?.type ?? preset.scale.type) !== preset.scale.type
  ) {
    return color
  }
  const ownDomain = !preset.scale.domain || unwritten(color.scale?.domain)
  const named = preset.scale.type === 'ordinal' ? ['range', 'names'] : ['names']
  const scale = unwrittenOf(
    preset.scale,
    color.scale,
    key => key !== 'type' && (ownDomain || !named.includes(key)),
  )
  const legend = unwrittenOf(preset.legend ?? {}, color.legend, () => true)
  return Object.keys(scale).length + Object.keys(legend).length > 0
    ? {
        ...color,
        scale: { ...color.scale, ...scale },
        legend: { ...color.legend, ...legend },
      }
    : color
}

/**
 * A color object with `implied` as its field while it names neither a field
 * nor a constant, for a display whose bare color object still maps one (a
 * quantitative display's `score`), so the display and `jbrowse validate`
 * read it alike. A written `value` keeps the object a constant.
 */
export function withImpliedField<C extends { value?: unknown; field?: string }>(
  color: C,
  implied: string | undefined,
): C {
  return implied && !color.field && color.value === undefined
    ? { ...color, field: implied }
    : color
}

/**
 * The scale a color object paints through: `none` while no `field` is
 * named, else its own `scale.type`, or `fieldScale` where that is unset.
 */
export function paintedScale<S extends string, F extends string>(
  { field, scale }: { field?: string; scale?: { type?: S } },
  fieldScale: F,
): S | F | 'none' {
  return field ? (scale?.type ?? fieldScale) : 'none'
}

/** A combination of a scale's slots the display cannot draw as written. */
export interface ScaleProblem {
  rule:
    | 'threshold-cuts'
    | 'threshold-range'
    | 'ramp-domain'
    | 'ramp-range'
    | 'domain-ends'
    | 'domain-quantile'
    | 'log-floor'
    | 'names-domain'
    | 'unknown-domain'
    | 'scheme-domain'
    | 'domain-levels'
    | 'unknown-scale'
    | 'invalid-scale'
    | 'invalid-color'
    | 'legend-beside-value'
    | 'name-beside-field'
    | 'categorical-scheme'
  /** the slot to look at, relative to the object that holds the scale */
  slot: string
  message: string
}

/**
 * The members a quantitative scale's ends are read by, as a color ramp,
 * a y scale and a mark's width spell them alike.
 */
export interface ScaleEnds {
  domainMin?: number
  domainMax?: number
  domainQuantile?: number
  /** the scale's kind, a y scale's `type` or a color's `scale.type`, where it bears on the ends */
  type?: string
}

/**
 * What a quantitative scale's ends say together that neither can refuse
 * alone: a `domainMax` below its `domainMin`, which every such scale draws in
 * order either way, and a quantile outside 0.5 to 1, where the quantile an
 * open end follows is clamped; and a log scale's `domainMin` at or below 0,
 * which no log scale can hold, so the end floors above it. `reverse` is whether
 * the scale turns round by a member of its own, which is then the spelling to
 * point at. `fence` names the quantile's slot: a ramp's `domainQuantile`, a y
 * scale's `fenceQuantile`.
 */
export function scaleEndProblems(
  { domainMin, domainMax, domainQuantile, type }: ScaleEnds,
  {
    reverse = false,
    fence = 'domainQuantile',
  }: { reverse?: boolean; fence?: string } = {},
): ScaleProblem[] {
  return [
    ...(type === 'log' && domainMin !== undefined && domainMin <= 0
      ? [
          {
            rule: 'log-floor' as const,
            slot: 'domainMin',
            message: `a log scale has no ${domainMin}: the end floors to a positive value, so leave domainMin unset to follow the data or pin it above 0`,
          },
        ]
      : []),
    ...(domainMin !== undefined &&
    domainMax !== undefined &&
    domainMin > domainMax
      ? [
          {
            rule: 'domain-ends' as const,
            slot: 'domainMax',
            message: `domainMax is below domainMin: the scale spans the two in order either way${reverse ? ', and reverse is what turns it round' : ''}`,
          },
        ]
      : []),
    ...(domainQuantile !== undefined &&
    !(domainQuantile >= 0.5 && domainQuantile <= 1)
      ? [
          {
            rule: 'domain-quantile' as const,
            slot: fence,
            message: `${fence} is a fraction from 0.5 to 1, not a percent: 1 follows the extremes and 0.99 clips the outermost 1% at each end; above 1 reads as 1 and below 0.5 as 0.5`,
          },
        ]
      : []),
  ]
}

/** Problems as the lines a display's corner notice lists, under the setting that holds the scale. */
export function noticeLines(
  setting: string,
  problems: readonly ScaleProblem[],
): string[] {
  return problems.map(({ slot, message }) => `${setting}.${slot}: ${message}`)
}

function numberOf(value: unknown) {
  return typeof value === 'number' ? value : undefined
}

function stringOf(value: unknown) {
  return typeof value === 'string' ? value : undefined
}

function listOf(value: unknown) {
  return Array.isArray(value) ? (value as unknown[]) : undefined
}

/**
 * A quantitative scale's ends among the members `member` reads, each a number
 * or unset. `fence` names the quantile member: `domainQuantile`, or a y
 * scale's `fenceQuantile`.
 */
export function scaleEndsOf(
  member: (name: string) => unknown,
  fence = 'domainQuantile',
): ScaleEnds {
  return {
    domainMin: numberOf(member('domainMin')),
    domainMax: numberOf(member('domainMax')),
    domainQuantile: numberOf(member(fence)),
    type: stringOf(member('type')),
  }
}

/**
 * The members `colorProblems` reads among the ones `read` reads by path, each
 * of the type it reads or unset, so a config snapshot and a config node
 * answer alike.
 */
export function colorSlotsOf(
  read: (path: readonly string[]) => unknown,
): ColorSlots {
  const member = (name: string) => read(['scale', name])
  const descending = read(['legend', 'descending'])
  return {
    value: stringOf(read(['value'])),
    name: stringOf(read(['name'])),
    field: stringOf(read(['field'])) ?? '',
    legend: {
      title: stringOf(read(['legend', 'title'])),
      descending: typeof descending === 'boolean' ? descending : undefined,
    },
    scale: {
      ...scaleEndsOf(member),
      domain: listOf(member('domain')),
      range: listOf(member('range')),
      names: listOf(member('names')),
      scheme: stringOf(member('scheme')),
      unknown: stringOf(member('unknown')),
      invalid: stringOf(member('invalid')),
    },
  }
}

// The CSS basic color names, enough to catch "red" against "#ff0000" in a
// module that imports no color parser.
const BASIC_COLORS: Record<string, string> = {
  black: '#000000',
  silver: '#c0c0c0',
  gray: '#808080',
  grey: '#808080',
  white: '#ffffff',
  maroon: '#800000',
  red: '#ff0000',
  purple: '#800080',
  fuchsia: '#ff00ff',
  magenta: '#ff00ff',
  green: '#008000',
  lime: '#00ff00',
  olive: '#808000',
  yellow: '#ffff00',
  navy: '#000080',
  blue: '#0000ff',
  teal: '#008080',
  aqua: '#00ffff',
  cyan: '#00ffff',
  orange: '#ffa500',
}

const MISCONFIGURED_HEX = '#808080'

function hexOf(color: unknown) {
  const text = String(color).replaceAll(/\s/g, '').toLowerCase()
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(text)
  const rgb = /^rgb\((\d+),(\d+),(\d+)\)$/.exec(text)
  return (
    BASIC_COLORS[text] ??
    (short
      ? `#${short
          .slice(1)
          .map(d => d + d)
          .join('')}`
      : rgb
        ? `#${rgb
            .slice(1)
            .map(c => Number(c).toString(16).padStart(2, '0'))
            .join('')}`
        : text)
  )
}

function pinned(entry: unknown) {
  return entry !== '' && Number.isFinite(Number(entry))
}

function underScale(problem: ScaleProblem): ScaleProblem {
  return { ...problem, slot: `scale.${problem.slot}` }
}

/**
 * What a color object's slots say together that no single slot can refuse,
 * since the config editor writes one slot at a time (ADR-133), read with its
 * field's preset under it. A display shows these as a notice and draws what
 * it can. A threshold naming no cuts leaves its intervals to the display —
 * the alignments insert-size band samples its cuts, the wiggle plot cuts at
 * its origin — so its `names` go uncounted.
 */
export function colorProblems(
  written: ColorSlots,
  presets: FieldPresets<string>,
  { declaresName = false }: { declaresName?: boolean } = {},
): ScaleProblem[] {
  const color = withPreset(written, presets)
  const { domain = [], names = [] } = color.scale ?? {}
  const { range = [], unknown, invalid } = written.scale ?? {}
  const scale =
    color.scale?.type === IDENTITY_SCALE
      ? IDENTITY_SCALE
      : paintedScale(color, fieldScaleOf(presets, color.field ?? ''))
  const problems: ScaleProblem[] = []
  if (scale === 'threshold') {
    if (
      domain.some(
        (cut, i) => !pinned(cut) || Number(cut) <= Number(domain[i - 1]),
      )
    ) {
      problems.push({
        rule: 'threshold-cuts',
        slot: 'scale.domain',
        message:
          'threshold cuts are distinct numbers, read in ascending order, with the range running from the lowest interval; a repeated cut leaves an interval no value falls in',
      })
    }
    if (
      domain.length > 0 &&
      range.length > 0 &&
      range.length !== domain.length + 1
    ) {
      problems.push({
        rule: 'threshold-range',
        slot: 'scale.range',
        message: `${domain.length} threshold ${domain.length === 1 ? 'cut makes' : 'cuts make'} ${domain.length + 1} intervals, one color each, and range lists ${range.length}: a missing color samples the scheme, else the default ramp, and an extra one is never read`,
      })
    }
  }
  if (isRampScale(scale)) {
    if (domain.length > 0) {
      problems.push({
        rule: 'ramp-domain',
        slot: 'scale.domain',
        message:
          "a linear, log or symlog scale reads no domain, which is an ordinal scale's order and a threshold scale's cuts; a ramp's ends are domainMin and domainMax where the color has them",
      })
    }
    if (range.length === 1) {
      problems.push({
        rule: 'ramp-range',
        slot: 'scale.range',
        message:
          'a linear, log or symlog ramp runs between at least two colors, and one paints every value alike; a single color is value',
      })
    }
    problems.push(
      ...scaleEndProblems(
        { ...color.scale, type: scale },
        { reverse: true },
      ).map(underScale),
    )
  }
  if (unknown !== undefined) {
    if (scale !== 'ordinal') {
      problems.push({
        rule: 'unknown-scale',
        slot: 'scale.unknown',
        message:
          "unknown paints the values an ordinal scale's domain leaves out, and this color paints through no ordinal scale",
      })
    } else if (domain.length === 0) {
      problems.push({
        rule: 'unknown-domain',
        slot: 'scale.unknown',
        message:
          'unknown paints every value domain leaves out, and with no domain that is every value; list the values that keep their own colors in domain',
      })
    }
  }
  const scheme = written.scale?.scheme
  if (
    scale === 'ordinal' &&
    scheme !== undefined &&
    !isCategoricalScheme(scheme) &&
    range.length === 0 &&
    domain.length === 0
  ) {
    problems.push({
      rule: 'scheme-domain',
      slot: 'scale.scheme',
      message: `an ordinal scale samples a ramp once per domain value, and with no domain it paints the default palette; list the values in domain, name a categorical scheme (${CATEGORICAL_SCHEMES.join(', ')}), which paints with its own colors with no domain, or set type to linear for a ramp`,
    })
  }
  if (
    isCategoricalScheme(scheme) &&
    (isRampScale(scale) || scale === 'threshold')
  ) {
    problems.push({
      rule: 'categorical-scheme',
      slot: 'scale.scheme',
      message: `${scheme} is a categorical scheme, which an ordinal scale paints with, and a ${scale} scale reads a ramp, so it paints the default ramp; name a ramp, or set type to ordinal`,
    })
  }
  const preset = presetOf(presets, written.field ?? '')
  const levels = preset.scale.domain ?? []
  const outside = (written.scale?.domain ?? []).filter(
    value => !levels.includes(String(value)),
  )
  if (preset.closed && scale === 'ordinal' && outside.length > 0) {
    problems.push({
      rule: 'domain-levels',
      slot: 'scale.domain',
      message: `${written.field} takes only the values ${levels.join(', ')}, and domain names ${outside.map(value => `"${value}"`).join(', ')}, which no feature carries`,
    })
  }
  if (invalid !== undefined && (scale === 'none' || scale === IDENTITY_SCALE)) {
    problems.push({
      rule: 'invalid-scale',
      slot: 'scale.invalid',
      message:
        scale === 'none'
          ? 'invalid paints a feature whose field holds no value, and this color maps no field, so every feature paints value'
          : "invalid paints a feature whose field holds no value, and under an identity scale such a feature paints its file's color, else the display's default, so nothing reads it",
    })
  }
  if (
    invalid &&
    (isRampScale(scale) || scale === 'threshold') &&
    [...range.map(hexOf), MISCONFIGURED_HEX].includes(hexOf(invalid))
  ) {
    problems.push({
      rule: 'invalid-color',
      slot: 'scale.invalid',
      message: `invalid paints ${invalid}, a color range or the not-a-number grey already paints, so the plot cannot tell a feature with no value from one with a value; pick a color of its own`,
    })
  }
  const named =
    scale === 'ordinal' || scale === IDENTITY_SCALE
      ? domain.length
      : scale === 'threshold'
        ? domain.length + 1
        : isRampScale(scale)
          ? 2
          : undefined
  const cutsFromData = scale === 'threshold' && domain.length === 0
  if (
    names.length > 0 &&
    !cutsFromData &&
    (named === undefined || names.length > named)
  ) {
    const what =
      scale === 'ordinal'
        ? 'value'
        : scale === IDENTITY_SCALE
          ? 'color'
          : 'interval'
    problems.push({
      rule: 'names-domain',
      slot: 'scale.names',
      message:
        named === undefined
          ? "names gives the key's name for an ordinal scale's values, a threshold scale's intervals, an identity scale's colors or a ramp's two ends, and this color paints none of them"
          : isRampScale(scale)
            ? `names gives a ramp's two ends their names in the key, domainMin's then domainMax's, and ${names.length} names meet 2 ends: a name past them names nothing, since a ramp names no middle`
            : `names gives one ${what} each its name in the key, and ${names.length} ${names.length === 1 ? 'name meets' : 'names meet'} ${named} ${named === 1 ? what : `${what}s`}: a name past them names nothing`,
    })
  }
  const legendMembers = Object.entries(written.legend ?? {})
    .filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0))
    .map(([member]) => `legend.${member}`)
  if (
    written.value !== undefined &&
    !written.field &&
    scale !== IDENTITY_SCALE &&
    legendMembers.length > 0
  ) {
    problems.push({
      rule: 'legend-beside-value',
      slot: 'legend',
      message: `a constant value draws no key, so ${legendMembers.join(' and ')} ${legendMembers.length === 1 ? 'is unread; remove it' : 'are unread; remove them'}${declaresName ? ', or give the constant a key entry with name' : ''}`,
    })
  }
  if (written.name !== undefined && written.field) {
    problems.push({
      rule: 'name-beside-field',
      slot: 'name',
      message:
        "name is the key entry of a constant value, and this color maps a field, whose scale's key names its values; write scale.names for those",
    })
  }
  return problems
}

/** `colorProblems` as the lines a display's corner notice lists, under `setting`. */
export function colorNotices(
  color: ColorSlots,
  presets: FieldPresets<string>,
  setting = 'encoding.color',
): string[] {
  return noticeLines(setting, colorProblems(color, presets))
}
