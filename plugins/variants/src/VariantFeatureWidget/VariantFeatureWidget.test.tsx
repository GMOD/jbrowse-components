import PluginManager from '@jbrowse/core/PluginManager'
import {
  ConfigurationSchema,
  FormatDetailsConfigSchemaFactory,
} from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { types } from '@jbrowse/mobx-state-tree'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render } from '@testing-library/react'

import VariantFeatureDetails from './VariantFeatureWidget.tsx'
import { stateModelFactory } from './stateModelFactory.ts'

import type { Descriptions, VCFFeatureSerialized } from './types.ts'

function renderWidget(
  featureData: VCFFeatureSerialized,
  descriptions?: Descriptions,
  formatFeature?: string,
) {
  const pluginManager = new PluginManager([])
  const Session = types.model({
    rpcManager: types.optional(types.frozen(), {}),
    configuration: ConfigurationSchema('test', {
      formatDetails: FormatDetailsConfigSchemaFactory(),
    }),
    widget: stateModelFactory(pluginManager),
  })
  const model = Session.create(
    {
      configuration: { formatDetails: { feature: formatFeature } },
      widget: { type: 'VariantFeatureWidget', descriptions },
    },
    { pluginManager },
  )
  model.widget.setFeatureData(featureData)
  return {
    ...render(
      <ThemeProvider theme={createJBrowseTheme()}>
        <VariantFeatureDetails model={model.widget} />
      </ThemeProvider>,
    ),
    widget: model.widget,
  }
}

test('renders with just the required model elements', () => {
  const { container } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    name: 'rs123',
    REF: 'A',
    ALT: ['<TRA>'],
    QUAL: 10.4,
    INFO: {
      MQ: [5],
    },
  })
  expect(container).toMatchSnapshot()
})

test('pairs each symbolic ALT with its own SVLEN', () => {
  const { container } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    REF: 'A',
    ALT: ['<DEL>', '<DUP>'],
    INFO: {
      SVLEN: [-100, 200],
    },
  })
  expect(container.textContent).toContain('<DEL> (100bp)')
  expect(container.textContent).toContain('<DUP> (200bp)')
})

test('shows the span for an SVLEN the header did not declare Integer', () => {
  // parseInfo only coerces to Number when the header gives Type=Integer/Float,
  // so an undeclared SVLEN arrives as strings, and '.' as undefined
  const { container } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    REF: 'A',
    ALT: ['<DEL>', '<DUP>'],
    INFO: {
      SVLEN: ['-100', undefined],
    },
  })
  expect(container.textContent).toContain('<DEL> (100bp)')
  expect(container.textContent).toContain('<DUP>')
  expect(container.textContent).not.toContain('<DUP> (')
})

test("pairs each tandem repeat ALT with its own runs' length, not the reference's SVLEN", () => {
  const { container } = renderWidget({
    uniqueId: 'kiv2',
    refName: 'chr6',
    start: 160616002,
    end: 160616032,
    REF: 'A',
    ALT: ['<CNV:TR>', '<CNV:TR>'],
    INFO: {
      SVLEN: [30, 30],
      RN: [1, 1],
      RUS: ['ACGTACGTAC', 'ACGTACGTAC'],
      RUC: [2, 9],
      RB: [20, 90],
    },
  })
  expect(container.textContent).toContain('<CNV:TR> (20bp)')
  expect(container.textContent).toContain('<CNV:TR> (90bp)')
  expect(container.textContent).not.toContain('(30bp)')
})

test('shows the mate breakpoint, not a span, for a translocation', () => {
  const { container } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    REF: 'A',
    ALT: ['<TRA>'],
    INFO: {
      CHR2: ['ctgB'],
      END: [790000000],
      SVLEN: [790000000],
    },
  })
  expect(container.textContent).toContain('<TRA> (ctgB:790,000,000)')
  expect(container.textContent).not.toContain('790Mbp')
})

test("a sequence-resolved insertion's raw ALT is cut like any long value", () => {
  const alt = `A${'C'.repeat(3000)}`
  const { container, getByText } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    REF: 'A',
    ALT: [alt],
  })
  fireEvent.click(getByText('Show raw ALT'))
  expect(container.textContent).toContain(alt.slice(0, 2000))
  expect(container.textContent).not.toContain(alt)
  expect(getByText('Copy')).toBeTruthy()
})

