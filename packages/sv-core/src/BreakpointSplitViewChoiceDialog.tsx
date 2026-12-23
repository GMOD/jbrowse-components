import { useState } from 'react'

import { Dialog, LabeledCheckbox } from '@jbrowse/core/ui'
import { parseBpString } from '@jbrowse/core/util'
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
import { ONE_ROW, STACKED_PANELS } from './labels.ts'
import {
  mergeStopsWithin,
  navToMultiLevelBreak,
} from './navToMultiLevelBreak.ts'
import { navToSingleLevelBreak } from './navToSingleLevelBreak.ts'
import { junctionFromFeature, walkBreakendChain } from './walkBreakendChain.ts'

import type { SvEvent } from './eventStops.ts'
import type { PanelStop } from './navToMultiLevelBreak.ts'
import type { Callset } from './navToSingleLevelBreak.ts'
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

/**
 * Scroll to a view the launch re-navigated, which the app does itself only for
 * a new one. Its embedded and automated pages stay put, as they do there.
 */
function scrollToView(id: string) {
  if (!navigator.webdriver && window.self === window.top) {
    document
      .querySelector(`[data-view-id="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ block: 'nearest' })
  }
}

function lociInOneView(count: number) {
  return `one linear genome view with ${count} loci side by side`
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
    callset,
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
    callset?: Callset
    stops?: PanelStop[]
  }) {
    // Shape and options share one screen, so the chosen shape stays visible, and
    // the next launch opens on it.
    const [viewType, setViewType] = useLocalStorage<'split' | 'single'>(
      'breakpointLayout',
      'single',
    )
    const [copyTracks, setCopyTracks] = useState(true)
    const [mirror, setMirror] = useState(true)
    const [focusOnBreakends, setFocusOnBreakends] = useState(true)
    // remembered, so a reader who declines it is not asked on every launch
    const [linkedReads, setLinkedReads] = useLocalStorage(
      'breakpointLinkReads',
      true,
    )
    // On by default: on an isolated junction the walk adds nothing.
    const [followChain, setFollowChain] = useState(true)
    const [openEvent, setOpenEvent] = useState(true)
    const [windowSize, setWindowSize] = useLocalStorage(
      'breakpointWindowSize',
      '5000',
    )

    const typedWindow = parseBpString(windowSize.replaceAll(' ', '')) ?? -1
    const validWindow = typedWindow >= 0
    const windowSizeNum = Math.max(0, typedWindow)
    // Given stops leave nothing to infer, and one locus is no row of them.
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
    const offersSingle = !given || panels.length >= 2
    const isSplitLevel = viewType === 'split' || !offersSingle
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
    const offersChain =
      !given && findJunctionsNear !== undefined && eventPanels === undefined

    const handleLaunch = () => {
      // `undefined`, not `[]`, with no view to copy from: `[]` is the reader's
      // answer and rebuilds; see `openOrReuseSplitView`.
      const tracks = view
        ? copyTracks
          ? getSnapshot(view.tracks)
          : []
        : undefined
      void (async () => {
        try {
          const assembly =
            await session.assemblyManager.requireAssembly(assemblyName)
          const start =
            offersChain && followChain
              ? junctionFromFeature(feature, assembly)
              : undefined
          const chain =
            eventPanels !== undefined && event
              ? eventChain(event, assembly.regions)
              : start && findJunctionsNear
                ? await walkBreakendChain({ start, findJunctionsNear })
                : stops && mergeStopsWithin(stops, windowSizeNum)
          await (isSplitLevel
            ? navToMultiLevelBreak({
                stableViewId,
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
                stableViewId,
                tracks,
                defaultTrackIds,
                windowSize: windowSizeNum,
                stops: chain,
                callset,
                linkedReads,
              }))
          if (stableViewId !== undefined) {
            scrollToView(stableViewId)
          }
        } catch (e) {
          console.error(e)
          session.notifyError(`${e}`, e)
        }
      })()
      handleClose()
    }

    return (
      <Dialog open onClose={handleClose} title="Show breakends">
        <DialogContent>
          <List>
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
                  primary={ONE_ROW}
                  secondary={
                    given
                      ? `Opens ${lociInOneView(panels.length)}`
                      : event && eventPanels
                        ? `Opens ${lociInOneView(eventPanels.length)}, the loci of ${event.label}`
                        : offersChain && followChain
                          ? 'Opens one linear genome view with the loci along the chain side by side'
                          : 'Opens one linear genome view with both breakends side by side'
                  }
                />
              </ListItemButton>
            ) : null}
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
                primary={STACKED_PANELS}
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

            {event && !given ? (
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

            {offersChain ? (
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
              <>
                <LabeledCheckbox
                  checked={focusOnBreakends}
                  label="Focus on breakends"
                  onChange={val => {
                    setFocusOnBreakends(val)
                  }}
                />
                <LabeledCheckbox
                  checked={linkedReads}
                  label="Link each read's pieces and mates"
                  onChange={val => {
                    setLinkedReads(val)
                  }}
                />
                <FormHelperText>
                  Turns on View as pairs for these reads wherever their track is
                  open.
                </FormHelperText>
              </>
            )}
          </FormGroup>

          <TextField
            label="Window size (bp)"
            value={windowSize}
            onChange={event => {
              setWindowSize(event.target.value)
            }}
            size="small"
            error={!validWindow}
            helperText={
              validWindow
                ? undefined
                : 'Enter a number of bases, such as 5000 or 5kb'
            }
            style={{ marginTop: 8, display: 'block' }}
          />
        </DialogContent>
        <DialogActions>
          <Button
            variant="contained"
            color="primary"
            disabled={!validWindow}
            onClick={handleLaunch}
          >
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
