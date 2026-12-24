import '@testing-library/jest-dom'

import { liftPlot, plotOf, plotWrites } from '@jbrowse/core/configuration'
import { createJBrowseTheme } from '@jbrowse/core/ui'
import { ThemeProvider } from '@mui/material'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import { configSchemaFactory as multiRowConfigSchemaFactory } from '../../LinearMultiRowFeatureDisplay/configSchema.ts'
import { configSchemaFactory } from '../configSchema.ts'
import { markPlotSettingsOf } from '../markPlot.ts'
import { STEP_PRESETS } from '../plotEdit.ts'
import MarkPlotDialog from './MarkPlotDialog.tsx'

import type { MarkPlot } from '../markPlot.ts'
import type { MarkPlotDialogModel } from './MarkPlotDialog.tsx'

const schema = configSchemaFactory()

// What applying the draft writes: the settings it moves, as `applyPlot` does.
function setup(plot: MarkPlot = {}, displaySchema = schema) {
  const written = jest.fn()
  const openPlotDialog = jest.fn()
  const handleClose = jest.fn()
  const conf = displaySchema.create({ displayId: 'declared', ...plot })
  const model: MarkPlotDialogModel = {
    plot,
    plotFields: { numeric: ['score'], categorical: ['strand'] },
    joinedPlotFields: { numeric: [], categorical: [] },
    plotScanLocus: 'ctgA:1..20,000',
    liftMarkPlot: draft =>
      markPlotSettingsOf(liftPlot(conf, draft, { whole: true })),
    applyPlot: (draft, options) => {
      written(plotWrites(conf, draft, options))
    },
    openPlotDialog,
  }
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <MarkPlotDialog model={model} handleClose={handleClose} />
    </ThemeProvider>,
  )
  return {
    written,
    // an expected bag as applying writes it, lifted, so a default it spells
    // out writes nothing
    writes: (bag: MarkPlot) => plotWrites(conf, bag),
    openPlotDialog,
    handleClose,
    apply: () => screen.getByRole('button', { name: 'Apply' }),
    channel: (name: string) => screen.getByTestId(`channel-${name}`),
  }
}

const BAR: MarkPlot = { marks: [{ mark: 'bar', encoding: { y: 'score' } }] }

it('lists the marks in paint order with what each reads', () => {
  setup({
    marks: [
      { mark: 'bar', encoding: { y: 'score' } },
      { mark: 'rect', encoding: { color: { value: 'red' } } },
    ],
  })
  expect(screen.getByTestId('mark-row-0').textContent).toContain(
    'bar · y score',
  )
  expect(screen.getByTestId('mark-row-1').textContent).toContain(
    'rect · color red',
  )
})

it('offers only the channels the selected mark type reads', () => {
  setup({ marks: [{ mark: 'rect' }] })
  expect(screen.queryByTestId('channel-y')).toBeNull()
  expect(screen.getByTestId('channel-color')).toBeTruthy()
})

it('writes a channel through, inferring the scale a field implies', () => {
  const { channel, apply, written, writes } = setup(BAR)
  fireEvent.change(channel('color'), { target: { value: 'strand' } })
  fireEvent.click(apply())
  expect(written).toHaveBeenCalledWith(
    writes({
      marks: [
        {
          mark: 'bar',
          encoding: {
            y: 'score',
            color: { field: 'strand', scale: { type: 'ordinal' } },
          },
        },
      ],
    }),
  )
})

it('adds a mark and says at once what it still needs', () => {
  setup({ marks: [] })
  fireEvent.click(screen.getByText('Add mark'))
  expect(screen.getByTestId('mark-row-0')).toBeTruthy()
  expect(screen.getByTestId('mark-row-0-error')).toBeTruthy()
})

it('removes and reorders, since the list order is the paint order', () => {
  const { apply, written } = setup({
    marks: [{ mark: 'bar', encoding: { y: 'a' } }, { mark: 'rect' }],
  })
  fireEvent.click(screen.getByLabelText('move mark 2 up'))
  fireEvent.click(apply())
  expect(written.mock.calls[0]![0].marks[0]).toEqual({
    mark: 'rect',
  })
})

it('keeps the selected mark selected when a row above it is removed', () => {
  setup({
    marks: [
      { mark: 'bar', encoding: { y: 'a' } },
      { mark: 'point', encoding: { y: 'a' } },
      { mark: 'rect' },
    ],
  })
  fireEvent.click(screen.getByTestId('mark-row-1'))
  fireEvent.click(screen.getByLabelText('remove mark 1'))
  expect(screen.getByTestId('mark-type')).toHaveValue('point')
})

