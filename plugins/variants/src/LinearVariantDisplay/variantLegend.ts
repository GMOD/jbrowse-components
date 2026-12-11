import { cssColorToABGR } from '@jbrowse/core/util/colorBits'
import {
  FEATURE_FIELD_PRESETS,
  identityFieldOf,
  withPreset,
} from '@jbrowse/core/util/colorScale'
import { isJexl } from '@jbrowse/core/util/jexlStrings'
import {
  derivedColorScale,
  everyRowPaints,
} from '@jbrowse/core/util/legendCandidates'
import { identityKeyEntries } from '@jbrowse/display-kit/colorConfigSchema'

import { ALLELE_HUES } from '../shared/alleleHues.ts'
import { ALT_HUE, HET_DOSAGE, shadeByDosage } from '../shared/cellFill.ts'
import {
  cellHueField,
  recordHueField,
  recordKeyColor,
} from '../shared/cellHue.ts'
import {
  NO_CALL_COLOR,
  REFERENCE_COLOR,
  UNPHASED_COLOR,
} from '../shared/constants.ts'
import { PHASE_SET_FIELD } from '../shared/getPhasedColor.ts'

import type { VariantRowsField } from '../shared/constants.ts'
import type { KeyedAllele } from './keyedVariants.ts'
import type {
  CategoricalEntry,
  CategoricalScale,
  ColorScale,
} from '@jbrowse/core/ui/colorScale'
import type { HeldSlots } from '@jbrowse/core/ui/colors'
import type { CategoricalField } from '@jbrowse/core/util/categoricalField'
import type { ColorEncoding } from '@jbrowse/core/util/markEncoding'
import type { ColorSetting } from '@jbrowse/display-kit/colorConfigSchema'
import type { ValueRamp } from '@jbrowse/display-kit/valueRamp'

// Pure scale builders, split out of the display model so they can be
// unit-tested without instantiating the display model. The model's
// `colorScales` feeds these its scalar getters.
//
// Every swatch comes from the same functions the cells do — `shadeByDosage` for
// the ramp, the scale's own color table for the hue — and every gated entry
// comes from what the worker painted, so the key cannot describe a scheme that
// is not on the screen.

// A fixed-vocabulary row: the value is its label.
function entry(label: string, color?: string): CategoricalEntry {
  return { value: label, label, color }
}

export interface VariantLegendInputs {
  rowsField: VariantRowsField
  // Painted, not possible: each is true only where the cell loops emitted a
  // cell of that category anywhere in the fetched cell data (see
  // `paintedLegendFlags`).
  // the allele hues past the first that phased cells painted, and the allele
  // the first stands for where the key names it (`KeyedVariants`)
  secondaryAlts: readonly KeyedAllele[]
  primaryAltName?: string
  hasAltWithoutPhaseSet?: boolean
  hasUnphased: boolean
  hasNoCall: boolean
  // The cell scale's domain values painted — impact tiers or SV classes.
  paintedDomain: readonly string[]
  // No genotype row draws, so the records are all the key describes: no
  // reference, no-call or dosage rows.
  recordsAlone?: boolean
  // `encoding.color.legend.title` as written: unset keeps the key's own
  // heading, `''` draws none.
  colorTitle?: string
  // The colors an identity scale names (`identityKeyEntries`), what a jexl
  // callback's or an identity field's key lists.
  identityEntries?: readonly CategoricalEntry[]
  // The field an identity scale paints the CSS colors of (`identityFieldOf`).
  identityField?: string
  // `encoding.color.scale.names`, a ramp's end names.
  rampNames?: readonly string[]
  // Every sample calls one allele, so a cell is reference or alt and never
  // het.
  haploid?: boolean
}

// A row's cell is one allele, as a haplotype row's is and a haploid sample's
// is: no dosage between reference and alt to key.
function oneAllelePerCell({ rowsField, haploid }: VariantLegendInputs) {
  return rowsField === 'haplotype' || haploid === true
}

/** Whether every sample the payload reports calls one allele. */
export function isHaploidCallset(
  samplePloidy: Readonly<Record<string, number>> | undefined,
) {
  const ploidies = Object.values(samplePloidy ?? {})
  return ploidies.length > 0 && ploidies.every(p => p === 1)
}

function keyTitle({ colorTitle }: VariantLegendInputs, own: string) {
  return colorTitle ?? own
}

// The absent-data categories, which every cell scale paints and none of them
// names: an alt hue applies only to alt-carrying cells, so a reference call
// keeps the grey fill and a no-call keeps the no-call yellow. Ref is
// unconditional because grey is the row background whether or not reference
// cells draw; the other two are gated on having been painted.
function absentDataEntries(inputs: VariantLegendInputs): CategoricalEntry[] {
  const { hasUnphased, hasNoCall } = inputs
  return [
    entry(
      oneAllelePerCell(inputs) ? 'Reference' : 'Homozygous reference',
      REFERENCE_COLOR,
    ),
    ...(hasUnphased ? [entry('Unphased', UNPHASED_COLOR)] : []),
    ...(hasNoCall ? [entry('No call', NO_CALL_COLOR)] : []),
  ]
}

