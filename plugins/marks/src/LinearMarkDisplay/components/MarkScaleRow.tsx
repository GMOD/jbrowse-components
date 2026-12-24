import { useState } from 'react'

import { LabeledCheckbox } from '@jbrowse/core/ui'
import {
  CATEGORICAL_SCHEMES,
  IDENTITY_SCALE,
  isRampScale,
} from '@jbrowse/core/util/colorScale'
import { COLOR_SCHEMES } from '@jbrowse/core/util/colorSchemes'
import { TextField } from '@mui/material'
import { observer } from 'mobx-react'

import {
  BEYOND_CONTROL,
  RAMP_ENDS,
  channelScale,
  listMember,
  listMemberBeyond,
  scaleMember,
} from '../markEdit.ts'
import DraftNumberField from './DraftNumberField.tsx'

import type {
  DraftMark,
  EditChannel,
  ListMember,
  ScaleMember,
} from '../markEdit.ts'

const MEMBER_LABELS: Partial<Record<ScaleMember, string>> = {
  domainMin: 'min',
  domainMax: 'max',
  domainMid: 'middle',
  domainQuantile: 'quantile',
  title: 'key title',
  invalidName: 'key name for no value',
  unknown: 'color for values not listed',
  invalid: 'color for no value',
}

// What each list is, in the words of the scale it belongs to.
function listLabel(channel: EditChannel, scale: string, member: ListMember) {
  if (member === 'names') {
    return scale === 'threshold'
      ? 'interval names'
      : isRampScale(scale)
        ? 'key names for low, high'
        : 'key names'
  }
  if (member === 'values') {
    return 'values the key lists'
  }
  if (member === 'domain') {
    return scale === 'threshold'
      ? 'cut points'
      : scale === IDENTITY_SCALE
        ? 'colors the key names, in order'
        : 'values, in order'
  }
  return channel === 'shape'
    ? 'shapes'
    : channel === 'size' || channel === 'strokeWidth'
      ? 'px at low, high'
      : 'colors'
}

// Which lists a scale reads: an ordinal or threshold color its values or
// cuts, their colors and their names; an identity color the colors its key
// names and their names; a shape its values, shapes and names; an ordinal key
// the values it lists; a width ramp its two px ends; a color ramp its stops
// and the names of its two ends.
function listsOf(channel: EditChannel, scale: string): ListMember[] {
  if (channel === 'size' || channel === 'strokeWidth') {
    return ['range']
  }
  if (isRampScale(scale)) {
    return channel === 'color' ? ['range', 'names'] : []
  }
  return scale === 'threshold'
    ? ['domain', 'range', 'names']
    : scale === IDENTITY_SCALE
      ? ['domain', 'names']
      : ['domain', 'range', 'names', 'values']
}

const MemberField = observer(function MemberField({
  mark,
  channel,
  member,
  type = 'text',
  onMember,
}: {
  mark: DraftMark
  channel: EditChannel
  member: ScaleMember
  type?: 'text' | 'number'
  onMember: (member: ScaleMember, value: string) => void
}) {
  const props = {
    label: MEMBER_LABELS[member] ?? member,
    value: scaleMember(mark, channel, member),
    slotProps: { htmlInput: { 'data-testid': `${member}-${channel}` } },
  }
  return type === 'number' ? (
    <DraftNumberField
      {...props}
      onCommit={text => {
        onMember(member, text)
      }}
    />
  ) : (
    <TextField
      {...props}
      onChange={event => {
        onMember(member, event.target.value)
      }}
    />
  )
})

// Holds the text as typed, so a trailing comma survives until the next item,
// and writes the list it parses on every keystroke.
const ListField = observer(function ListField({
  label,
  initial,
  beyond,
  testId,
  onList,
}: {
  label: string
  initial: string
  beyond: boolean
  testId: string
  onList: (text: string) => void
}) {
  const [text, setText] = useState(initial)
  return (
    <TextField
      label={label}
      disabled={beyond}
      helperText={beyond ? BEYOND_CONTROL : undefined}
      value={text}
      onChange={event => {
        setText(event.target.value)
        onList(event.target.value)
      }}
      slotProps={{ htmlInput: { 'data-testid': testId } }}
    />
  )
})

