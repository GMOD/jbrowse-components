import { useEffect, useRef, useState } from 'react'

import { ErrorBanner } from '@jbrowse/core/ui'
import { workflowForm } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Alert, Button, TextField } from '@mui/material'
import { observer } from 'mobx-react'

import { PASTE_JSON_WORKFLOW } from '../workflowNames.ts'
import { doPasteConfigSubmit } from './doPasteConfigSubmit.ts'

import type { PastedTrackProblem } from './checkPastedTracks.ts'
import type { AddTrackWorkflowModel } from '@jbrowse/core/util'

const useStyles = makeStyles()({
  textbox: {
    width: '100%',
  },
  submit: {
    marginTop: 25,
    marginBottom: 100,
    display: 'block',
  },
  problems: {
    marginBottom: 10,
    overflowWrap: 'anywhere',
  },
  list: {
    margin: 0,
    paddingLeft: 20,
  },
})

const PasteConfigAddTrackWorkflow = observer(
  function PasteConfigAddTrackWorkflow({
    model,
  }: {
    model: AddTrackWorkflowModel
  }) {
    const { classes } = useStyles()
    const { form, update } = workflowForm(model, PASTE_JSON_WORKFLOW, {
      jsonText: '',
    })
    const [error, setError] = useState<unknown>()
    const [problems, setProblems] = useState<PastedTrackProblem[]>([])
    const [submitting, setSubmitting] = useState(false)
    // closing the form during the check cancels the add
    const check = useRef<AbortController>(undefined)
    useEffect(
      () => () => {
        check.current?.abort()
      },
      [],
    )

    return (
      <div>
        {error ? <ErrorBanner error={error} /> : null}
        {problems.length > 0 ? (
          <Alert severity="warning" className={classes.problems}>
            <ul className={classes.list}>
              {problems.map(({ where, message }) => (
                <li key={`${where} ${message}`}>
                  {where ? <b>{where}: </b> : null}
                  {message}
                </li>
              ))}
            </ul>
          </Alert>
        ) : null}
        <TextField
          multiline
          rows={10}
          value={form.jsonText}
          placeholder="Paste track config or array of track configs in JSON format"
          variant="outlined"
          className={classes.textbox}
          onChange={event => {
            update({ jsonText: event.target.value })
            setProblems([])
          }}
          slotProps={{ input: { readOnly: submitting } }}
        />
        <Button
          variant="contained"
          className={classes.submit}
          disabled={submitting}
          onClick={() => {
            void (async () => {
              check.current = new AbortController()
              try {
                setError(undefined)
                setSubmitting(true)
                setProblems(
                  await doPasteConfigSubmit({
                    model,
                    jsonText: form.jsonText,
                    addAnyway: problems.length > 0,
                    signal: check.current.signal,
                  }),
                )
              } catch (e) {
                console.error(e)
                setError(e)
              } finally {
                setSubmitting(false)
              }
            })()
          }}
        >
          {problems.length > 0
            ? 'Add anyway'
            : submitting
              ? 'Checking…'
              : 'Submit'}
        </Button>
      </div>
    )
  },
)
export default PasteConfigAddTrackWorkflow
