import { fullConfSnapshot, readConfObject } from '@jbrowse/core/configuration'
import { svgTrackName } from '@jbrowse/core/svg/trackNames'
import { getSession } from '@jbrowse/core/util'
import { saveAs } from '@jbrowse/core/util/FileSaver'
import { getSnapshot } from '@jbrowse/mobx-state-tree'

import { exportTracksToR } from './rScript.ts'

import type { LinearGenomeViewModel } from '../model.ts'
import type { RExportTrack, Region } from './rScript.ts'
import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

/** The regions on screen, each displayed region cut to what the view shows of it. */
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

/** The view's assembly config as written. */
function assemblyOf(view: LinearGenomeViewModel) {
  const name = view.assemblyNames[0]
  const configuration: AnyConfigurationModel | undefined = name
    ? getSession(view).assemblyManager.get(name)?.configuration
    : undefined
  return configuration
    ? (getSnapshot(configuration) as Record<string, unknown>)
    : undefined
}

// The variant display drawing no genotype rows (none in the file, or hidden)
// states, as `recordsAlone`, its records as the feature track R reads them
// as: the height they draw at, and whether they fit into it whatever the
// track's `heightMode`.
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

// The tracks the screen draws, in the order it draws them, named as the SVG
// export names them: pinned first, minimized ones left out.
function tracksOf(view: LinearGenomeViewModel) {
  const session = getSession(view)
  const tracks: RExportTrack[] = []
  for (const track of [...view.pinnedTracks, ...view.unpinnedTracks]) {
    const display = track.displays[0]
    if (display && !track.minimized) {
      const { type, displayId, ...written } = getSnapshot(
        display.configuration,
      ) as Record<string, unknown>
      const { heightMode, height } = fullConfSnapshot(display.configuration)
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

/** The R script that redraws the tracks open in the view, over its visible regions. */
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

/**
 * Saves the view's R script, telling the user how to run it and what it leaves
 * out. Throws when
 * no open track has an R export, so the export dialog shows why.
 */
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
