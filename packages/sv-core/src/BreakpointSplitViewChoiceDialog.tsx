import { useState } from 'react'

import { Dialog, LabeledCheckbox } from '@jbrowse/core/ui'
import { useLocalStorage } from '@jbrowse/core/util/hooks'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import {
  Button,
  DialogActions,
  DialogContent,
  FormGroup,
  FormHelperText,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  TextField,
} from '@mui/material'
import { observer } from 'mobx-react'

import { distinctJunctions, eventStops } from './eventStops.ts'
import {
  mergeStopsWithin,
  navToMultiLevelBreak,
} from './navToMultiLevelBreak.ts'
import { navToSingleLevelBreak } from './navToSingleLevelBreak.ts'
import { junctionEnds } from './util.ts'
import { junctionFromFeature, walkBreakendChain } from './walkBreakendChain.ts'

import type { SvEvent } from './eventStops.ts'
import type { PanelStop } from './navToMultiLevelBreak.ts'
import type { BreakpointSplitViewHost } from './util.ts'
import type { FindJunctionsNear } from './walkBreakendChain.ts'
import type { Feature } from '@jbrowse/core/util'
import type { LinearGenomeViewModel } from '@jbrowse/plugin-linear-genome-view'

const SplitLevelIcon = observer(function SplitLevelIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24">
      <rect x="2" y="3" width="20" height="8" rx="1" fill="currentColor" />
      <rect x="2" y="13" width="20" height="8" rx="1" fill="currentColor" />
    </svg>
  )
})

const SingleLevelIcon = observer(function SingleLevelIcon() {
  return (
    <svg width="24" height="24" viewBox="0 0 24 24">
      <rect x="2" y="8" width="20" height="8" rx="1" fill="currentColor" />
    </svg>
  )
})

function stackedViews(count: number) {
  return `${count} stacked linear genome view${count === 1 ? '' : 's'}`
}