// The absent-data rows beside a field's key, none while no cell draws.
function fieldAbsentDataEntries(inputs: VariantLegendInputs) {
  return inputs.recordsAlone ? [] : absentDataEntries(inputs)
}

// Whether lightness carries dosage: a cell per sample, not per haplotype or
// per record.
function dosageShaded(inputs: VariantLegendInputs) {
  return !inputs.recordsAlone && !oneAllelePerCell(inputs)
}

// What a one-member alt domain spends its entries on. In allele-count mode
// lightness carries the dosage, so the key shows the ramp's two named stops
// rather than one swatch a reader would have to infer them from; in phased mode
// a row is a haplotype and there is no dosage to show. The labels name the
// dosage, not the zygosity: the ramp is continuous, and a triploid `0/0/1`
// paints at a third, which "Heterozygous alt" did not list.
function altEntries(
  hue: string,
  inputs: VariantLegendInputs,
  label = 'Alt allele',
) {
  return oneAllelePerCell(inputs)
    ? [entry(label, hue)]
    : [
        entry('Alt, half dosage (het)', shadeByDosage(hue, HET_DOSAGE)),
        entry('Alt, full dosage (hom)', shadeByDosage(hue, 1)),
      ]
}

// The alts past a site's most frequent: a row naming each allele where one
// record painted them all in a hue each, else one row in the hue they then
// share (ADR-284).
function otherAltsEntry(suffix = '') {
  return entry(`Other alt alleles${suffix}`, ALLELE_HUES[1])
}

function secondaryAltEntries(alleles: readonly KeyedAllele[], suffix = '') {
  return alleles.length === 0
    ? []
    : alleles.every((a): a is Required<KeyedAllele> => a.name !== undefined)
      ? alleles.map(({ slot, name }) => ({
          value: `alt${slot + 1}`,
          label: name,
          color: ALLELE_HUES[slot],
        }))
      : [otherAltsEntry(suffix)]
}

// The genotype scale: the constant alt hue or a plain CSS color from
// `encoding.color`, plus, in phased mode, the hue of each alt past its site's
// most frequent. An override paints every alt, so those rows never key beside
// one, even while the payload is still the previous coloring's.
export function getGenotypeEntries(
  inputs: VariantLegendInputs,
  altColorOverride?: string,
): CategoricalEntry[] {
  const [reference, ...rest] = absentDataEntries(inputs)
  const secondary =
    inputs.rowsField === 'haplotype' && !altColorOverride
      ? inputs.secondaryAlts
      : []
  return [
    reference!,
    ...altEntries(
      altColorOverride || ALT_HUE,
      inputs,
      secondary.length > 0
        ? (inputs.primaryAltName ?? 'Most common alt allele')
        : undefined,
    ),
    ...secondaryAltEntries(secondary),
    ...rest,
  ]
}

export const DOSAGE_NOTE = 'Pale: het, full: hom'

// A record field's rows are the key every color channel derives
// (`derivedColorScale`) from the values painted, each drawn at het and hom
// dosage where lightness carries it. The absent-data rows follow whatever that
// key says, and their colors count toward its one-color test, so a lone
// field row beside the reference grey still keys. A field with more values
// than a key lists keeps only the absent-data rows.
function recordFieldScale(
  field: CategoricalField,
  inputs: VariantLegendInputs,
): CategoricalScale {
  const color = (key: string) => recordKeyColor(field, key)
  const shaded = dosageShaded(inputs)
  const absent = fieldAbsentDataEntries(inputs)
  const [derived] = derivedColorScale(
    [inputs.paintedDomain],
    painted =>
      everyRowPaints(
        painted.map(value => ({ value, color: cssColorToABGR(color(value)) })),
      ),
    {
      id: 'recordField',
      field,
      swatches: shaded
        ? ({ value }) => [
            { color: shadeByDosage(color(value), HET_DOSAGE) },
            { color: color(value) },
          ]
        : undefined,
      besides: absent.flatMap(e => e.color ?? []),
    },
  )
  const rows = derived && !derived.summarize ? derived.entries : []
  return {
    kind: 'categorical',
    id: 'recordField',
    title: keyTitle(inputs, field.field),
    entries: [
      ...rows,
      ...(shaded && rows.length > 0 ? [entry(DOSAGE_NOTE)] : []),
      ...absent,
    ],
  }
}

