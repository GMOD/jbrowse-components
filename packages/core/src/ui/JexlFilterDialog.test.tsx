import '@testing-library/jest-dom'

import { Suspense } from 'react'

import { types } from '@jbrowse/mobx-state-tree'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { ConfigurationSchema, expressionList } from '../configuration/index.ts'
import { predicatesOf } from '../util/fieldPredicate.ts'
import createJexlInstance from '../util/jexl.ts'
import { configuredJexlFilters } from '../util/jexlFilters.ts'
import JexlFilterDialog from './JexlFilterDialog.tsx'

import type { JexlFilterField } from './JexlFilterDialog.tsx'

const STORED = [
  "jexl:feature.QUAL>=25&&feature.FILTER=='PASS'",
  'jexl:feature.INFO.AC / feature.INFO.AN > 0.1',
]

const FIELDS: JexlFilterField[] = [
  { label: 'QUAL', path: ['QUAL'], type: 'number', group: 'Columns' },
  {
    label: 'FILTER',
    path: ['FILTER'],
    type: 'text',
    group: 'Columns',
    values: ['PASS', 'q10'],
  },
  { label: 'maf', call: 'maf', type: 'number', group: 'Computed' },
]

// a display whose config `filter` list takes expressions, beside a field test
// the dialog has to leave alone
const PredicateSchema = ConfigurationSchema('TestPredicate', {
  field: { type: 'featureField', defaultValue: '' },
  equal: { type: 'maybeBoolean' },
})

function setup(
  fields: JexlFilterField[] | Promise<JexlFilterField[]> = FIELDS,
  metadata?: Promise<unknown>,
) {
  const track = types
    .model('Track', {
      configuration: ConfigurationSchema(
        'TestTrack',
        { name: { type: 'string', defaultValue: '' } },
        { explicitIdentifier: 'trackId' },
      ),
      display: types.model('Display', {
        configuration: ConfigurationSchema('TestDisplay', {
          filter: expressionList(types.array(PredicateSchema)),
        }),
      }),
    })
    .create(
      {
        configuration: { trackId: 't1', name: 'Variants' },
        display: {
          configuration: {
            filter: [
              { field: 'geneLike', equal: true },
              ...STORED.map(field => ({ field, equal: true })),
            ],
          },
        },
      },
      { pluginManager: { jexl: createJexlInstance() } },
    )
  const written = () => configuredJexlFilters(track.display)
  const handleClose = jest.fn()
  render(
    <Suspense fallback={null}>
      <JexlFilterDialog
        model={track.display}
        handleClose={handleClose}
        fields={fields}
        metadata={metadata}
      />
    </Suspense>,
  )
  return { written, handleClose, track }
}

const apply = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Apply' }))
}

const textBox = () =>
  screen.getByTestId<HTMLTextAreaElement>('jexl-filter-text')

function pickField(label: string) {
  const picker = screen.getByLabelText('Insert field…')
  fireEvent.change(picker, { target: { value: label } })
  fireEvent.click(screen.getByRole('option', { name: new RegExp(label) }))
}

test('shows every line without the prefix and writes it back unchanged', () => {
  const { written, handleClose } = setup()
  expect(screen.getByText('Filter Variants')).toBeInTheDocument()
  expect(textBox().value).toBe(
    STORED.map(line => line.slice('jexl:'.length)).join('\n'),
  )
  apply()
  expect(written()).toEqual(STORED)
  expect(handleClose).toHaveBeenCalled()
})

test("apply rewrites the expressions and keeps the list's field tests", () => {
  const { track } = setup()
  fireEvent.change(textBox(), { target: { value: 'feature.QUAL > 5' } })
  apply()
  expect(predicatesOf(track.display.configuration.filter)).toEqual([
    { field: 'geneLike', equal: true },
    { field: 'jexl:feature.QUAL > 5', equal: true },
  ])
})

test('a line that does not compile names its line and blocks Apply', () => {
  const { written } = setup()
  fireEvent.change(textBox(), {
    target: { value: 'feature.QUAL > 5\nfeature.QUAL >' },
  })
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled()
  expect(screen.getByText(/^Line 2: .*\(column 15\)$/)).toBeInTheDocument()
  fireEvent.change(textBox(), { target: { value: 'feature.QUAL > 5\n\n' } })
  apply()
  expect(written()).toEqual(['jexl:feature.QUAL > 5'])
})

test('a misspelt function blocks Apply and names the one meant', () => {
  setup()
  fireEvent.change(textBox(), {
    target: { value: "startWith(feature.REF, 'A')" },
  })
  expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled()
  expect(
    screen.getByText(
      /^Line 1: no function startWith; did you mean .*startsWith/,
    ),
  ).toBeInTheDocument()
})

test('a value the field never takes warns without blocking Apply', () => {
  const { written } = setup()
  fireEvent.change(textBox(), {
    target: { value: "feature.QUAL > 5\nfeature.FILTER == 'PAS'" },
  })
  expect(
    screen.getByText(/^Line 2: 'PAS' is not one of the values/),
  ).toBeInTheDocument()
  apply()
  expect(written()).toEqual([
    'jexl:feature.QUAL > 5',
    "jexl:feature.FILTER == 'PAS'",
  ])
})

test('a picked field is written at the cursor', () => {
  setup()
  fireEvent.change(textBox(), { target: { value: ' > 0.01' } })
  textBox().setSelectionRange(0, 0)
  pickField('maf')
  expect(textBox().value).toBe('maf(feature) > 0.01')
})

test('the picker lists known values and replaces a selection', () => {
  setup()
  fireEvent.change(textBox(), { target: { value: "X == 'PASS'" } })
  textBox().setSelectionRange(0, 1)
  pickField('FILTER')
  expect(screen.queryByRole('listbox')).not.toBeInTheDocument()
  expect(textBox().value).toBe("feature.FILTER == 'PASS'")
  fireEvent.change(screen.getByLabelText('Insert field…'), {
    target: { value: 'FILTER' },
  })
  expect(screen.getByText('one of PASS, q10')).toBeInTheDocument()
})

test('waits for fields supplied as a promise', async () => {
  await act(async () => {
    setup(Promise.resolve(FIELDS))
  })
  expect(textBox()).toBeInTheDocument()
})

test('the picker lists the columns the adapter describes', async () => {
  await act(async () => {
    setup(FIELDS, Promise.resolve({ AF: 'Allele Frequency' }))
  })
  fireEvent.change(screen.getByLabelText('Insert field…'), {
    target: { value: 'A' },
  })
  expect(screen.getByText('Allele Frequency')).toBeInTheDocument()
})
