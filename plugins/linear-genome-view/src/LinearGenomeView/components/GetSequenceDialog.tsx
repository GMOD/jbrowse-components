import { useState } from 'react'

import {
  CopyToClipboardButton,
  Dialog,
  ErrorBanner,
  LoadingEllipses,
  MonospaceTextField,
} from '@jbrowse/core/ui'
import {
  complement,
  reverse,
  statusProgressLabel,
  toLocale,
} from '@jbrowse/core/util'
import { formatSeqFasta } from '@jbrowse/core/util/formatFastaStrings'
import { useFetch } from '@jbrowse/core/util/useFetch'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import GetAppIcon from '@mui/icons-material/GetApp'
import {
  Button,
  DialogActions,
  DialogContent,
  MenuItem,
  TextField,
} from '@mui/material'
import { observer } from 'mobx-react'

import { fetchSequence } from './fetchSequence.ts'

import type { Region } from '@jbrowse/core/util'
import type { IAnyStateTreeNode } from '@jbrowse/mobx-state-tree'

// the display limit is in FASTA characters (the textarea output), not bp
const MAX_DISPLAY_CHARS = 1_000_000
const MAX_FETCH_BP = 10_000_000

const strands = {
  forward: { label: 'Forward', rev: false, comp: false },
  revcomp: { label: 'Reverse complement', rev: true, comp: true },
  reverse: { label: 'Reverse', rev: true, comp: false },
  complement: { label: 'Complement', rev: false, comp: true },
}
type Strand = keyof typeof strands

const GetSequenceDialog = observer(function GetSequenceDialog({
  model,
  regions,
  handleClose,
}: {
  model: IAnyStateTreeNode
  regions: Region[]
  handleClose: () => void
}) {
  const [strand, setStrand] = useState<Strand>('forward')
  const { rev, comp } = strands[strand]

  const totalBp = regions.reduce((a, r) => a + (r.end - r.start), 0)
  const tooLargeToFetch = totalBp > MAX_FETCH_BP

  const {
    data: sequenceChunks,
    error,
    isLoading: loading,
    status,
  } = useFetch(
    tooLargeToFetch
      ? false
      : ([
          'fetchSequence',
          regions.map(r => `${r.refName}:${r.start}-${r.end}`),
        ] as const),
    async (_name, _locs, signal, statusCallback) => {
      if (regions.length === 0) {
        throw new Error('Selected region is out of bounds')
      }
      const chunks = await fetchSequence(model, regions, {
        signal,
        statusCallback,
      })
      // validate in the async path so a mismatch reaches ErrorBanner, not a render throw
      return chunks.map(chunk => {
        const seq = chunk.get('seq') as string
        const start = chunk.get('start') + 1
        const end = chunk.get('end')
        const loc = `${chunk.get('refName')}:${start}-${end}`
        if (seq.length !== end - start + 1) {
          throw new Error(
            `${loc} returned ${toLocale(seq.length)} bases, but should have returned ${toLocale(
              end - start + 1,
            )}`,
          )
        }
        return { loc, seq }
      })
    },
  )
  const entries =
    sequenceChunks?.map(({ loc, seq }) => {
      const revSeq = rev ? reverse(seq) : seq
      return {
        header: loc + (rev ? '-rev' : '') + (comp ? '-comp' : ''),
        seq: comp ? complement(revSeq) : revSeq,
      }
    }) ?? []
  const sequence = formatSeqFasta(entries)
  const plainSequence = entries.map(e => e.seq).join('\n')
  const sequenceTooLarge = sequence.length > MAX_DISPLAY_CHARS
  const notice = tooLargeToFetch
    ? `Selected region is ${toLocale(totalBp)}bp, over the ${toLocale(
        MAX_FETCH_BP,
      )}bp limit for fetching a reference sequence. Zoom in or select a smaller region.`
    : sequenceTooLarge
      ? 'Reference sequence too large to display, use the download FASTA button'
      : sequenceChunks?.length === 0
        ? 'No sequence available for the selected region'
        : undefined

  return (
    <Dialog
      maxWidth="xl"
      open
      title="Reference sequence"
      onClose={() => {
        handleClose()
      }}
    >
      <DialogContent style={{ width: '80em' }}>
        {error ? (
          <ErrorBanner error={error} />
        ) : loading ? (
          <LoadingEllipses
            message={statusProgressLabel(status) || 'Retrieving sequences'}
          />
        ) : null}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 8,
            marginBottom: 4,
          }}
        >
          <CopyToClipboardButton
            value={plainSequence}
            copiedLabel="Copied"
            disabled={!plainSequence || sequenceTooLarge}
            variant="contained"
            color="primary"
            size="small"
            startIcon={<ContentCopyIcon />}
          >
            Copy plain text
          </CopyToClipboardButton>
          <CopyToClipboardButton
            value={sequence}
            copiedLabel="Copied"
            disabled={!sequence || sequenceTooLarge}
            variant="contained"
            color="primary"
            size="small"
            startIcon={<ContentCopyIcon />}
          >
            Copy FASTA
          </CopyToClipboardButton>
        </div>
        <MonospaceTextField
          fullWidth
          readOnly
          minRows={5}
          maxRows={10}
          disabled={notice !== undefined}
          value={notice ?? sequence}
        />
        <TextField
          select
          label="Sequence"
          value={strand}
          style={{ marginTop: 16, minWidth: 220 }}
          onChange={event => {
            setStrand(event.target.value as Strand)
          }}
        >
          {Object.entries(strands).map(([value, { label }]) => (
            <MenuItem key={value} value={value}>
              {label}
            </MenuItem>
          ))}
        </TextField>
      </DialogContent>
      <DialogActions>
        <Button
          variant="contained"
          onClick={async () => {
            const { saveAs } = await import('@jbrowse/core/util/FileSaver')
            saveAs(
              new Blob([sequence], {
                type: 'text/x-fasta;charset=utf-8',
              }),
              'jbrowse_ref_seq.fa',
            )
          }}
          disabled={!sequence}
          color="primary"
          startIcon={<GetAppIcon />}
        >
          Download FASTA
        </Button>
        <Button
          onClick={() => {
            handleClose()
          }}
          variant="contained"
        >
          Close
        </Button>
      </DialogActions>
    </Dialog>
  )
})

export default GetSequenceDialog