test('lists each distinct breakend endpoint once, skipping mate-less ALTs', async () => {
  const { findByText, container } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    type: 'breakend',
    REF: 'A',
    // two ALTs pointing at the same mate, a mate-less single breakend, and a
    // plain allele from the same multiallelic record
    ALT: ['A[ctgB:100[', ']ctgB:100]A', '.A', 'AT'],
  })
  await findByText('ctgB:100')
  expect(container.querySelectorAll('li')).toHaveLength(1)
})

test('a breakend in a multiallelic record still gets the breakend panel', async () => {
  const { findByText } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    // multiallelic records carry the comma-joined SO terms of every ALT
    type: 'breakend,deletion',
    REF: 'A',
    ALT: ['A[ctgB:100[', '<DEL>'],
  })
  await findByText('ctgB:100')
})

test('clicking the next variant resets the previous one local UI state', async () => {
  // the widget instance is reused per track, so the details subtree has to be
  // keyed by feature or state like the ALT toggle (and the sample grid's
  // filters) carries over to a variant it was never set on
  const longAllele = { REF: 'ACGTACGTACGTA', ALT: ['TGCATGCATGCAT'] }
  const { findByText, getByText, widget } = renderWidget({
    uniqueId: 'variantA',
    refName: 'ctgA',
    start: 176,
    end: 189,
    ...longAllele,
  })
  fireEvent.click(getByText('Show raw ALT'))
  await findByText('Show simplified ALT')

  widget.setFeatureData({
    uniqueId: 'variantB',
    refName: 'ctgA',
    start: 300,
    end: 313,
    ...longAllele,
  })
  await findByText('Show raw ALT')
})

test('a STAR-Fusion call links to its other breakpoint', async () => {
  const { findByText } = renderWidget({
    uniqueId: 'fusion',
    refName: 'chr9',
    start: 131_199_014,
    end: 131_199_015,
    type: 'fusion',
    mate: { refName: 'chr22', start: 16_808_082, end: 16_808_083 },
  } as VCFFeatureSerialized)
  const link = await findByText('Open in linear view')
  expect(link.closest('li')!.textContent).toContain('chr22:16,808,083')
})

test('a breakend whose ALTs name no mate offers no navigation', async () => {
  const { container, findByText } = renderWidget({
    uniqueId: 'hello',
    refName: 'ctgA',
    start: 176,
    end: 177,
    type: 'breakend',
    REF: 'A',
    // the symbolic-mate form: parseBreakend answers it with a '<DEL>:1'
    // placeholder, which names no contig
    ALT: ['A<DEL>'],
  })
  await findByText('ALT')
  expect(container.textContent).not.toContain('Breakends')
  expect(container.querySelectorAll('li')).toHaveLength(0)
})

// The widget is a singleton the drawer reuses, and its body is keyed on
// featureKey to reset the sample grid -- so the swap cue has to be mounted
// outside that key, or it remounts along with the body and never plays.
test('swapping to another variant washes the panel', () => {
  const { queryByTestId, widget } = renderWidget({
    uniqueId: 'one',
    refName: 'ctgA',
    start: 176,
    end: 177,
    REF: 'A',
    ALT: ['T'],
  })
  expect(queryByTestId('feature-details-wash')).toBeNull()

  act(() => {
    widget.setFeatureData({
      uniqueId: 'two',
      refName: 'ctgA',
      start: 300,
      end: 301,
      REF: 'C',
      ALT: ['G'],
    })
  })
  expect(queryByTestId('feature-details-wash')).toBeTruthy()
})

test('draws a <CNV:TR> record as a tandem repeat panel', async () => {
  const { findByTestId, getByText } = renderWidget({
    uniqueId: 'kiv2',
    refName: 'chr6',
    start: 160616002,
    end: 160616003,
    name: 'KIV-2',
    REF: 'A',
    ALT: ['<CNV:TR>'],
    INFO: {
      SVLEN: [30],
      RN: [1],
      RUS: ['ACGTACGTAC'],
      RUC: [3],
      RB: [30],
    },
    samples: { HG00128: { GT: ['1|0'] } },
  })
  await findByTestId('tandem-repeat-view')
  expect(getByText('Tandem repeat')).toBeTruthy()
  expect(getByText('HG00128#1')).toBeTruthy()
  expect(getByText('HG00128#2')).toBeTruthy()
})

