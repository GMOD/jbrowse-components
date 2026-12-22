import { useState } from 'react'

import { AssemblySelector, ErrorMessage, FileSelector } from '@jbrowse/core/ui'
import {
  addTrackFromWidget,
  getEnv,
  getSession,
  makeTrackId,
  workflowForm,
} from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { Button, Paper, TextField } from '@mui/material'
import { observer } from 'mobx-react'

import RadioSelector from './RadioSelector.tsx'
import {
  buildAdapterConfig,
  hasNoSiblings,
  parseSampleNames,
} from './buildAdapterConfig.ts'
import { MAF_WORKFLOW } from './workflowName.ts'

import type {
  AdapterTypeOptions,
  IndexTypeOptions,
} from './buildAdapterConfig.ts'
import type { AddTrackWorkflowModel, FileLocation } from '@jbrowse/core/util'

interface MafForm {
  samples: string
  loc?: FileLocation
  indexLoc?: FileLocation
  treeLoc?: FileLocation
  summaryLoc?: FileLocation
  summaryIndexLoc?: FileLocation
  framesLoc?: FileLocation
  trackName: string
  fileTypeChoice: AdapterTypeOptions
  indexTypeChoice: IndexTypeOptions
}

const initialForm: MafForm = {
  samples: '',
  trackName: 'MAF track',
  fileTypeChoice: 'BigMafAdapter',
  indexTypeChoice: 'TBI',
}

const useStyles = makeStyles()(theme => ({
  paper: {
    margin: theme.spacing(),
    padding: theme.spacing(),
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'flex-start',
    gap: theme.spacing(1.5),
  },
  file: {
    width: '100%',
  },
}))

const dataFileName: Record<AdapterTypeOptions, string> = {
  BigMafAdapter: 'bigMaf file',
  MafTabixAdapter: 'MAF tabix file',
  BgzipTaffyAdapter: 'TAF.gz file',
  BgzipMafAdapter: 'MAF.gz file',
}

// User-facing radio labels; the option values are the internal adapter type
// names, which shouldn't be shown to users directly.
const fileTypeLabel: Record<AdapterTypeOptions, string> = {
  BigMafAdapter: 'bigMaf',
  MafTabixAdapter: 'MAF (tabix-indexed)',
  BgzipTaffyAdapter: 'TAF (Taffy, bgzip-compressed)',
  BgzipMafAdapter: 'MAF (bgzip-compressed, taffy .tai index)',
}

const LOCAL_INDEX =
  'Required. JBrowse cannot look next to a file picked from this computer.'