it("lists what a mark's own filter keeps, and removes an entry", () => {
  const { apply, written } = setup({
    marks: [
      {
        encoding: { y: 'score' },
        filter: [
          { field: 'ld_role', noneOf: ['index'] },
          'jexl:feature.score > 5',
        ],
      },
    ],
  })
  const shown = screen.getByTestId('mark-filter')
  expect(shown).toHaveTextContent('ld_role is none of index')
  expect(shown).toHaveTextContent('jexl:feature.score > 5')
  fireEvent.click(screen.getByLabelText('remove filter 1'))
  expect(shown).not.toHaveTextContent('ld_role')
  fireEvent.click(screen.getByLabelText('remove filter 1'))
  expect(screen.queryByTestId('mark-filter')).toBeNull()
  fireEvent.click(apply())
  expect(written.mock.calls[0]![0].marks).toEqual([
    { encoding: { y: 'score' } },
  ])
})

it('says what is wrong with a filter entry under it, and once', () => {
  setup({
    marks: [
      {
        encoding: { y: 'score' },
        filter: [{ field: 'type', equal: 'a', oneOf: ['b'] }],
      },
    ],
  })
  expect(screen.getByTestId('mark-filter')).toHaveTextContent(/both/)
  expect(screen.getAllByText(/both/)).toHaveLength(1)
})

it('takes a fractional zoom bound', () => {
  const { apply, written } = setup(BAR)
  fireEvent.change(screen.getByTestId('minBpPerPx'), {
    target: { value: '0' },
  })
  expect(screen.getByTestId('minBpPerPx')).toHaveValue('0')
  fireEvent.change(screen.getByTestId('minBpPerPx'), {
    target: { value: '0.5' },
  })
  fireEvent.click(apply())
  expect(written.mock.calls[0]![0].marks[0].minBpPerPx).toBe(0.5)
})

it('says why a mark whose zoom bounds cross never draws', () => {
  setup({ marks: [{ mark: 'rect', minBpPerPx: 100, maxBpPerPx: 50 }] })
  expect(screen.getByText(/never draws/)).toBeInTheDocument()
})

// The form never silently drops a slot: a channel the new type stopped
// reading stays, named, with the rule that says what it costs.
it('keeps a channel a type change stopped reading, and clears it on request', () => {
  const { apply, written, writes } = setup(BAR)
  fireEvent.change(screen.getByTestId('mark-type'), {
    target: { value: 'rect' },
  })
  expect(screen.getByText(/does not read these/)).toBeTruthy()
  fireEvent.click(screen.getByText('Clear'))
  fireEvent.click(apply())
  expect(written).toHaveBeenCalledWith(
    writes({
      marks: [{ mark: 'rect', encoding: {} }],
    }),
  )
})

// A key's labels say more than a field picker and its scale row can, so the
// control shows the declaration rather than offering to rewrite it without the
// members it never displayed.
it('holds a declaration the picker cannot round-trip read-only', () => {
  setup({
    marks: [
      {
        mark: 'link',
        encoding: { x2: { refName: 'chrom2', pos: 'start2' } },
      },
    ],
  })
  expect(screen.getByTestId('channel-x2')).toBeDisabled()
  expect(screen.getByText(/edit as text/)).toBeTruthy()
})

it('hands the draft to the text box unapplied', () => {
  const { channel, openPlotDialog, written } = setup(BAR)
  fireEvent.change(channel('row'), { target: { value: 'hp' } })
  fireEvent.click(screen.getByText('Edit as text...'))
  expect(openPlotDialog).toHaveBeenCalledWith(
    { marks: [{ mark: 'bar', encoding: { y: 'score', row: 'hp' } }] },
    { whole: true },
  )
  expect(written).not.toHaveBeenCalled()
})

it('reports a draft the schema refuses instead of crashing', () => {
  const applyPlot = jest.fn()
  render(
    <ThemeProvider theme={createJBrowseTheme()}>
      <MarkPlotDialog
        model={{
          plot: BAR,
          plotFields: undefined,
          joinedPlotFields: { numeric: [], categorical: [] },
          plotScanLocus: undefined,
          liftMarkPlot: () => {
            throw new Error('refused')
          },
          applyPlot,
          openPlotDialog: jest.fn(),
        }}
        handleClose={jest.fn()}
      />
    </ThemeProvider>,
  )
  expect(screen.getByTestId('mark-plot-error').textContent).toContain('refused')
  const apply = screen.getByRole('button', { name: 'Apply' })
  expect(apply).toBeDisabled()
  fireEvent.click(apply)
  expect(applyPlot).not.toHaveBeenCalled()
})

