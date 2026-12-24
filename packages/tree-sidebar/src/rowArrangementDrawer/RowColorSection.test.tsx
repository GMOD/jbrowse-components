import { ConfigurationSchema } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui/theme'
import { rowsConfigSchema } from '@jbrowse/display-kit/rowsConfigSchema'
import { types } from '@jbrowse/mobx-state-tree'
import { ThemeProvider } from '@mui/material'
import { fireEvent, render, screen, within } from '@testing-library/react'

import { TreeSidebarMixin } from '../TreeSidebarMixin.ts'
import RowColorSection from './RowColorSection.tsx'

const configSchema = ConfigurationSchema('ColorSectionTestDisplay', {
  rows: rowsConfigSchema,
})

const ROWS = [
  { name: 'a', group: 'g1' },
  { name: 'b', group: 'g2' },
  { name: 'c', group: 'g1' },
  { name: 'd', group: 'g3' },
]

function setup(
  rows: Record<string, unknown>,
  {
    sharesPanel = false,
    rowColorPaintsMarks = true,
    rows: testRows = ROWS,
  } = {},
) {
  const display = types
    .compose(
      'ColorSectionTestDisplay',
      TreeSidebarMixin(),
      types.model({
        id: types.identifier,
        type: types.literal('ColorSectionTestDisplay'),
        configuration: configSchema,
      }),
    )
    .views(() => ({
      get discoveredRows() {
        return testRows
      },
      get sharesPanel() {
        return sharesPanel
      },
      get rowColorPaintsMarks() {
        return rowColorPaintsMarks
      },
    }))
    .actions(() => ({
      setScrollTop() {},
      clearHoveredFeature() {},
    }))
    .create({
      id: 'd',
      type: 'ColorSectionTestDisplay',
      configuration: { rows },
    })
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <RowColorSection display={display} />
    </ThemeProvider>,
  )
  return display
}

function valueNames() {
  return within(screen.getByTestId('row-color-values'))
    .getAllByRole('button')
    .map(button => button.getAttribute('aria-label'))
}

test("a value's Automatic removes its own color, moving and recoloring no other value", () => {
  const display = setup({
    color: { field: 'group', colors: { g2: '#abcdef' } },
  })
  const before = new Map(display.dealtValueColors)
  expect(valueNames()).toEqual(['Color of g1', 'Color of g2', 'Color of g3'])
  fireEvent.click(screen.getByRole('button', { name: 'Color of g2' }))
  fireEvent.click(screen.getByRole('button', { name: 'Automatic' }))
  expect(display.rowColorChannel.colors).toEqual({})
  expect(valueNames()).toEqual(['Color of g1', 'Color of g2', 'Color of g3'])
  expect(display.dealtValueColors.get('g1')).toBe(before.get('g1'))
  expect(display.dealtValueColors.get('g3')).toBe(before.get('g3'))
})

test("a value the config's scale colors offers no Automatic until picked over", () => {
  const display = setup({
    color: { field: 'group', scale: { domain: ['g2'], range: ['#abcdef'] } },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Color of g2' }))
  expect(screen.queryByRole('button', { name: 'Automatic' })).toBeNull()
  expect(display.dealtValueColors.get('g2')).toBe('#abcdef')
})

test('the value line names each value once, with no counts and no hand-picked line', () => {
  setup({ color: 'group', colors: { a: '#ff0000' } })
  expect(
    within(screen.getByTestId('row-color-values')).getByText('g1'),
  ).toBeTruthy()
  expect(valueNames()).toEqual(['Color of g1', 'Color of g2', 'Color of g3'])
  expect(screen.queryByText(/row/)).toBeNull()
  expect(screen.queryByText(/hand-picked/i)).toBeNull()
})

function choices() {
  fireEvent.mouseDown(screen.getByRole('combobox'))
  return screen.getAllByRole('option').map(option => option.textContent)
}

test('the row-noun choice is offered wherever the rows share one panel, a plot color painting or not', () => {
  setup({}, { sharesPanel: true, rowColorPaintsMarks: false })
  expect(choices()).toEqual(['None', 'Group', 'Row'])
})

test('the row-noun choice is not offered where each row has its own panel', () => {
  setup({})
  expect(choices()).toEqual(['None', 'Group'])
})

test('the value swatches are bars where the row color only marks the label', () => {
  setup({ color: 'group' }, { rowColorPaintsMarks: false })
  expect(
    screen.getByRole('button', { name: 'Color of g1' }).dataset.shape,
  ).toBe('bar')
})

test('a near-unique field lists its first values and counts the rest', () => {
  const rows = Array.from({ length: 130 }, (_, i) => ({
    name: `r${i}`,
    group: `g${i}`,
  }))
  setup({ color: 'group' }, { rows })
  expect(valueNames()).toHaveLength(100)
  expect(screen.getByText('and 30 more')).toBeTruthy()
})
