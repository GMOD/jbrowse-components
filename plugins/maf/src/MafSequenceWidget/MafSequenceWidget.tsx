import { adapterConfigCacheKey } from '@jbrowse/core/data_adapters/dataAdapterCache'
import { isRegionRefused } from '@jbrowse/core/rpc/byteBudget'
import { ErrorMessage, LoadingEllipses } from '@jbrowse/core/ui'
import {
  getBpDisplayStr,
  getSession,
  statusProgressLabel,
  sum,
  toLocale,
} from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { useFetch } from '@jbrowse/core/util/useFetch'
import { Paper } from '@mui/material'
import { observer } from 'mobx-react'

import { formatFastaSequences } from '../util/formatFastaSequences.ts'
import MafSequenceWidgetMenu from './MafSequenceWidgetMenu.tsx'
import SequenceDisplay from './SequenceDisplay.tsx'
import { useMafSequenceSettings } from './useMafSequenceSettings.ts'

import type { MafSequenceWidgetModel } from './stateModelFactory.ts'

const MAX_DISPLAY_LENGTH = 5_000_000

const useStyles = makeStyles()(theme => ({
  root: {
    padding: theme.spacing(2),
  },
  controls: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: theme.spacing(1),
    marginBottom: theme.spacing(2),
  },
}))

const MafSequenceWidget = observer(function MafSequenceWidget({
  model,
}: {
  model: MafSequenceWidgetModel
}) {
  const { classes } = useStyles()
  const session = getSession(model)
  const { adapterConfig, byteLimit, samples, regions } = model
  const settings = useMafSequenceSettings()
  const { showAllLetters, includeInsertions, singleLineFormat } = settings

  // Keyed on the RPC inputs, so it refetches when they change and a null key
  // skips the call until the inputs are present. useFetch drops stale
  // resolutions for us, so no manual cancellation flag is needed.
  const { data, error, status, mutate } = useFetch(
    adapterConfig && samples && regions
      ? ([
          'MafGetSequences',
          adapterConfig,
          samples,
          regions,
          showAllLetters,
          includeInsertions,
          // `undefined` is the gate declining — a force-loaded track — and an
          // undefined element is `useFetch`'s "not resolved yet", so it would
          // null the key and the widget would never load on exactly the track
          // force-load exists to let through
          byteLimit ?? 'ungated',
        ] as const)
      : null,
    // Read the key tuple (not the outer scope): the null-key ternary above has
    // already narrowed away `undefined` for these inputs. useFetch spreads an
    // array key across the fetcher's parameters, so these are positional — a
    // single array-destructured parameter would bind only the leading key name
    // and slice characters out of it.
    (
      _name,
      adapterConfig,
      samples,
      regions,
      showAllLetters,
      includeInsertions,
      limit,
      signal,
      statusCallback,
    ) =>
      // The launching display's session, so the read lands on the worker that
      // already holds this adapter and its index rather than building a
      // second under a session nothing ever frees.
      session.rpcManager.call(
        adapterConfigCacheKey(adapterConfig),
        'MafGetSequences',
        {
          adapterConfig,
          samples,
          showAllLetters,
          includeInsertions,
          regions,
          byteLimit: typeof limit === 'number' ? limit : undefined,
          signal,
          statusCallback,
        },
      ),
  )
  const loading = !data && !error
  // The worker measures the alignment index before it reads, and answers this
  // instead of a payload when the span is over the display's budget. Refusing
  // is the point — the read it declined preallocates one byte per sample per
  // base, so it is the download AND the worker's heap that were unbounded.
  const refused = data && isRegionRefused(data) ? data : undefined
  const fasta = data && !isRegionRefused(data) ? data : undefined

  // Rebuilding the full FASTA string is expensive on large alignments, but the
  // React Compiler memoizes this derivation, so no manual useMemo is needed.
  const formattedSequence = formatFastaSequences(
    fasta?.rows ?? [],
    samples,
    singleLineFormat,
  )
  const sequenceTooLarge = formattedSequence.length > MAX_DISPLAY_LENGTH
  const span = getBpDisplayStr(sum((regions ?? []).map(r => r.end - r.start)))

  return !adapterConfig || !samples || !regions ? (
    <Paper className={classes.root}>
      <div>No sequence data available</div>
    </Paper>
  ) : (
    <Paper className={classes.root}>
      <div className={classes.controls}>
        <MafSequenceWidgetMenu
          model={model}
          settings={settings}
          formattedSequence={formattedSequence}
          loading={loading}
        />
      </div>

      {error ? (
        <ErrorMessage error={error} onReset={mutate} />
      ) : loading ? (
        <LoadingEllipses message={statusProgressLabel(status)} />
      ) : refused ? (
        <div>
          Too much alignment to fetch over {span}
          {refused.bytes === undefined
            ? ''
            : ` (${toLocale(refused.bytes)} bytes)`}
          . Zoom in, or{' '}
          {regions.length > 1
            ? 'drag over one region and view its subsequences.'
            : 'use “Force load” if the track offers it and reopen this.'}
        </div>
      ) : sequenceTooLarge ? (
        <div>
          {/* "Reference sequence" and "the Download button" both came over from
              `GetSequenceDialog`, where the first is accurate and the second
              names a control that exists. Here it is every sample's row, not
              the reference's, and the control is a menu item — so the message
              described neither what was too big nor where to go next. */}
          Alignment too large to display ({samples.length} samples over {span}).
          Use &ldquo;Download as FASTA&rdquo; in the menu above.
        </div>
      ) : fasta ? (
        <SequenceDisplay
          model={model}
          alignment={fasta}
          colorBackground={settings.colorBackground}
          showSampleNames={settings.showSampleNames}
        />
      ) : null}
    </Paper>
  )
})

export default MafSequenceWidget