describe('a color or shape typed into its picker', () => {
  const POINT: MarkPlot = {
    marks: [{ mark: 'point', encoding: { y: 'score' } }],
  }

  it('writes a field the scan did not list as a field, and applies', () => {
    const { channel, apply, written } = setup(POINT)
    fireEvent.change(channel('color'), { target: { value: 'INFO.DP' } })
    fireEvent.change(channel('shape'), { target: { value: 'score' } })
    expect(screen.queryByTestId('mark-plot-error')).toBeNull()
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding).toMatchObject({
      color: { field: 'INFO.DP', scale: { type: 'ordinal' } },
      shape: { field: 'score', scale: { type: 'ordinal' } },
    })
  })

  it('keeps the scale row through a constant typed on the way to a field', () => {
    const { channel, apply, written } = setup({
      marks: [
        {
          mark: 'bar',
          encoding: {
            y: 'score',
            color: {
              field: 'score',
              scale: { type: 'log', scheme: 'viridis' },
            },
          },
        },
      ],
    })
    const input = channel('color')
    act(() => {
      input.focus()
    })
    for (const typed of ['r', 're', 'red', 'read', 'reads']) {
      fireEvent.change(input, { target: { value: typed } })
    }
    expect(screen.getByTestId('scale-color')).toHaveValue('log')
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.color).toEqual({
      field: 'reads',
      scale: { type: 'log', scheme: 'viridis' },
    })
  })

  it.each([
    {
      field: 'score',
      scale: { type: 'ordinal', domain: ['1', '2'], range: ['red', 'blue'] },
    },
    { field: 'score', scale: { scheme: 'viridis', domainMax: 1000 } },
    'score',
  ])('writes nothing for a field typed back to itself: %j', async color => {
    const user = userEvent.setup()
    const { channel, apply, written } = setup({
      marks: [{ mark: 'point', encoding: { y: 'score', color } }],
    })
    await user.type(channel('color'), 'x{Backspace}')
    expect(channel('color')).toHaveValue('score')
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith({})
  })

  it('keeps a color naming no field through a key typed and deleted', async () => {
    const user = userEvent.setup()
    const { channel, apply, written } = setup({
      marks: [
        {
          mark: 'rect',
          encoding: { color: { scale: { type: 'identity', domain: ['red'] } } },
        },
      ],
    })
    await user.type(channel('color'), 'x{Backspace}')
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith({})
  })

  it.each([
    ['channel-size', '{Backspace}1.', '15', { encoding: { size: 15 } }],
    ['minBpPerPx', '-', '5', { minBpPerPx: 5 }],
  ])(
    "starts another mark's %s from what that mark holds, not what was half typed",
    async (box, half, typed, holds) => {
      const user = userEvent.setup()
      const point = (size: number) => ({
        mark: 'point',
        encoding: { y: 'score', size },
      })
      const { apply, written } = setup({ marks: [point(2), point(1)] })
      await user.type(screen.getByTestId(box), half)
      fireEvent.click(screen.getByTestId('mark-row-1'))
      await user.type(
        screen.getByTestId(box),
        typed.startsWith('1') ? typed.slice(1) : typed,
      )
      fireEvent.click(apply())
      expect(written.mock.calls[0]![0].marks[1]).toMatchObject(holds)
    },
  )
})