test('the reference allele line is painted over the bars, under the readouts', async () => {
  const { findByTestId, getAllByTestId } = renderWidget({
    uniqueId: 'kiv2-reference',
    refName: 'chr6',
    start: 160616002,
    end: 160616022,
    REF: 'A',
    ALT: ['<CNV:TR>'],
    INFO: { SVLEN: [30], RN: [1], RUS: ['ACGTACGTAC'], RUC: [3], RB: [30] },
    samples: { HG00128: { GT: ['1|0'] } },
  })
  const plot = await findByTestId('tandem-repeat-view')
  const reference = plot.querySelector(
    '[data-testid="tandem-repeat-reference"]',
  )!
  const rows = getAllByTestId('tandem-repeat-row')
  const readouts = getAllByTestId('tandem-repeat-readout')
  expect(readouts).toHaveLength(rows.length)
  // SVG paints in document order: the line follows every row's bars and
  // precedes every readout
  const follows = (a: Element, b: Element) =>
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
  expect(rows.every(row => follows(row, reference))).toBe(true)
  expect(readouts.every(text => follows(reference, text))).toBe(true)
})

test('a <CNV:TR> record with RUNAME labels its units by name', async () => {
  const { findByText, getAllByTestId, queryByText } = renderWidget({
    uniqueId: 'kiv2-named',
    refName: 'chr6',
    start: 160616002,
    end: 160616003,
    REF: 'A',
    ALT: ['<CNV:TR>'],
    INFO: {
      SVLEN: [30],
      RN: [2],
      RUS: ['ACGTTCGTAC', 'ACGTACGTAC'],
      RUNAME: ['KIV-2B', 'KIV-2A'],
      RUC: [1, 2],
      RB: [10, 20],
    },
    samples: { HG00128: { GT: ['1'] } },
  })
  await findByText('KIV-2A · 10 bp')
  expect(queryByText('KIV-2B · 10 bp')).toBeTruthy()
  expect(queryByText(/unit \d/)).toBeNull()
  const titles = [
    ...getAllByTestId('tandem-repeat-row')[0]!.querySelectorAll('title'),
  ].map(t => t.textContent)
  expect(titles).toEqual([
    'HG00128: copy 1 of 3, KIV-2B, 10 bp',
    'HG00128: copy 2 of 3, KIV-2A, 10 bp',
    'HG00128: copy 3 of 3, KIV-2A, 10 bp',
  ])
})

test('a copy number record stating no repeat gets no tandem repeat panel', () => {
  const { queryByText } = renderWidget({
    uniqueId: 'cnv',
    refName: 'chr6',
    start: 100,
    end: 5100,
    REF: 'A',
    ALT: ['<CNV>'],
    INFO: { SVLEN: [5000] },
  })
  expect(queryByText('Tandem repeat')).toBeNull()
})

const cohort = Object.fromEntries(
  Array.from({ length: 40 }, (_, i) => [
    `S${i}`,
    { GT: [i < 10 ? '1|1' : '0|0'] },
  ]),
)

const cohortRecord = {
  uniqueId: 'cohort',
  refName: 'chr6',
  start: 160616002,
  end: 160616003,
  name: 'KIV-2',
  REF: 'A',
  ALT: ['<CNV:TR>'],
  INFO: {
    SVLEN: [30],
    RN: [1],
    RUS: ['ACGTACGTAC'],
    RUC: [3],
    RB: [30],
  },
  samples: cohort,
}

test('a cohort opens on one row per allele, not per sample', async () => {
  const { findByText, queryByText } = renderWidget(cohortRecord)
  await findByText('REF · 75%')
  expect(queryByText('ALT 1 · 25%')).toBeTruthy()
  expect(queryByText('S0#1')).toBeNull()
})

test('clicking an allele row narrows the Samples card to its carriers', async () => {
  const { findByText, getAllByTestId, getByText } = renderWidget(cohortRecord)
  await findByText('ALT 1 · 25%')
  const row = getAllByTestId('tandem-repeat-row').find(r =>
    r.textContent.startsWith('ALT 1 ·'),
  )!
  fireEvent.click(row)
  expect(getByText(/Samples \(10 of 40\) carrying ALT 1/)).toBeTruthy()
  fireEvent.click(row)
  expect(getByText('Samples (40)')).toBeTruthy()
})

