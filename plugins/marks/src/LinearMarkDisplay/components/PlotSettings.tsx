import { useRef, useState } from 'react'

import { LabeledCheckbox } from '@jbrowse/core/ui'
import { Autocomplete, TextField, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { BEYOND_CONTROL } from '../markEdit.ts'
import {
  axisMember,
  splitField,
  splitOrder,
  splitOrderBeyond,
  withAxisMember,
  withSplitField,
  withSplitOrder,
} from '../plotEdit.ts'
import DraftNumberField from './DraftNumberField.tsx'
import { MarkSlotProblems } from './MarkProblems.tsx'

import type { MarkPlot } from '../markPlot.ts'
import type { MarkProblemIndex } from '../markProblemIndex.ts'
import type { AxisMember } from '../plotEdit.ts'

const AXIS_TYPES = ['linear', 'log', 'symlog'] as const

const SPLIT_LABELS = {
  facet: 'Sections by field',
  rows: 'One row per value of',
} as const

const SplitControls = observer(function SplitControls({
  plot,
  kind,
  options,
  problems,
  onChange,
}: {
  plot: MarkPlot
  kind: 'facet' | 'rows'
  options: readonly string[]
  problems: MarkProblemIndex
  onChange: (plot: MarkPlot) => void
}) {
  // the text as typed, which "1, " must survive, until something else moves
  // the order: a field change dropping it, or the JSON box
  const written = splitOrder(plot, kind)
  const [order, setOrder] = useState(written)
  const [typedTo, setTypedTo] = useState(written)
  if (written !== typedTo) {
    setTypedTo(written)
    setOrder(written)
  }
  const beyond = splitOrderBeyond(plot, kind)
  const field = splitField(plot, kind)
  const base = useRef<MarkPlot | undefined>(undefined)
  return (
    <div style={{ display: 'flex', gap: 8 }}>
      <Autocomplete
        freeSolo
        style={{ flex: 1 }}
        options={[...options]}
        inputValue={field}
        onFocus={() => {
          base.current = plot
        }}
        onBlur={() => {
          base.current = undefined
        }}
        onInputChange={(_event, next) => {
          onChange(withSplitField(plot, kind, next, base.current))
        }}
        renderInput={({ slotProps, ...params }) => (
          <TextField
            {...params}
            label={SPLIT_LABELS[kind]}
            slotProps={{
              ...slotProps,
              htmlInput: {
                ...slotProps.htmlInput,
                'data-testid': `${kind}-field`,
              },
            }}
          />
        )}
      />
      {field ? (
        <TextField
          style={{ flex: 1 }}
          label="order (values first, comma-separated)"
          disabled={beyond}
          helperText={beyond ? BEYOND_CONTROL : undefined}
          value={order}
          onChange={event => {
            const next = withSplitOrder(plot, kind, event.target.value)
            setOrder(event.target.value)
            setTypedTo(splitOrder(next, kind))
            onChange(next)
          }}
          slotProps={{ htmlInput: { 'data-testid': `${kind}-order` } }}
        />
      ) : null}
      <MarkSlotProblems problems={problems.under(undefined, kind)} />
    </div>
  )
})

const AxisField = observer(function AxisField({
  plot,
  member,
  label,
  onChange,
}: {
  plot: MarkPlot
  member: AxisMember
  label: string
  onChange: (plot: MarkPlot) => void
}) {
  const props = {
    label,
    value: axisMember(plot, member),
    slotProps: { htmlInput: { 'data-testid': `axis-${member}` } },
  }
  return member === 'domainMin' || member === 'domainMax' ? (
    <DraftNumberField
      {...props}
      onCommit={text => {
        onChange(withAxisMember(plot, member, text))
      }}
    />
  ) : (
    <TextField
      {...props}
      onChange={event => {
        onChange(withAxisMember(plot, member, event.target.value))
      }}
    />
  )
})

/**
 * What the plot does as a whole, beside its marks: the sections it stacks by
 * a field (`facet`), the one row per value of a field (`rows`), each with the
 * order its values take, and the y axis every mark stands on — its caption,
 * its type, pinned ends where a figure wants them fixed, and a line at each
 * tick.
 */
const PlotSettings = observer(function PlotSettings({
  plot,
  options,
  problems,
  onChange,
}: {
  plot: MarkPlot
  options: readonly string[]
  problems: MarkProblemIndex
  onChange: (plot: MarkPlot) => void
}) {
  return (
    <div data-testid="plot-settings">
      <Typography variant="subtitle2">Plot</Typography>
      <SplitControls
        plot={plot}
        kind="facet"
        options={options}
        problems={problems}
        onChange={onChange}
      />
      <SplitControls
        plot={plot}
        kind="rows"
        options={options}
        problems={problems}
        onChange={onChange}
      />
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <AxisField
          plot={plot}
          member="title"
          label="axis title"
          onChange={onChange}
        />
        <TextField
          select
          label="axis"
          value={axisMember(plot, 'type') || 'linear'}
          onChange={event => {
            onChange(
              withAxisMember(
                plot,
                'type',
                event.target.value === 'linear' ? '' : event.target.value,
              ),
            )
          }}
          slotProps={{
            select: { native: true },
            htmlInput: { 'data-testid': 'axis-type' },
          }}
        >
          {AXIS_TYPES.map(name => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </TextField>
        <AxisField
          plot={plot}
          member="domainMin"
          label="min"
          onChange={onChange}
        />
        <AxisField
          plot={plot}
          member="domainMax"
          label="max"
          onChange={onChange}
        />
        <LabeledCheckbox
          checked={axisMember(plot, 'grid') === 'true'}
          onChange={next => {
            onChange(withAxisMember(plot, 'grid', next ? 'true' : ''))
          }}
          label="grid"
        />
      </div>
    </div>
  )
})

export default PlotSettings
