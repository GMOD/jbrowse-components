import { useMemo, useRef, useState } from 'react'

import { SubmitDialog } from '@jbrowse/core/ui'
import { Button, Divider, TextField, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import {
  channelEdit,
  draftMarks,
  editChannels,
  offeredScales,
  unreadChannels,
  withChannel,
  withChannelScale,
  withInterpolate,
  withListMember,
  withMarkType,
  withScaleMember,
  withoutChannel,
} from '../markEdit.ts'
import { markProblemIndex } from '../markProblemIndex.ts'
import { markProblems } from '../markProblems.ts'
import { MARK_TYPES, markTypeOf } from '../markVocabulary.ts'
import {
  filterOfMark,
  stepFields,
  stepsOfMark,
  withSteps,
  withoutFilterEntry,
} from '../plotEdit.ts'
import { withJoinedFields } from '../scanPlotFields.ts'
import DraftNumberField from './DraftNumberField.tsx'
import MarkFieldPicker from './MarkFieldPicker.tsx'
import MarkFilter from './MarkFilter.tsx'
import MarkList from './MarkList.tsx'
import { MarkProblemList } from './MarkProblems.tsx'
import MarkScaleRow from './MarkScaleRow.tsx'
import MarkSteps from './MarkSteps.tsx'
import PlotSettings from './PlotSettings.tsx'

import type { DraftMark, EditChannel } from '../markEdit.ts'
import type { MarkPlot, MarkPlotSettings } from '../markPlot.ts'
import type { StepSnapshot } from '../markProblems.ts'
import type { MarkType } from '../markVocabulary.ts'
import type { JoinedPlotFields, PlotFields } from '../scanPlotFields.ts'
import type { PlotWriteOptions } from '@jbrowse/core/configuration'
import type { Signature } from '@jbrowse/core/util/jexl'

const NO_FIELDS: PlotFields = { numeric: [], categorical: [] }

// The form holds the whole plot, so a setting it cleared resets.
const WHOLE: PlotWriteOptions = { whole: true }

export interface MarkPlotDialogModel {
  plot: MarkPlot
  plotFields: PlotFields | undefined
  joinedPlotFields: JoinedPlotFields
  plotScanLocus: string | undefined
  liftMarkPlot: (plot: MarkPlot) => MarkPlotSettings
  applyPlot: (draft: MarkPlot, options?: PlotWriteOptions) => void
  openPlotDialog: (seed?: MarkPlot, seedOptions?: PlotWriteOptions) => void
  /** What each function a formula may call returns, to type its field. */
  jexlFunctions?: Readonly<Record<string, Signature>>
}

/**
 * What the rules say about the draft. A draft the lift refuses holds Apply and
 * says why rather than throwing at the reader.
 */
function readDraft(model: MarkPlotDialogModel, draft: MarkPlot) {
  try {
    return {
      problems: markProblemIndex(markProblems(model.liftMarkPlot(draft))),
    }
  } catch (error) {
    return { problems: markProblemIndex([]), error }
  }
}

function zoomField(
  label: string,
  value: number | undefined,
  onChange: (value: number | undefined) => void,
) {
  return (
    <DraftNumberField
      label={label}
      value={value === undefined ? '' : String(value)}
      onCommit={text => {
        onChange(text === '' ? undefined : Number(text))
      }}
      slotProps={{ htmlInput: { 'data-testid': label } }}
    />
  )
}

// The steps that run before every mark, as the draft holds them.
function sharedSteps(plot: MarkPlot): StepSnapshot[] {
  const facet = plot.facet
  return [
    ...stepsOfMark({ transform: plot.transform } as DraftMark),
    ...(typeof facet === 'object' && facet !== null
      ? stepsOfMark({
          transform: (facet as { transform?: unknown }).transform,
        } as DraftMark)
      : []),
  ]
}

const MarkPlotDialog = observer(function MarkPlotDialog({
  model,
  seed,
  handleClose,
}: {
  model: MarkPlotDialogModel
  seed?: MarkPlot
  handleClose: () => void
}) {
  const [plot, setPlot] = useState<MarkPlot>(() => seed ?? model.plot)
  const marks = draftMarks(plot)
  const [selected, setSelected] = useState(0)
  // Every add, move, copy and removal selects, and may put another mark at
  // the selected place, so the scale rows' held text starts over.
  const [listGeneration, setListGeneration] = useState(0)
  const editing = useRef<{ at: number; channel: EditChannel; base: unknown }>(
    undefined,
  )
  const scanned = withJoinedFields(
    model.plotFields ?? NO_FIELDS,
    model.joinedPlotFields,
  )
  // Once per change, not once per render: the lift builds a whole config tree,
  // and a control's every keystroke re-renders the dialog around it.
  const { problems, error } = useMemo(
    () => readDraft(model, plot),
    [model, plot],
  )
  const at = Math.min(selected, marks.length - 1)
  const mark = marks[at]
  const setMarks = (next: DraftMark[]) => {
    setPlot({ ...plot, marks: next })
  }
  const write = (next: DraftMark) => {
    setMarks(marks.with(at, next))
  }
  const shared = sharedSteps(plot)
  const fields = stepFields(
    scanned,
    [...shared, ...(mark ? stepsOfMark(mark) : [])],
    model.jexlFunctions,
  )
  const plotOptions = [...scanned.categorical, ...scanned.numeric]

  return (
    <SubmitDialog
      open
      maxWidth="lg"
      fullWidth
      title="Edit marks"
      submitText="Apply"
      submitDisabled={error !== undefined}
      onCancel={handleClose}
      onSubmit={() => {
        model.applyPlot(plot, WHOLE)
        handleClose()
      }}
      actions={
        <Button
          onClick={() => {
            model.openPlotDialog(plot, WHOLE)
            handleClose()
          }}
        >
          Edit as text...
        </Button>
      }
    >
      <Typography color="text.secondary">
        Marks draw in order, a later one over an earlier one.
        {model.plotScanLocus
          ? ` Fields are the ones features in ${model.plotScanLocus} carry, and the ones a mark's steps write.`
          : null}
      </Typography>
      <PlotSettings
        plot={plot}
        options={plotOptions}
        problems={problems}
        onChange={setPlot}
      />
      <Divider style={{ margin: '8px 0' }} />
      <div style={{ display: 'flex', gap: 16 }}>
        <div style={{ flex: '0 0 35%' }}>
          <MarkList
            marks={marks}
            plot={plot}
            selected={at}
            problems={problems}
            onSelect={index => {
              setSelected(index)
              setListGeneration(generation => generation + 1)
            }}
            onChange={setMarks}
          />
        </div>
        {mark ? (
          <div style={{ flex: 1 }}>
            <TextField
              select
              fullWidth
              label="Mark"
              value={markTypeOf(mark)}
              onChange={event => {
                write(withMarkType(mark, event.target.value as MarkType))
              }}
              slotProps={{
                select: { native: true },
                htmlInput: { 'data-testid': 'mark-type' },
              }}
            >
              {MARK_TYPES.map(type => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </TextField>
            <MarkSteps
              key={at}
              steps={stepsOfMark(mark)}
              at={at}
              problems={problems}
              onChange={(steps, lineInterpolate) => {
                const next = withSteps(mark, steps)
                write(
                  lineInterpolate && markTypeOf(mark) === 'line'
                    ? withInterpolate(next, lineInterpolate)
                    : next,
                )
              }}
            />
            <MarkFilter
              entries={filterOfMark(mark)}
              at={at}
              problems={problems}
              onRemove={i => {
                write(withoutFilterEntry(mark, i))
              }}
            />
            {editChannels(markTypeOf(mark)).map(channel => (
              <div key={channel}>
                <MarkFieldPicker
                  channel={channel}
                  edit={channelEdit(mark, channel)}
                  fields={fields}
                  problems={problems.under(at, `encoding.${channel}`)}
                  onEditStart={() => {
                    editing.current = {
                      at,
                      channel,
                      base: mark.encoding?.[channel],
                    }
                  }}
                  onEditEnd={() => {
                    editing.current = undefined
                  }}
                  onChange={value => {
                    const held = editing.current
                    write(
                      held?.at === at && held.channel === channel
                        ? withChannel(mark, channel, value, fields, held.base)
                        : withChannel(mark, channel, value, fields),
                    )
                  }}
                />
                <MarkScaleRow
                  key={`${listGeneration}-${at}-${channel}`}
                  mark={mark}
                  channel={channel}
                  scales={offeredScales(mark, channel)}
                  onScale={scale => {
                    write(withChannelScale(mark, channel, scale))
                  }}
                  onMember={(member, value) => {
                    write(withScaleMember(mark, channel, member, value))
                  }}
                  onList={(member, text) => {
                    write(withListMember(mark, channel, member, text))
                  }}
                />
              </div>
            ))}
            <div style={{ display: 'flex', gap: 8 }}>
              {zoomField('minBpPerPx', mark.minBpPerPx, value => {
                write({ ...mark, minBpPerPx: value })
              })}
              {zoomField('maxBpPerPx', mark.maxBpPerPx, value => {
                write({ ...mark, maxBpPerPx: value })
              })}
            </div>
            <MarkProblemList
              problems={problems.except(at, [
                'minBpPerPx',
                ...editChannels(markTypeOf(mark)).map(
                  channel => `encoding.${channel}`,
                ),
                ...stepsOfMark(mark).map((_, i) => `transform.${i}`),
                ...filterOfMark(mark).map((_, i) => `filter.${i}`),
              ])}
            />
            <UnreadChannels mark={mark} onWrite={write} />
          </div>
        ) : (
          <Typography style={{ flex: 1 }} color="text.secondary">
            No marks, so this track draws nothing. Add one.
          </Typography>
        )}
      </div>
      {error ? (
        <Typography color="error" data-testid="mark-plot-error">
          {`${error}`}
        </Typography>
      ) : null}
      <MarkProblemList problems={problems.display} />
    </SubmitDialog>
  )
})

/**
 * Channels the mark still writes that its type stopped reading. They are shown
 * rather than dropped: a form that quietly discarded them would be the failure
 * the whole editor exists to avoid, and the rule list already says what each
 * one costs.
 */
const UnreadChannels = observer(function UnreadChannels({
  mark,
  onWrite,
}: {
  mark: DraftMark
  onWrite: (mark: DraftMark) => void
}) {
  const unread = unreadChannels(mark)
  return unread.length > 0 ? (
    <>
      <Divider />
      <Typography variant="caption" color="text.secondary">
        A {markTypeOf(mark)} does not read these, and they are kept until you
        clear them.
      </Typography>
      {unread.map(channel => (
        <div key={channel}>
          {channel}: {channelEdit(mark, channel).value}
          <Button
            onClick={() => {
              onWrite(withoutChannel(mark, channel))
            }}
          >
            Clear
          </Button>
        </div>
      ))}
    </>
  ) : null
})

export default MarkPlotDialog