/**
 * The scale a channel's field is read through, beside the field itself: the
 * kind; for an ordinal or threshold scale its values or cut points, their
 * colors and their names in the key; for a ramp the stops it samples, the
 * ends that pin it, its middle and how an open end follows the data; and the
 * key's title. A list is comma-separated text, and emptying one returns it to
 * the display's default.
 */
const MarkScaleRow = observer(function MarkScaleRow({
  mark,
  channel,
  scales,
  onScale,
  onMember,
  onList,
}: {
  mark: DraftMark
  channel: EditChannel
  scales: readonly string[]
  onScale: (scale: string) => void
  onMember: (member: ScaleMember, value: string) => void
  onList: (member: ListMember, text: string) => void
}) {
  const scale = channelScale(mark, channel)
  if (scale === '') {
    return null
  }
  const ramp = isRampScale(scale)
  const colorRamp = ramp && channel === 'color'
  const schemes =
    channel !== 'color'
      ? undefined
      : ramp
        ? COLOR_SCHEMES
        : scale === 'ordinal'
          ? [...CATEGORICAL_SCHEMES, ...COLOR_SCHEMES]
          : undefined
  return (
    <div
      style={{
        display: 'flex',
        gap: 8,
        alignItems: 'center',
        flexWrap: 'wrap',
      }}
    >
      <TextField
        select
        label="scale"
        value={scale}
        onChange={event => {
          onScale(event.target.value)
        }}
        slotProps={{
          select: { native: true },
          htmlInput: { 'data-testid': `scale-${channel}` },
        }}
      >
        {scales.map(name => (
          <option key={name} value={name}>
            {name}
          </option>
        ))}
      </TextField>
      {schemes ? (
        <TextField
          select
          label="scheme"
          value={scaleMember(mark, channel, 'scheme')}
          onChange={event => {
            onMember('scheme', event.target.value)
          }}
          slotProps={{
            select: { native: true },
            htmlInput: { 'data-testid': `scheme-${channel}` },
          }}
        >
          <option value="" />
          {schemes.map(name => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </TextField>
      ) : null}
      {ramp
        ? RAMP_ENDS.map(member => (
            <MemberField
              key={member}
              mark={mark}
              channel={channel}
              member={member}
              type="number"
              onMember={onMember}
            />
          ))
        : null}
      {colorRamp ? (
        <>
          <MemberField
            mark={mark}
            channel={channel}
            member="domainMid"
            type="number"
            onMember={onMember}
          />
          <MemberField
            mark={mark}
            channel={channel}
            member="domainQuantile"
            type="number"
            onMember={onMember}
          />
          <LabeledCheckbox
            checked={scaleMember(mark, channel, 'reverse') === 'true'}
            onChange={next => {
              onMember('reverse', next ? 'true' : '')
            }}
            label="reverse"
          />
        </>
      ) : null}
      {listsOf(channel, scale).map(member => (
        <ListField
          key={`${scale}-${member}`}
          label={listLabel(channel, scale, member)}
          initial={listMember(mark, channel, member)}
          beyond={listMemberBeyond(mark, channel, member)}
          testId={`${member}-${channel}`}
          onList={text => {
            onList(member, text)
          }}
        />
      ))}
      {scale === 'threshold' ? (
        <LabeledCheckbox
          checked={scaleMember(mark, channel, 'descending') === 'true'}
          onChange={next => {
            onMember('descending', next ? 'true' : '')
          }}
          label="key lists the highest first"
        />
      ) : null}
      {channel === 'color' && scale === 'ordinal' ? (
        <MemberField
          mark={mark}
          channel={channel}
          member="unknown"
          onMember={onMember}
        />
      ) : null}
      {channel === 'color' && scale !== IDENTITY_SCALE ? (
        <MemberField
          mark={mark}
          channel={channel}
          member="invalid"
          onMember={onMember}
        />
      ) : null}
      {(channel === 'color' || channel === 'shape') &&
      (scale !== IDENTITY_SCALE ||
        scaleMember(mark, channel, 'invalidName') !== '') ? (
        <MemberField
          mark={mark}
          channel={channel}
          member="invalidName"
          onMember={onMember}
        />
      ) : null}
      {channel === 'color' || channel === 'shape' ? (
        <MemberField
          mark={mark}
          channel={channel}
          member="title"
          onMember={onMember}
        />
      ) : null}
    </div>
  )
})

export default MarkScaleRow