describe('a scale beside its field', () => {
  const RAMP: MarkPlot = {
    marks: [
      {
        mark: 'bar',
        encoding: {
          y: 'score',
          color: { field: 'score', scale: { type: 'linear' } },
        },
      },
    ],
  }

  it('shows no scale row for a channel holding a constant', () => {
    setup({ marks: [{ mark: 'bar', encoding: { color: { value: 'red' } } }] })
    expect(screen.queryByTestId('scale-color')).toBeNull()
  })

  it('offers every field color scale the schema declares, and shape only its own', () => {
    setup(RAMP)
    const options = [...screen.getByTestId('scale-color').children].map(
      o => (o as HTMLOptionElement).value,
    )
    expect(options).toEqual([
      'ordinal',
      'linear',
      'log',
      'symlog',
      'threshold',
      'identity',
    ])
  })

  it('reads a field through identity, listing the colors its key names', () => {
    const { apply, written } = setup({
      marks: [
        {
          mark: 'rect',
          encoding: { color: { field: 'color', scale: { type: 'ordinal' } } },
        },
      ],
    })
    fireEvent.change(screen.getByTestId('scale-color'), {
      target: { value: 'identity' },
    })
    expect(screen.getByTestId('scale-color')).toHaveValue('identity')
    expect(screen.queryByTestId('range-color')).toBeNull()
    expect(screen.queryByTestId('invalidName-color')).toBeNull()
    fireEvent.change(screen.getByTestId('domain-color'), {
      target: { value: '#d73027' },
    })
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.color).toEqual({
      field: 'color',
      scale: { type: 'identity', domain: ['#d73027'] },
    })
  })

  it("holds an identity color with no field, which paints each feature's own color", () => {
    const { channel, apply, written } = setup({
      marks: [
        {
          mark: 'rect',
          encoding: {
            color: { scale: { type: 'identity', domain: ['#d73027'] } },
          },
        },
      ],
    })
    const options = [...screen.getByTestId('scale-color').children].map(o =>
      o.getAttribute('value'),
    )
    expect(options).toEqual(['identity'])
    expect(screen.getByTestId('domain-color')).toHaveValue('#d73027')
    expect(screen.queryByTestId('invalidName-color')).toBeNull()
    fireEvent.change(channel('color'), { target: { value: 'strand' } })
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.color).toEqual({
      field: 'strand',
      scale: { type: 'identity', domain: ['#d73027'] },
    })
  })

  it("shows an identity key's held name for no value, so it can be cleared", () => {
    const { apply, written } = setup({
      marks: [
        {
          mark: 'rect',
          encoding: {
            color: {
              field: 'color',
              scale: { type: 'identity', domain: ['#d73027'] },
              legend: { invalid: 'none' },
            },
          },
        },
      ],
    })
    expect(screen.getByTestId('invalidName-color')).toHaveValue('none')
    fireEvent.change(screen.getByTestId('invalidName-color'), {
      target: { value: '' },
    })
    expect(screen.queryByTestId('invalidName-color')).toBeNull()
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.color).toEqual({
      field: 'color',
      scale: { type: 'identity', domain: ['#d73027'] },
    })
  })

  it('offers an ordinal color the categorical schemes beside the ramps', () => {
    const { apply, written } = setup({
      marks: [
        {
          mark: 'bar',
          encoding: {
            y: 'score',
            color: { field: 'type', scale: { type: 'ordinal' } },
          },
        },
      ],
    })
    fireEvent.change(screen.getByTestId('scheme-color'), {
      target: { value: 'tableau10' },
    })
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.color).toEqual({
      field: 'type',
      scale: { type: 'ordinal', scheme: 'tableau10' },
    })
  })

  it('names a ramp its stops and pins its ends', () => {
    const { channel, apply, written } = setup(RAMP)
    fireEvent.change(screen.getByTestId('scheme-color'), {
      target: { value: 'magma' },
    })
    fireEvent.change(screen.getByTestId('domainMin-color'), {
      target: { value: '0' },
    })
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.color).toEqual({
      field: 'score',
      scale: { type: 'linear', scheme: 'magma', domainMin: 0 },
    })
    expect(channel('color')).toBeTruthy()
  })

  // A ramp's stops and ends say nothing under an ordinal scale, and the rule
  // list would report them, so the kind change drops what it cannot paint.
  it('drops the ramp members when the kind stops painting them', () => {
    const { apply, written } = setup({
      marks: [
        {
          mark: 'bar',
          encoding: {
            y: 'score',
            color: {
              field: 'score',
              scale: { type: 'linear', scheme: 'viridis' },
            },
          },
        },
      ],
    })
    fireEvent.change(screen.getByTestId('scale-color'), {
      target: { value: 'ordinal' },
    })
    expect(screen.getByTestId('scheme-color')).toHaveValue('')
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.color).toEqual({
      field: 'score',
      scale: { type: 'ordinal' },
    })
  })

  // The members the row does not show keep the picker above read-only, so the
  // form still cannot drop a palette it never displayed.
  it("edits an ordinal color's values, colors and key names in place", () => {
    const { apply, written, writes } = setup({
      marks: [
        {
          mark: 'bar',
          encoding: {
            y: 'score',
            color: { field: 'x', scale: { type: 'ordinal', range: ['red'] } },
          },
        },
      ],
    })
    expect(screen.getByTestId('channel-color')).not.toBeDisabled()
    expect(screen.getByTestId('range-color')).toHaveValue('red')
    fireEvent.change(screen.getByTestId('domain-color'), {
      target: { value: 'a, b' },
    })
    fireEvent.change(screen.getByTestId('names-color'), {
      target: { value: 'first,' },
    })
    expect(screen.getByTestId('names-color')).toHaveValue('first,')
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [
          {
            mark: 'bar',
            encoding: {
              y: 'score',
              color: {
                field: 'x',
                scale: {
                  type: 'ordinal',
                  range: ['red'],
                  domain: ['a', 'b'],
                  names: ['first'],
                },
              },
            },
          },
        ],
      }),
    )
  })

  it('keeps each key name on its value past one left blank', () => {
    const { apply, written } = setup({
      marks: [
        {
          mark: 'rect',
          encoding: {
            color: {
              field: 'strand',
              scale: {
                type: 'ordinal',
                domain: ['a', 'b', 'c'],
                names: ['', 'Bee', 'Cee'],
              },
            },
          },
        },
      ],
    })
    const names = screen.getByTestId('names-color')
    expect(names).toBeEnabled()
    expect(names).toHaveValue(', Bee, Cee')
    fireEvent.change(names, { target: { value: ', Bee, Sea' } })
    fireEvent.click(apply())
    expect(
      written.mock.calls[0]![0].marks[0].encoding.color.scale.names,
    ).toEqual(['', 'Bee', 'Sea'])
  })

  it('cuts a threshold at the points typed, with a color for each interval', () => {
    const { apply, written, writes } = setup({
      marks: [
        {
          mark: 'bar',
          encoding: {
            y: 'score',
            color: { field: 'score', scale: { type: 'threshold' } },
          },
        },
      ],
    })
    fireEvent.change(screen.getByTestId('domain-color'), {
      target: { value: '0.5, 0.9' },
    })
    fireEvent.change(screen.getByTestId('range-color'), {
      target: { value: 'blue, grey, red' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [
          {
            mark: 'bar',
            encoding: {
              y: 'score',
              color: {
                field: 'score',
                scale: {
                  type: 'threshold',
                  domain: ['0.5', '0.9'],
                  range: ['blue', 'grey', 'red'],
                },
              },
            },
          },
        ],
      }),
    )
  })

  it.each(['domainMin', 'domainMid', 'domainQuantile'])(
    'takes a decimal %s a key at a time',
    async member => {
      const user = userEvent.setup()
      const { apply, written } = setup(RAMP)
      const input = screen.getByTestId(`${member}-color`)
      await user.type(input, '0.05')
      expect(input).toHaveValue('0.05')
      fireEvent.click(apply())
      expect(
        written.mock.calls[0]![0].marks[0].encoding.color.scale[member],
      ).toBe(0.05)
    },
  )

  it.each([
    ['point', 'size'],
    ['line', 'strokeWidth'],
  ])('takes a decimal px for a %s %s a key at a time', async (mark, name) => {
    const user = userEvent.setup()
    const { channel, apply, written } = setup({
      marks: [{ mark, encoding: { y: 'score' } }],
    })
    await user.type(channel(name), '1.5')
    expect(channel(name)).toHaveValue('1.5')
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding[name]).toBe(1.5)
  })

  it("holds a color's commas inside its parentheses", () => {
    const { apply, written } = setup({
      marks: [
        {
          mark: 'rect',
          encoding: {
            color: {
              scale: {
                type: 'identity',
                domain: ['rgb(255,0,0)', 'rgb(0,128,0)'],
              },
            },
          },
        },
      ],
    })
    const colors = screen.getByTestId('domain-color')
    expect(colors).toHaveValue('rgb(255,0,0), rgb(0,128,0)')
    fireEvent.change(colors, {
      target: { value: 'rgb(255,0,0), rgb(0, 128, 0), rgba(0,0,255,0.5)' },
    })
    fireEvent.click(apply())
    expect(
      written.mock.calls[0]![0].marks[0].encoding.color.scale.domain,
    ).toEqual(['rgb(255,0,0)', 'rgb(0, 128, 0)', 'rgba(0,0,255,0.5)'])
  })

  it('shows a list read-only where an entry holds a comma of its own', () => {
    setup({
      ...BAR,
      facet: { field: 'strand', sort: ['Smith, J', 'c'] },
      marks: [
        {
          mark: 'rect',
          encoding: {
            color: {
              field: 'strand',
              scale: { domain: ['1', '2'], names: ['Hap, one', 'Hap two'] },
            },
          },
        },
      ],
    })
    expect(screen.getByTestId('names-color')).toHaveValue('Hap, one, Hap two')
    expect(screen.getByTestId('names-color')).toBeDisabled()
    expect(screen.getByTestId('facet-order')).toBeDisabled()
    expect(screen.getByTestId('domain-color')).toBeEnabled()
    expect(screen.getAllByText(/edit as text/)).toHaveLength(2)
  })

  it('keeps a list editable whose names end in a blank, and parts every comma after an open parenthesis', async () => {
    const user = userEvent.setup()
    const { apply, written } = setup({
      marks: [
        {
          mark: 'rect',
          encoding: {
            color: {
              field: 'strand',
              scale: { domain: ['1', '-1'], names: ['Plus', ''] },
            },
          },
        },
      ],
    })
    expect(screen.getByTestId('names-color')).toBeEnabled()
    await user.clear(screen.getByTestId('names-color'))
    await user.type(screen.getByTestId('names-color'), 'a(b, c')
    fireEvent.click(apply())
    expect(
      written.mock.calls[0]![0].marks[0].encoding.color.scale.names,
    ).toEqual(['a(b', 'c'])
  })

  it("offers a link's width its own ramps, and no color's stops", () => {
    const { apply, written } = setup({
      marks: [
        {
          mark: 'link',
          encoding: { strokeWidth: { field: 'score', scale: { type: 'log' } } },
        },
      ],
    })
    const options = [...screen.getByTestId('scale-strokeWidth').children].map(
      o => (o as HTMLOptionElement).value,
    )
    expect(options).toEqual(['linear', 'log'])
    expect(screen.queryByTestId('scheme-strokeWidth')).toBeNull()
    fireEvent.change(screen.getByTestId('domainMax-strokeWidth'), {
      target: { value: '100' },
    })
    expect(apply()).toBeEnabled()
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].encoding.strokeWidth).toEqual({
      field: 'score',
      scale: { type: 'log', domainMax: 100 },
    })
  })

  it.each([
    ['rect', 'color', 'strand', 'title', 'S', { legend: { title: 'S' } }],
    [
      'rect',
      'color',
      'strand',
      'scheme',
      'set2',
      { scale: { scheme: 'set2' } },
    ],
    ['rect', 'color', 'score', 'domainMin', '5', { scale: { domainMin: 5 } }],
    [
      'link',
      'strokeWidth',
      'score',
      'domainMax',
      '9',
      { scale: { domainMax: 9 } },
    ],
  ])(
    'keeps the bare field of a %s %s "%s" when its %s is typed',
    (mark, name, field, member, value, wrote) => {
      const { channel, apply, written } = setup({
        marks: [{ mark, encoding: { [name]: field } }],
      })
      fireEvent.change(screen.getByTestId(`${member}-${name}`), {
        target: { value },
      })
      expect(channel(name)).toHaveValue(field)
      fireEvent.click(apply())
      expect(written.mock.calls[0]![0].marks[0].encoding[name]).toEqual({
        field,
        ...wrote,
      })
    },
  )
})

