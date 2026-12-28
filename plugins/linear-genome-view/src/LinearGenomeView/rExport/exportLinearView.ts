import { fullConfSnapshot, readConfObject } from '@jbrowse/core/configuration'
import { svgTrackName } from '@jbrowse/core/svg/trackNames'
import { getSession } from '@jbrowse/core/util'
import { saveAs } from '@jbrowse/core/util/FileSaver'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import { exportTracksToR } from './rScript.ts'

import type { LinearGenomeViewModel } from '../model.ts'
import type { RExportTrack, Region } from './rScript.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

function viewRegions(view: LinearGenomeViewModel): Region[] {
  const blocks = view.dynamicBlocks.contentBlocks
  if (blocks.length === 0) {
    return view.displayedRegions.map(r => ({
      refName: r.refName,
      start: Math.floor(r.start),
      end: Math.ceil(r.end),
    }))
  }
  const byRegion = new Map<number, Region>()
  for (const block of blocks) {
    const key = block.displayedRegionIndex ?? -1
    const held = byRegion.get(key)
    if (held?.refName === block.refName) {
      held.start = Math.min(held.start, Math.floor(block.start))
      held.end = Math.max(held.end, Math.ceil(block.end))
    } else {
      byRegion.set(key, {
        refName: block.refName,
        start: Math.floor(block.start),
        end: Math.ceil(block.end),
      })
    }
  }
  return [...byRegion.values()]
}

function assemblyOf(view: LinearGenomeViewModel) {
  const name = view.assemblyNames[0]
  const configuration: AnyConfigurationModel | undefined = name
    ? getSession(view).assemblyManager.get(name)?.configuration
    : undefined
  return configuration
    ? (getSnapshot(configuration) as Record<string, unknown>)
    : undefined
}

export function recordsDrawnAlone(display: object) {
  const alone = 'recordsAlone' in display ? display.recordsAlone : undefined
  return typeof alone === 'object' &&
    alone !== null &&
    'height' in alone &&
    typeof alone.height === 'number' &&
    'fits' in alone &&
    typeof alone.fits === 'boolean'
    ? { height: alone.height, fits: alone.fits }
    : undefined
}

// `TrackHeightMixin.requestedHeight`: the slot's but in a split view, whose
// panels keep their own
function requestedHeightOf(display: object, slotHeight: unknown) {
  return 'requestedHeight' in display ? display.requestedHeight : slotHeight
}

export function tracksOf(view: LinearGenomeViewModel) {
  const session = getSession(view)
  const tracks: RExportTrack[] = []
  for (const track of [...view.pinnedTracks, ...view.unpinnedTracks]) {
    const display = track.displays[0]
    if (display && !track.minimized) {
      const { type, displayId, ...written } = getSnapshot(
        display.configuration,
      ) as Record<string, unknown>
      const { heightMode, height: slotHeight } = fullConfSnapshot(
        display.configuration,
      )
      const height = requestedHeightOf(display, slotHeight)
      if (height === undefined) {
        delete written.height
      } else if (height !== slotHeight) {
        written.height = height
      }
      const records = recordsDrawnAlone(display)
      tracks.push({
        trackId: track.configuration.trackId,
        trackName: svgTrackName(track, session),
        displayType: display.type,
        adapter: readConfObject(track.configuration, 'adapter'),
        display: written,
        heightMode: records?.fits ? 'fit' : heightMode,
        height: records ? records.height : height,
        recordsOnly: records !== undefined,
      })
    }
  }
  return tracks
}

export function exportLinearViewToR(view: LinearGenomeViewModel, out?: string) {
  return exportTracksToR({
    tracks: tracksOf(view),
    regions: viewRegions(view),
    assembly: assemblyOf(view),
    bpPerPx: view.bpPerPx,
    colorByFrame: view.translation.frame,
    showAminoAcids: view.translation.aminoAcids,
    out,
    notes: view.displayedRegions.some(r => r.reversed)
      ? ['view: shown right to left, where the figure runs left to right']
      : [],
  })
}

export function saveRScript(view: LinearGenomeViewModel, filename: string) {
  const { script, notes } = exportLinearViewToR(view)
  if (script) {
    saveAs(new Blob([script], { type: 'text/plain;charset=utf-8' }), filename)
    const noteCount = notes.length
      ? ` It carries ${notes.length} note${notes.length === 1 ? '' : 's'} in its header.`
      : ''
    getSession(view).notify(
      `Saved ${filename}. Open it in RStudio and click Source, or run it with Rscript in a terminal.${noteCount}`,
      'info',
    )
  } else {
    throw new Error(`No open track has an R export. ${notes.join('; ')}`)
  }
}