test('a cohort by haplotype draws every row, squashed and unlabelled', async () => {
  const { findByText, getAllByTestId, getByText, queryByText } =
    renderWidget(cohortRecord)
  fireEvent.click(await findByText('By haplotype'))
  expect(getAllByTestId('tandem-repeat-row')).toHaveLength(80)
  expect(
    getByText(/80 haplotypes, longest first, too many to label/),
  ).toBeTruthy()
  expect(queryByText('S0#1')).toBeNull()
  expect(
    getAllByTestId('tandem-repeat-row')[0]!.querySelector('title')?.textContent,
  ).toMatch(/^S0#1, [\d.]+ (bp|kb)\b.*: /)
})

test('a record with no ID does not repeat its locus in the panel header', async () => {
  const { findByTestId, getByText } = renderWidget({
    ...cohortRecord,
    uniqueId: 'anonymous',
    name: undefined,
    samples: { S1: { GT: ['1'] } },
  })
  await findByTestId('tandem-repeat-view')
  expect(
    getByText(
      (_, el) =>
        el?.tagName === 'P' &&
        el.textContent === 'chr6:160,616,004-160,616,033 · 1 haplotype',
    ),
  ).toBeTruthy()
})

test('a record with more units than colors notes the ones that share', async () => {
  const units = Array.from({ length: 12 }, (_, i) => 'A'.repeat(i + 3))
  const { findByText } = renderWidget({
    ...cohortRecord,
    uniqueId: 'many-units',
    ALT: ['<CNV:TR>'],
    INFO: {
      SVLEN: [30],
      RN: [12],
      RUS: units,
      RUC: units.map(() => 2),
      RB: units.map(u => u.length * 2),
    },
    samples: { S1: { GT: ['1'] } },
  })
  await findByText('2 more units share these colors')
})

const annotated = {
  uniqueId: 'annotated',
  refName: 'ctgA',
  start: 176,
  end: 177,
  REF: 'C',
  ALT: ['T'],
  INFO: { ANN: ['T|stop_gained|HIGH|G1|TX1'] },
}

test('the ANN panel replaces the raw pipe-delimited attribute', async () => {
  const { findByText, queryByText } = renderWidget(annotated, {
    INFO: {
      ANN: {
        Description:
          "Functional annotations: 'Allele | Annotation | Annotation_Impact | Gene_Name | Feature_ID'",
      },
    },
  })
  await findByText('stop_gained · HIGH · G1 · TX1')
  expect(queryByText('T|stop_gained|HIGH|G1|TX1')).toBeNull()
})

test('ANN without header column names stays in the raw attributes', () => {
  const { getByText, queryByText } = renderWidget(annotated)
  expect(getByText('T|stop_gained|HIGH|G1|TX1')).toBeTruthy()
  expect(queryByText('Variant ANN field')).toBeNull()
})

test("the ALT and FILTER names keep the column's description beside the header's ALT and FILTER maps", () => {
  const { getByText } = renderWidget(
    {
      uniqueId: 'described',
      refName: 'ctgA',
      start: 176,
      end: 177,
      REF: 'C',
      ALT: ['T'],
      FILTER: ['PASS'],
      INFO: { DP: [10] },
    },
    {
      ALT: { DEL: { Description: 'Deletion' } },
      FILTER: { PASS: { Description: 'All filters passed' } },
      INFO: { DP: { Description: 'Read depth' } },
    },
  )
  expect(getByText('ALT').getAttribute('aria-label')).toMatch(
    /^alternate base\(s\)/,
  )
  expect(getByText('FILTER').getAttribute('aria-label')).toMatch(
    /^filter status/,
  )
  expect(getByText('INFO.DP').getAttribute('aria-label')).toBe('Read depth')
})

test('a formatDetails callback hiding ALT and type leaves the panels computed from the record', async () => {
  const { findByText, queryByText } = renderWidget(
    {
      uniqueId: 'hidden',
      refName: 'ctgA',
      start: 176,
      end: 177,
      type: 'breakend',
      REF: 'A',
      ALT: ['A[ctgB:100['],
    },
    undefined,
    'jexl:{ALT:null,type:null}',
  )
  await findByText('ctgB:100')
  expect(queryByText('ALT')).toBeNull()
})