describe('the plot as a whole', () => {
  it('stacks sections by a field, titles the axis and pins its top', () => {
    const { apply, written, writes } = setup(BAR)
    fireEvent.change(screen.getByTestId('facet-field'), {
      target: { value: 'strand' },
    })
    fireEvent.change(screen.getByTestId('axis-title'), {
      target: { value: 'Score' },
    })
    fireEvent.change(screen.getByTestId('axis-domainMax'), {
      target: { value: '10' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        facet: { field: 'strand' },
        encoding: { y: { scale: { domainMax: 10 }, axis: { title: 'Score' } } },
      }),
    )
  })

  it('clears an axis end, which autoscales again', () => {
    const { apply, written } = setup({
      ...BAR,
      encoding: {
        y: { scale: { domainMin: 0 }, axis: { title: 'Score', grid: true } },
      },
    })
    fireEvent.change(screen.getByTestId('axis-domainMin'), {
      target: { value: '' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith({
      encoding: { y: { axis: { title: 'Score', grid: true } } },
    })
  })

  it('reads a lone space as an emptied axis end, not as 0', () => {
    const { apply, written } = setup({
      ...BAR,
      encoding: { y: { scale: { domainMin: -3 }, axis: { title: 'Score' } } },
    })
    fireEvent.change(screen.getByTestId('axis-domainMin'), {
      target: { value: ' ' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith({
      encoding: { y: { axis: { title: 'Score' } } },
    })
  })

  it('holds a partly typed number without writing it', () => {
    const { apply, written } = setup(BAR)
    const min = screen.getByTestId('axis-domainMin')
    fireEvent.change(min, { target: { value: '-' } })
    expect(min).toHaveValue('-')
    fireEvent.change(min, { target: { value: '-0.' } })
    expect(min).toHaveValue('-0.')
    fireEvent.change(min, { target: { value: '-0.5' } })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith({
      encoding: { y: { scale: { domainMin: -0.5 } } },
    })
  })

  it("shows the rows' order and writes a hand order as sort, dropping a run's tree", () => {
    const tree = { newick: '(-1,1);', provenance: { regions: [] } }
    const rows = { field: 'strand', sort: ['-1', '1'], tree }
    const { apply, written, writes } = setup({ ...BAR, rows })
    const order = screen.getByTestId('rows-order')
    expect(order).toHaveValue('-1, 1')
    fireEvent.change(order, { target: { value: '1, -1' } })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({ rows: { field: 'strand', sort: ['1', '-1'], tree: null } }),
    )
  })

  describe('the rows field, typed a keystroke at a time', () => {
    const rows = { field: 'strand', sort: ['-1', '1'], labels: { 1: 'Plus' } }
    const typeInto = (texts: string[]) => {
      const field = screen.getByTestId('rows-field')
      fireEvent.focus(field)
      for (const value of texts) {
        fireEvent.change(field, { target: { value } })
      }
    }

    it('retyped to its field, keeps the arrangement', () => {
      const { apply, written } = setup({ ...BAR, rows })
      typeInto(['str', 'strand'])
      expect(screen.getByTestId('rows-order')).toHaveValue('-1, 1')
      fireEvent.click(apply())
      expect(written.mock.calls[0]![0]).not.toHaveProperty('rows')
    })

    it('another field drops it, and the order box with it', () => {
      const { apply, written, writes } = setup({ ...BAR, rows })
      typeInto(['str', 'name'])
      expect(screen.getByTestId('rows-order')).toHaveValue('')
      fireEvent.click(apply())
      expect(written).toHaveBeenCalledWith(writes({ rows: { field: 'name' } }))
    })
  })

  it("shows a multi-row display's type rows with nothing written, and another field drops their order", () => {
    const multiRow = multiRowConfigSchemaFactory()
    const plot = plotOf(
      multiRow.create({ displayId: 'd', rows: { sort: ['Deletion'] } }),
    )
    const { apply, written, writes } = setup(plot, multiRow)
    const field = screen.getByTestId('rows-field')
    expect(field).toHaveValue('type')
    expect(screen.getByTestId('rows-order')).toHaveValue('Deletion')
    fireEvent.focus(field)
    fireEvent.change(field, { target: { value: 'sample' } })
    expect(screen.getByTestId('rows-order')).toHaveValue('')
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(writes({ rows: { field: 'sample' } }))
  })

  it('keeps a half-typed order as typed', () => {
    setup({ ...BAR, rows: { field: 'strand' } })
    const order = screen.getByTestId('rows-order')
    fireEvent.change(order, { target: { value: '1, ' } })
    expect(order).toHaveValue('1, ')
  })

  it('clears a facet when its field is emptied', () => {
    const { apply, written, writes } = setup({ ...BAR, facet: 'strand' })
    fireEvent.change(screen.getByTestId('facet-field'), {
      target: { value: '' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(writes({ facet: null }))
  })

  it("keeps a facet's own steps when its field is emptied", () => {
    const transform = [{ type: 'pileup' }]
    const { apply, written } = setup({
      ...BAR,
      facet: { field: 'strand', sort: ['1'], transform },
    })
    fireEvent.change(screen.getByTestId('facet-field'), {
      target: { value: '' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith({ facet: { transform } })
  })
})

describe("a mark's steps", () => {
  const MOVING_AVERAGE = String(
    STEP_PRESETS.findIndex(p => p.label === 'Moving average'),
  )

  it('adds a moving average to a line, which strokes it centre to centre', () => {
    const { apply, written, writes } = setup({
      marks: [{ mark: 'line', encoding: { y: 'score' } }],
    })
    fireEvent.change(screen.getByTestId('add-step'), {
      target: { value: MOVING_AVERAGE },
    })
    expect(screen.getByTestId('mark-step-0').textContent).toContain(
      'window mean_score over rows -10 to 10',
    )
    fireEvent.change(screen.getByTestId('step-window-before'), {
      target: { value: '50' },
    })
    fireEvent.change(screen.getByTestId('step-window-after'), {
      target: { value: '' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [
          {
            mark: { type: 'line', interpolate: 'linear' },
            encoding: { y: 'score' },
            transform: [
              {
                type: 'window',
                frame: [-50, null],
                ops: [{ op: 'mean', field: 'score' }],
              },
            ],
          },
        ],
      }),
    )
  })

  it('counts the rows after as negative where a frame ends before its row, and moves it a key at a time', async () => {
    const user = userEvent.setup()
    const window = {
      type: 'window',
      frame: [-10, -1],
      ops: [{ op: 'mean', field: 'score' }],
    }
    const { apply, written } = setup({
      marks: [{ mark: 'line', encoding: { y: 'score' }, transform: [window] }],
    })
    const before = screen.getByTestId('step-window-before')
    const after = screen.getByTestId('step-window-after')
    expect(before).toHaveValue('10')
    expect(after).toHaveValue('-1')
    // the frame is upside down until its other end follows
    await user.type(after, '5')
    expect(after).toHaveValue('-15')
    await user.clear(before)
    await user.type(before, '20')
    expect(after).toHaveValue('-15')
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks[0].transform).toEqual([
      { ...window, frame: [-20, -15] },
    ])
  })

  it('adds a moving average to a bar without an interpolate it would not read', () => {
    const { apply, written, writes } = setup({
      marks: [{ mark: 'bar', encoding: { y: 'score' } }],
    })
    fireEvent.change(screen.getByTestId('add-step'), {
      target: { value: MOVING_AVERAGE },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [
          {
            mark: 'bar',
            encoding: { y: 'score' },
            transform: [
              { type: 'window', ops: [{ op: 'mean', field: 'score' }] },
            ],
          },
        ],
      }),
    )
  })

  it('adds a coverage, which fills the y a bar names none of', () => {
    const { apply, written, writes } = setup({ marks: [{ mark: 'bar' }] })
    expect(screen.getByTestId('mark-row-0-error')).toBeTruthy()
    fireEvent.change(screen.getByTestId('add-step'), {
      target: { value: '3' },
    })
    expect(screen.getByTestId('mark-step-0').textContent).toContain(
      'coverage as coverage',
    )
    expect(screen.queryByTestId('mark-row-0-error')).toBeNull()
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [{ mark: 'bar', transform: [{ type: 'coverage' }] }],
      }),
    )
  })

  it('takes a bin width typed back to auto a letter at a time', () => {
    const { apply, written, writes } = setup({
      marks: [{ mark: 'bar', transform: [{ type: 'bin', step: 5000 }] }],
    })
    const width = screen.getByTestId('step-bin-step')
    for (const text of ['', 'a', 'au', 'aut']) {
      fireEvent.change(width, { target: { value: text } })
      expect(width).toHaveValue(text)
    }
    fireEvent.change(width, { target: { value: 'auto' } })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [{ mark: 'bar', transform: [{ type: 'bin', step: 'auto' }] }],
      }),
    )
  })

  it("edits a bin's width and an aggregate's summary in place", () => {
    const { apply, written, writes } = setup({ marks: [{ mark: 'bar' }] })
    fireEvent.change(screen.getByTestId('add-step'), {
      target: { value: '2' },
    })
    fireEvent.change(screen.getByTestId('step-bin-step'), {
      target: { value: '5000' },
    })
    fireEvent.change(screen.getByTestId('step-aggregate-op'), {
      target: { value: 'mean' },
    })
    fireEvent.change(screen.getByTestId('step-aggregate-field'), {
      target: { value: 'score' },
    })
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [
          {
            mark: 'bar',
            transform: [
              { type: 'bin', step: 5000 },
              { type: 'aggregate', ops: [{ op: 'mean', field: 'score' }] },
            ],
          },
        ],
      }),
    )
  })
})