const BreakpointSplitViewChoiceDialog = observer(
  function BreakpointSplitViewChoiceDialog({
    session,
    handleClose,
    feature,
    assemblyName,
    stableViewId,
    view,
    findJunctionsNear,
    event,
    defaultTrackIds,
    stops,
  }: {
    session: BreakpointSplitViewHost
    handleClose: () => void
    feature: Feature
    view?: LinearGenomeViewModel
    assemblyName: string
    stableViewId?: string
    findJunctionsNear?: FindJunctionsNear
    event?: SvEvent
    defaultTrackIds?: string[]
    stops?: PanelStop[]
  }) {
    // Shape and options share one screen, so the chosen shape stays visible.
    const [viewType, setViewType] = useState<'split' | 'single'>('split')
    const [copyTracks, setCopyTracks] = useState(true)
    const [mirror, setMirror] = useState(true)
    const [focusOnBreakends, setFocusOnBreakends] = useState(true)
    // On by default: on an isolated junction the walk adds nothing.
    const [followChain, setFollowChain] = useState(true)
    const [openEvent, setOpenEvent] = useState(true)
    const [windowSize, setWindowSize] = useLocalStorage(
      'breakpointWindowSize',
      '5000',
    )

    const windowSizeNum = Math.max(0, Number(windowSize) || 0)
    // Given stops leave nothing to infer; past two panels, or short of two
    // placed ends, there is no single row to lay them on.
    const assembly = session.assemblyManager.get(assemblyName)
    const isPlaced = ({ refName }: { refName: string }) =>
      !assembly?.regions ||
      assembly.getRegionForRefName(assembly.getCanonicalRefName2(refName)) !==
        undefined
    const placed =
      stops !== undefined && stops.length > 0
        ? stops.filter(isPlaced)
        : undefined
    const panels = placed && mergeStopsWithin(placed, windowSizeNum)
    const given = placed !== undefined && panels !== undefined
    const ends = given ? junctionEnds(feature) : undefined
    const offersSingle =
      !given ||
      (panels.length <= 2 &&
        placed.length >= 2 &&
        ends !== undefined &&
        isPlaced(ends.own) &&
        isPlaced(ends.mate))
    const isSplitLevel = viewType === 'split' || !offersSingle
    // Events and chains are stacked-only: a single row frames the record's own
    // pair.
    const eventChain = (e: SvEvent, regions: { refName: string }[] = []) =>
      eventStops(
        e.junctions,
        windowSizeNum,
        regions.map(r => r.refName),
      )
    const eventPanels =
      !given && event !== undefined && openEvent
        ? eventChain(event, assembly?.regions).filter(isPlaced)
        : undefined
    const opensEvent = eventPanels !== undefined && isSplitLevel
    const offersChain =
      !given && findJunctionsNear !== undefined && eventPanels === undefined
    const canFollowChain = offersChain && isSplitLevel

    const handleLaunch = () => {
      // `undefined`, not `[]`, with no view to copy from: `[]` is the reader's
      // answer and rebuilds; see `openOrReuseSplitView`.
      const tracks = view
        ? copyTracks
          ? getSnapshot(view.tracks)
          : []
        : undefined
      const suffixedId = (suffix: string) =>
        stableViewId === undefined ? undefined : `${stableViewId}_${suffix}`
      void (async () => {
        try {
          const assembly =
            await session.assemblyManager.requireAssembly(assemblyName)
          const start =
            canFollowChain && followChain
              ? junctionFromFeature(feature, assembly)
              : undefined
          const chain =
            opensEvent && event
              ? eventChain(event, assembly.regions)
              : start && findJunctionsNear
                ? await walkBreakendChain({ start, findJunctionsNear })
                : stops && mergeStopsWithin(stops, windowSizeNum)
          await (isSplitLevel
            ? navToMultiLevelBreak({
                stableViewId: suffixedId('multilevel'),
                session,
                tracks,
                defaultTrackIds,
                mirror,
                feature,
                assemblyName,
                windowSize: windowSizeNum,
                stops: chain,
              })
            : navToSingleLevelBreak({
                feature,
                assemblyName,
                focusOnBreakends,
                session,
                stableViewId: suffixedId('singlelevel'),
                tracks,
                defaultTrackIds,
                windowSize: windowSizeNum,
              }))
        } catch (e) {
          console.error(e)
          session.notifyError(`${e}`, e)
        }
      })()
      handleClose()
    }

    return (
      <Dialog open onClose={handleClose} title="Open breakpoint split view">
        <DialogContent>
          <List>
            <ListItemButton
              selected={isSplitLevel}
              onClick={() => {
                setViewType('split')
              }}
            >
              <ListItemIcon>
                <SplitLevelIcon />
              </ListItemIcon>
              <ListItemText
                primary="Split level (top/bottom)"
                secondary={
                  given
                    ? `Opens ${stackedViews(panels.length)}, one per locus the read visits`
                    : event && eventPanels
                      ? `Opens ${stackedViews(eventPanels.length)}, one per locus of ${event.label}`
                      : offersChain && followChain
                        ? 'Opens stacked linear genome views, one per locus along the chain'
                        : 'Opens two stacked linear genome views, one for each breakend'
                }
              />
            </ListItemButton>
            {offersSingle ? (
              <ListItemButton
                selected={!isSplitLevel}
                onClick={() => {
                  setViewType('single')
                }}
              >
                <ListItemIcon>
                  <SingleLevelIcon />
                </ListItemIcon>
                <ListItemText
                  primary="Single level (single row)"
                  secondary="Opens one linear genome view spanning both breakends"
                />
              </ListItemButton>
            ) : null}
          </List>
          <FormGroup>
            {view ? (
              <LabeledCheckbox
                checked={copyTracks}
                label="Copy tracks into the new view"
                onChange={val => {
                  setCopyTracks(val)
                }}
              />
            ) : null}

            {event && !given && isSplitLevel ? (
              <>
                <LabeledCheckbox
                  checked={openEvent}
                  label={`Open every locus of ${event.label}`}
                  onChange={val => {
                    setOpenEvent(val)
                  }}
                />
                <FormHelperText>
                  The caller grouped {distinctJunctions(event.junctions).length}{' '}
                  junctions under this event.
                </FormHelperText>
              </>
            ) : null}

            {canFollowChain ? (
              <>
                <LabeledCheckbox
                  checked={followChain}
                  label="Follow further breakends at each end"
                  onChange={val => {
                    setFollowChain(val)
                  }}
                />
                {/* the records alone cannot settle the route. ADR-140 */}
                <FormHelperText>
                  Infers the route from how close breakends sit in the callset,
                  and stops where two continuations are open.
                </FormHelperText>
              </>
            ) : null}

            {isSplitLevel ? (
              view && copyTracks ? (
                <LabeledCheckbox
                  checked={mirror}
                  label="Mirror the copied tracks"
                  onChange={val => {
                    setMirror(val)
                  }}
                />
              ) : null
            ) : (
              <LabeledCheckbox
                checked={focusOnBreakends}
                label="Focus on breakends"
                onChange={val => {
                  setFocusOnBreakends(val)
                }}
              />
            )}
          </FormGroup>

          <TextField
            label="Window size (bp)"
            value={windowSize}
            onChange={event => {
              setWindowSize(event.target.value)
            }}
            size="small"
            style={{ marginTop: 8, display: 'block' }}
          />
        </DialogContent>
        <DialogActions>
          <Button variant="contained" color="primary" onClick={handleLaunch}>
            Open
          </Button>
          <Button variant="contained" color="secondary" onClick={handleClose}>
            Cancel
          </Button>
        </DialogActions>
      </Dialog>
    )
  },
)

export default BreakpointSplitViewChoiceDialog