// The cell-coloring scale for the resolved `encoding.color`: the phasing rule
// for the phase-set preset, a record field's values (the SV classes and the
// impact tiers among them), or the genotype key — which is also where a plain
// CSS color lands, since "every alt cell is that color" is a genotype key with
// one alt hue. A jexl callback's output, or the colors an identity field
// holds, can't be enumerated into swatches, so either keys only the colors an
// identity scale names, else nothing.
function getCellColorScale(
  encoding: ColorEncoding | undefined,
  inputs: VariantLegendInputs,
  held: HeldSlots | undefined,
): CategoricalScale | undefined {
  const cellField = cellHueField(encoding)
  if (cellField === PHASE_SET_FIELD) {
    return {
      kind: 'categorical',
      id: 'phaseSet',
      title: keyTitle(inputs, 'Phase set'),
      // No row for the phase-set hues: a PS id is an arbitrary per-sample
      // integer with unbounded cardinality in a viewport, so there is no one
      // color to key. A swatchless row among the rows read as one that had
      // lost its swatch, and a strip of sample hues as five things to decode;
      // the rule sits under the title instead.
      note: 'Alt cells of one phase set share a color',
      entries: [
        entry('Reference', REFERENCE_COLOR),
        ...(inputs.hasAltWithoutPhaseSet
          ? [entry('Alt allele, no phase set', ALT_HUE)]
          : []),
        ...secondaryAltEntries(inputs.secondaryAlts, ', no phase set'),
        ...(inputs.hasUnphased ? [entry('Unphased', UNPHASED_COLOR)] : []),
        ...(inputs.hasNoCall ? [entry('No call', NO_CALL_COLOR)] : []),
      ],
    }
  }
  const recordField = recordHueField(encoding, held)
  if (recordField) {
    return recordFieldScale(recordField, inputs)
  }
  if (
    inputs.identityField !== undefined ||
    (typeof encoding === 'string' && isJexl(encoding))
  ) {
    const named = inputs.identityEntries ?? []
    return named.length > 0
      ? {
          kind: 'categorical',
          id: 'identity',
          title: keyTitle(inputs, 'Color'),
          entries: [...named, ...fieldAbsentDataEntries(inputs)],
        }
      : undefined
  }
  return {
    kind: 'categorical',
    id: 'genotypes',
    title: keyTitle(inputs, 'Genotypes'),
    entries: getGenotypeEntries(
      inputs,
      typeof encoding === 'string' ? encoding : undefined,
    ),
  }
}

/**
 * The display's own color scales, each a section of the key the reader can
 * close on its own: the genotype/cell coloring.
 */
export function getVariantColorScales({
  color,
  colorSlots,
  ramp,
  ...inputs
}: VariantLegendInputs & {
  // The alt cells' hue as the display resolved its `encoding.color`; undefined
  // for the genotype colors.
  color: ColorEncoding | undefined
  // The slots an ordinal `encoding.color` deals its values into
  // (`heldColorSlots`).
  colorSlots?: HeldSlots
  // The ramp a numeric field paints along (`CellHue.ramp`).
  ramp?: ValueRamp
}): ColorScale[] {
  const field = cellHueField(color)
  if (ramp && field !== undefined) {
    const absent = [
      ...(dosageShaded(inputs) ? [entry(DOSAGE_NOTE)] : []),
      ...fieldAbsentDataEntries(inputs),
    ]
    const absentScale: ColorScale[] =
      absent.length > 0
        ? [{ kind: 'categorical', id: 'recordFieldAbsent', entries: absent }]
        : []
    return [
      ...ramp.keyScales(
        'recordField',
        keyTitle(inputs, field),
        inputs.rampNames,
      ),
      ...absentScale,
    ]
  }
  // Phase-set coloring exists only on the phased path — the allele-count cell
  // loop never reads PS — so outside phased mode the cells are genotype-colored
  // and the legend has to say that instead of describing a scheme that isn't on
  // screen. Resolved here rather than by forbidding the combination, since
  // rowsField can change after the color is chosen.
  const cellScale = getCellColorScale(
    field === PHASE_SET_FIELD && inputs.rowsField !== 'haplotype'
      ? undefined
      : color,
    inputs,
    colorSlots,
  )
  return cellScale ? [cellScale] : []
}

/**
 * What a variant display keys of its data: the records band's SV classes,
 * then, while `cellColorKeyed`, the cell coloring (`getVariantColorScales`)
 * over `cells`, read only then, titled and named by the `encoding.color`
 * object as written. The display lists its row color key after them, and a
 * tables export ships the same scales.
 */
export function variantDataColorScales({
  recordsColorScales,
  cellColorKeyed,
  drawsGenotypeRows,
  colorSetting,
  cells,
}: {
  recordsColorScales: readonly ColorScale[]
  cellColorKeyed: boolean
  drawsGenotypeRows: boolean
  colorSetting: ColorSetting
  cells: () => Omit<
    Parameters<typeof getVariantColorScales>[0],
    | 'recordsAlone'
    | 'colorTitle'
    | 'identityEntries'
    | 'identityField'
    | 'rampNames'
  >
}): ColorScale[] {
  return [
    ...recordsColorScales,
    ...(cellColorKeyed
      ? getVariantColorScales({
          ...cells(),
          recordsAlone: !drawsGenotypeRows,
          colorTitle: withPreset(colorSetting, FEATURE_FIELD_PRESETS).legend
            .title,
          identityEntries: identityKeyEntries(colorSetting),
          identityField: identityFieldOf(colorSetting),
          rampNames: colorSetting.scale.names,
        })
      : []),
  ]
}