describe('the mark list', () => {
  it('adds a zoomed-out density, handing the raw marks the closer zooms', () => {
    const { apply, written, writes } = setup(BAR)
    fireEvent.click(screen.getByText('Add zoomed-out density'))
    fireEvent.click(apply())
    expect(written).toHaveBeenCalledWith(
      writes({
        marks: [
          { mark: 'bar', encoding: { y: 'score' }, maxBpPerPx: 100 },
          {
            mark: 'bar',
            transform: [
              { type: 'bin', step: 'auto' },
              { type: 'aggregate', ops: [{ op: 'count' }] },
            ],
            minBpPerPx: 100,
          },
        ],
      }),
    )
  })

  it('duplicates a mark right after itself', () => {
    setup(BAR)
    fireEvent.click(screen.getByLabelText('duplicate mark 1'))
    expect(screen.getByTestId('mark-row-1').textContent).toContain(
      'bar · y score',
    )
  })

  // Each mark a different list, so a box left holding the old mark's text
  // shows it, and its next keystroke writes it into the mark now selected.
  const TWO_LISTS: MarkPlot = {
    marks: [
      {
        mark: 'rect',
        encoding: {
          color: { field: 'strand', scale: { type: 'ordinal', domain: ['+'] } },
        },
      },
      {
        mark: 'rect',
        encoding: {
          color: { field: 'strand', scale: { type: 'ordinal', domain: ['-'] } },
        },
      },
    ],
  }

  const domainWritten = (written: jest.Mock, at: number) =>
    written.mock.calls[0]![0].marks[at].encoding.color.scale.domain

  it('shows the list of the mark a removal selects, and writes into it', () => {
    const { apply, written } = setup(TWO_LISTS)
    expect(screen.getByTestId('domain-color')).toHaveValue('+')
    fireEvent.click(screen.getByLabelText('remove mark 1'))
    expect(screen.getByTestId('domain-color')).toHaveValue('-')
    fireEvent.change(screen.getByTestId('domain-color'), {
      target: { value: '-, .' },
    })
    fireEvent.click(apply())
    expect(written.mock.calls[0]![0].marks).toHaveLength(1)
    expect(domainWritten(written, 0)).toEqual(['-', '.'])
  })

  it('shows the list of the mark a move selects, and writes into it', () => {
    const { apply, written } = setup(TWO_LISTS)
    fireEvent.click(screen.getByLabelText('move mark 2 up'))
    expect(screen.getByTestId('domain-color')).toHaveValue('-')
    fireEvent.change(screen.getByTestId('domain-color'), {
      target: { value: '-, .' },
    })
    fireEvent.click(apply())
    expect(domainWritten(written, 0)).toEqual(['-', '.'])
    expect(domainWritten(written, 1)).toEqual(['+'])
  })

  it('prints a finding no control claims beneath the controls', () => {
    setup({
      marks: [
        { mark: 'rect', transform: [{ type: 'pileup' }] },
        { mark: 'rect', transform: [{ type: 'pileup' }] },
      ],
    })
    fireEvent.click(screen.getByTestId('mark-row-1'))
    expect(screen.getByText(/packs rows of its own/)).toBeInTheDocument()
  })
})