const MultiMAFWidget = observer(function MultiMAFWidget({
  model,
}: {
  model: AddTrackWorkflowModel
}) {
  const { classes } = useStyles()
  const session = getSession(model)
  const { form, update } = workflowForm(model, MAF_WORKFLOW, initialForm)
  const {
    samples,
    loc,
    indexLoc,
    treeLoc,
    summaryLoc,
    summaryIndexLoc,
    framesLoc,
    trackName,
    fileTypeChoice,
    indexTypeChoice,
  } = form
  const [error, setError] = useState<unknown>()
  const isTabix = fileTypeChoice === 'MafTabixAdapter'
  const mainIsLocal = hasNoSiblings(loc)

  const { rootModel } = getEnv(model).pluginManager

  function handleSubmit() {
    try {
      setError(undefined)
      const name = trackName.trim()
      addTrackFromWidget({
        model,
        session,
        conf: {
          trackId: makeTrackId({ name }),
          type: 'MafTrack',
          name,
          assemblyNames: [model.assembly],
          adapter: buildAdapterConfig({
            fileTypeChoice,
            indexTypeChoice,
            loc,
            indexLoc,
            treeLoc,
            summaryLoc,
            summaryIndexLoc,
            framesLoc,
            samples: parseSampleNames(samples),
          }),
        },
      })
    } catch (e) {
      setError(e)
    }
  }

  return (
    <Paper className={classes.paper}>
      <div className={classes.file}>
        {error ? <ErrorMessage error={error} /> : null}
        <RadioSelector
          label="File type"
          value={fileTypeChoice}
          options={[
            'BigMafAdapter',
            'MafTabixAdapter',
            'BgzipTaffyAdapter',
            'BgzipMafAdapter',
          ]}
          getOptionLabel={value => fileTypeLabel[value]}
          onChange={value => {
            update({
              fileTypeChoice: value,
              indexLoc: undefined,
              summaryLoc: undefined,
              summaryIndexLoc: undefined,
            })
          }}
        />
        <FileSelector
          location={loc}
          name={dataFileName[fileTypeChoice]}
          rootModel={rootModel}
          setLocation={arg => {
            update({ loc: arg })
          }}
        />
        {fileTypeChoice === 'BigMafAdapter' ? (
          <FileSelector
            location={summaryLoc}
            name="bigMafSummary (.bb)"
            description="Optional. Draws the zoomed-out view."
            rootModel={rootModel}
            setLocation={arg => {
              update({ summaryLoc: arg })
            }}
          />
        ) : (
          <>
            {isTabix ? (
              <RadioSelector
                label="Index type"
                value={indexTypeChoice}
                options={['TBI', 'CSI']}
                onChange={value => {
                  update({ indexTypeChoice: value })
                }}
              />
            ) : null}
            <FileSelector
              key={mainIsLocal ? 'local' : 'remote'}
              location={indexLoc}
              name={isTabix ? 'Tabix index' : 'Taffy index (.tai)'}
              defaultSourceType={mainIsLocal ? 'file' : undefined}
              description={
                mainIsLocal
                  ? LOCAL_INDEX
                  : `Optional. Left empty, the ${isTabix ? 'index' : '.tai'} next to the file is used.`
              }
              rootModel={rootModel}
              setLocation={arg => {
                update({ indexLoc: arg })
              }}
            />
            <FileSelector
              location={summaryLoc}
              name="Summary BED"
              description="Optional. The .bed.gz from `maf2bed --summary`, which draws the zoomed-out view."
              rootModel={rootModel}
              setLocation={arg => {
                update({ summaryLoc: arg, summaryIndexLoc: undefined })
              }}
            />
            {hasNoSiblings(summaryLoc) ? (
              <FileSelector
                location={summaryIndexLoc}
                name="Summary BED index"
                description={LOCAL_INDEX}
                defaultSourceType="file"
                rootModel={rootModel}
                setLocation={arg => {
                  update({ summaryIndexLoc: arg })
                }}
              />
            ) : null}
          </>
        )}
      </div>
      <div className={classes.file}>
        {/* Format-independent — every MAF adapter takes the frames file as the
            same BigBed sub-adapter — so it sits outside the per-format branch
            above, next to the tree, which is the other file that describes the
            alignment rather than being it. Without it the track menu's "Show
            CDS frames", the codon row coloring and the codon conservation band
            are all unreachable, which is what a UI-added track used to be. */}
        <FileSelector
          location={framesLoc}
          name="CDS frames (.bb)"
          description="Optional. A UCSC multiz<N>wayFrames.bb, for the CDS overlay and codon view."
          rootModel={rootModel}
          setLocation={arg => {
            update({ framesLoc: arg })
          }}
        />
        <FileSelector
          location={treeLoc}
          name="Newick tree (.nh)"
          description="Optional."
          rootModel={rootModel}
          setLocation={arg => {
            update({ treeLoc: arg })
          }}
        />
        <TextField
          multiline
          minRows={2}
          maxRows={10}
          label="Sample names"
          value={samples}
          onChange={event => {
            update({ samples: event.target.value })
          }}
          helperText="Optional. One per line, or a JSON array. Left empty, they come from the tree or the file."
          variant="outlined"
          fullWidth
        />
      </div>
      <TextField
        value={trackName}
        label="Track name"
        variant="outlined"
        fullWidth
        onChange={event => {
          update({ trackName: event.target.value })
        }}
      />
      <AssemblySelector
        session={session}
        helperText=""
        selected={model.assembly}
        onChange={arg => {
          model.setAssembly(arg)
        }}
        fullWidth
      />
      <Button
        variant="contained"
        disabled={!loc || !trackName.trim() || !model.assembly}
        onClick={() => {
          handleSubmit()
        }}
      >
        Submit
      </Button>
    </Paper>
  )
})

export default MultiMAFWidget
