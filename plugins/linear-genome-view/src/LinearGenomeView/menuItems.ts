import {
  Highlighter,
  TrackSelector as TrackSelectorIcon,
} from '@jbrowse/core/ui/Icons'
import {
  highlightListMenuItems,
  radioItems,
  subMenuIfAny,
} from '@jbrowse/core/ui/menuItems'
import { makeShowSubMenu } from '@jbrowse/core/ui/showSubMenu'
import {
  assembleLocStrings,
  getDialogHost,
  getEnv,
  getSession,
  isSessionWithAddSessionTrack,
  toLocale,
} from '@jbrowse/core/util'
import {
  basePaintedAt,
  computeMoveToLayout,
} from '@jbrowse/core/util/Base1DUtils'
import { copyText } from '@jbrowse/core/util/copyText'
import { renameIds } from '@jbrowse/core/util/types/mst'
import { getSnapshot } from '@jbrowse/mobx-state-tree'
import CenterFocusStrongIcon from '@mui/icons-material/CenterFocusStrong'
import ContentCopyIcon from '@mui/icons-material/ContentCopy'
import FitScreenIcon from '@mui/icons-material/FitScreen'
import FolderOpenIcon from '@mui/icons-material/FolderOpen'
import LabelIcon from '@mui/icons-material/Label'
import LaunchIcon from '@mui/icons-material/Launch'
import MenuOpenIcon from '@mui/icons-material/MenuOpen'
import OpenInNewIcon from '@mui/icons-material/OpenInNew'
import PhotoCameraIcon from '@mui/icons-material/PhotoCamera'
import SearchIcon from '@mui/icons-material/Search'
import SyncAltIcon from '@mui/icons-material/SyncAlt'
import ZoomInIcon from '@mui/icons-material/ZoomIn'

import { cytobandTrackMenuItems } from './cytobandTrack.ts'
import {
  ExportSvgDialog,
  GetSequenceDialog,
  RegionWidthEditorDialog,
  ReturnToImportFormDialog,
  SequenceSearchDialog,
} from './lazyDialogs.ts'
import {
  everyRegionMenuItems,
  showWholeGenomeLabel,
} from './showWholeGenome.ts'

import type { LinearGenomeViewModel } from './model.ts'
import type { BpOffset, ExportSvgOptions } from './types.ts'
import type { MenuItem } from '@jbrowse/core/ui'

const TRACK_LABEL_OPTIONS = [
  { value: 'overlapping', label: 'Overlapping' },
  { value: 'offset', label: 'Offset' },
  { value: 'hidden', label: 'Hidden' },
] as const

function showWholeGenomeMenuItems(self: LinearGenomeViewModel): MenuItem[] {
  const [assemblyName, ...others] = self.assemblyNames
  const assembly =
    assemblyName !== undefined && others.length === 0
      ? getSession(self).assemblyManager.get(assemblyName)
      : undefined
  return [
    {
      label: showWholeGenomeLabel(assembly),
      onClick: () => {
        self.showAllRegionsInAssembly()
      },
    },
    ...everyRegionMenuItems(assembly, () => {
      self.showEveryRegionInAssembly()
    }),
  ]
}

export function zoomMenuItems(self: LinearGenomeViewModel): MenuItem[] {
  return [
    ...[10, 50, 100].map(r => ({
      label: `Zoom in ${r}x`,
      onClick: () => {
        self.zoom(self.bpPerPx / r)
      },
    })),
    ...[10, 50, 100].map(r => ({
      label: `Zoom out ${r}x`,
      onClick: () => {
        self.zoom(self.bpPerPx * r)
      },
    })),
    ...showWholeGenomeMenuItems(self),
    {
      label: 'Custom zoom...',
      onClick: () => {
        getDialogHost(self).queueDialog(handleClose => [
          RegionWidthEditorDialog,
          { model: self, handleClose },
        ])
      },
    },
  ]
}

export function buildHighlightsSubMenuItems(
  self: LinearGenomeViewModel,
): MenuItem[] {
  const session = getSession(self)
  return [
    {
      label: 'Show highlights in all views',
      type: 'checkbox',
      checked: session.highlightsVisible,
      onClick: () => {
        session.setHighlightsVisible(!session.highlightsVisible)
      },
    },
    {
      label: 'Show highlight labels in all views',
      type: 'checkbox',
      checked: session.highlightLabelsVisible,
      onClick: () => {
        session.setHighlightLabelsVisible(!session.highlightLabelsVisible)
      },
    },
    ...highlightListMenuItems(session, getEnv(self).pluginManager),
  ]
}

/**
 * Build the main view menu items. A row stacked in another view has no import
 * form of its own, so only a top-level view offers the way back to one.
 */
export function buildMenuItems(self: LinearGenomeViewModel): MenuItem[] {
  if (!self.hasDisplayedRegions) {
    return []
  }
  const session = getSession(self)
  const menuItems: MenuItem[] = [
    {
      label: 'Open track selector',
      onClick: () => {
        self.activateTrackSelector()
      },
      icon: TrackSelectorIcon,
    },
    {
      label: self.isTopLevelView ? 'Export image...' : 'Export row image...',
      icon: PhotoCameraIcon,
      onClick: async () => {
        const { pageLayout } = await import('./svgcomponents/pageLayout.ts')
        session.queueDialog(handleClose => [
          ExportSvgDialog,
          {
            model: self,
            handleClose,
            figureLayout: {
              pageLayout: (opts: ExportSvgOptions) =>
                pageLayout({ node: self, views: [self] }, opts),
            },
            exportR: async (filename: string) => {
              const { saveRScript } =
                await import('./rExport/exportLinearView.ts')
              saveRScript(self, filename)
            },
          },
        ])
      },
    },
    ...(isSessionWithAddSessionTrack(session)
      ? [
          {
            label: 'Sequence search...',
            icon: SearchIcon,
            onClick: () => {
              session.queueDialog(handleClose => [
                SequenceSearchDialog,
                {
                  model: self,
                  handleClose,
                },
              ])
            },
          },
        ]
      : []),
    ...(self.isTopLevelView
      ? [
          {
            label: 'Return to import form',
            onClick: () => {
              session.queueDialog(handleClose => [
                ReturnToImportFormDialog,
                {
                  model: self,
                  handleClose,
                },
              ])
            },
            icon: FolderOpenIcon,
          },
        ]
      : []),
    ...(self.isTopLevelView && self.tracks.length
      ? [
          {
            label: 'Fit tracks to window',
            icon: FitScreenIcon,
            disabled: !self.scrollPortExcess,
            disabledHelpText: 'The tracks already fit',
            onClick: () => {
              self.fitTracksToWindow()
            },
          },
        ]
      : []),
    {
      label: 'Horizontally flip',
      icon: SyncAltIcon,
      onClick: () => {
        self.horizontallyFlip()
      },
    },
    ...makeShowSubMenu([
      ...showWholeGenomeMenuItems(self),
      {
        label: 'Show ruler only',
        type: 'checkbox',
        checked: self.scalebarOnly,
        onClick: () => {
          self.setScalebarOnly(!self.scalebarOnly)
        },
      },
      {
        label: 'Show header',
        type: 'checkbox',
        checked: !self.hideHeader,
        // opts out of the checkbox "stay open" default: with the header
        // hidden these same items are reachable from MiniControls, which this
        // row unmounts — leaving the menu anchored to a removed node
        keepMenuOpen: false,
        onClick: () => {
          self.setHideHeader(!self.hideHeader)
        },
      },
      {
        label: 'Show header overview',
        type: 'checkbox',
        checked: !self.hideHeaderOverview,
        onClick: () => {
          self.setHideHeaderOverview(!self.hideHeaderOverview)
        },
        disabled: self.hideHeader,
        disabledHelpText: 'Needs Show header',
      },
      ...(self.canShowCytobands
        ? [
            {
              label: 'Show ideogram',
              type: 'checkbox' as const,
              checked: self.showCytobands,
              onClick: () => {
                self.setShowCytobands(!self.showCytobands)
              },
              disabled: self.hideHeader || self.hideHeaderOverview,
              disabledHelpText: self.hideHeader
                ? 'Needs Show header'
                : 'Needs Show header overview',
            },
          ]
        : []),
      ...cytobandTrackMenuItems(self),
      {
        label: 'Show center line',
        type: 'checkbox',
        checked: self.showCenterLine,
        onClick: () => {
          self.setShowCenterLine(!self.showCenterLine)
        },
      },
      {
        label: 'Show gridlines',
        type: 'checkbox',
        checked: self.axisGrid,
        onClick: () => {
          self.setAxisGrid(!self.axisGrid)
        },
      },
      {
        label: 'Show track outlines',
        type: 'checkbox',
        checked: self.showTrackOutlines,
        onClick: () => {
          self.setShowTrackOutlines(!self.showTrackOutlines)
        },
      },
      ...(self.tracks.length === 0
        ? [
            {
              label: 'Show "No tracks active" message',
              type: 'checkbox' as const,
              checked: !self.hideNoTracksActive,
              onClick: () => {
                self.setHideNoTracksActive(!self.hideNoTracksActive)
              },
            },
          ]
        : []),
      { type: 'subHeader', label: 'Sequence' },
      {
        label: 'Show CDS reading frame colors',
        type: 'checkbox',
        checked: self.translation.frame,
        onClick: () => {
          self.setTranslationFrame(!self.translation.frame)
        },
      },
      {
        label: 'Show amino acids when zoomed in',
        type: 'checkbox',
        checked: self.translation.aminoAcids,
        onClick: () => {
          self.setTranslationAminoAcids(!self.translation.aminoAcids)
        },
      },
    ]),
    {
      label: 'Highlights',
      icon: Highlighter,
      subMenu: self.highlightsSubMenuItems(),
    },
    {
      label: 'Track labels',
      icon: LabelIcon,
      subMenu: radioItems(
        TRACK_LABEL_OPTIONS,
        self.effectiveTrackLabels,
        setting => {
          self.setTrackLabels(setting)
        },
      ),
    },
  ]

  return menuItems
}

/**
 * Open a copy of the view, tracks and their settings included, framed on the
 * span between two offsets. The same copy as the view menu's "Copy view", and
 * nothing links it back to the original.
 */
export function openSpanInNewView(
  view: LinearGenomeViewModel,
  start?: BpOffset,
  end?: BpOffset,
) {
  if (!start || !end) {
    return undefined
  }
  const { bpPerPx, offsetPx } = computeMoveToLayout(view, start, end)
  return getSession(view).addView(view.type, {
    ...renameIds(getSnapshot(view)),
    windowWidthBp: bpPerPx * view.width,
    windowStartBp: offsetPx * bpPerPx,
  })
}

/**
 * Build rubberband selection menu items. What a selection can open collects
 * under one "Launch" submenu, which sorts last, below any row a plugin appends
 * to the menu itself: a new linear genome view of the span first, then
 * `launchItems`, the plugin-supplied ones (`rubberBandLaunchMenuItems()`).
 *
 * The new view is a copy of this one, so only a top-level view offers it: a row
 * of a comparative view carries that view's framing, such as a hidden header.
 */
export function buildRubberBandMenuItems(
  self: LinearGenomeViewModel,
  launchItems: MenuItem[],
): MenuItem[] {
  // captured once here and used by the items below rather than re-read inside
  // their onClick: the menu's onClose runs first and may release the selection,
  // which would leave the click reading undefined and silently doing nothing
  const { leftOffset, rightOffset } = self
  // The same regions `Get sequence` fetches and `Zoom to region` navigates to,
  // named the way the header names what it is showing. Arithmetic on the two
  // offsets' `coord` cannot do this: `coord` is the POINT convention, so on a
  // reversed region it names neither the base painted at the pixel nor the ends
  // in ascending order, and a `leftRef === rightRef` test calls a selection
  // crossing a collapsed intron one range when it is two.
  const regions = self.getSelectedRegions(leftOffset, rightOffset)
  const rangeString = assembleLocStrings(regions)
  const launch: MenuItem[] = [
    ...(self.isTopLevelView
      ? [
          {
            label: 'Linear genome view',
            icon: OpenInNewIcon,
            onClick: () => {
              openSpanInNewView(self, leftOffset, rightOffset)
            },
          },
        ]
      : []),
    ...launchItems,
  ]

  return [
    {
      label: 'Zoom to region',
      icon: ZoomInIcon,
      onClick: () => {
        self.moveTo(leftOffset, rightOffset)
      },
    },
    {
      label: 'Get sequence...',
      icon: MenuOpenIcon,
      onClick: () => {
        getDialogHost(self).queueDialog(handleClose => [
          GetSequenceDialog,
          {
            model: self,
            regions,
            handleClose: () => {
              handleClose()
              self.setOffsets()
            },
          },
        ])
      },
    },
    {
      label: 'Copy range',
      icon: ContentCopyIcon,
      onClick: () => {
        void copyText(self, rangeString, 'range')
      },
    },
    {
      label: 'Highlight region',
      icon: Highlighter,
      onClick: () => {
        const session = getSession(self)
        for (const region of regions) {
          session.addHighlight(region)
        }
      },
    },
    ...subMenuIfAny({
      label: 'Launch',
      icon: LaunchIcon,
      priority: -1000,
      subMenu: launch,
    }),
  ]
}

/**
 * Build rubberband click menu items (single click on rubberband area)
 */
export function buildRubberbandClickMenuItems(
  self: LinearGenomeViewModel,
  clickOffset: BpOffset,
): MenuItem[] {
  const { refName, start, end, reversed, offset, index } = clickOffset
  if (refName === undefined || start === undefined || end === undefined) {
    return []
  }
  // `basePaintedAt`, not `coord`: `coord` is the point convention, which on a
  // reversed region names the base one PAST the one under the pointer — and at
  // the region's first column names a base off the end of the contig entirely.
  // Forward the two agree, so this only ever moves the reversed answer.
  //
  // The result is 0-based, which is what `centerAt` takes (it goes through
  // `bpToPx`); the label adds the 1 back.
  const coord0 = basePaintedAt({ start, end, reversed }, offset)
  const locString = `${refName}:${toLocale(coord0 + 1)}`
  return [
    {
      label: 'Center view here',
      icon: CenterFocusStrongIcon,
      onClick: () => {
        self.centerAt(coord0, refName, index)
      },
    },
    {
      label: 'Zoom to base level',
      icon: ZoomInIcon,
      onClick: () => {
        self.zoomTo(self.minBpPerPx)
        self.centerAt(coord0, refName, index)
      },
    },
    {
      label: `Copy coordinate (${locString})`,
      icon: ContentCopyIcon,
      onClick: () => {
        void copyText(self, locString, 'coordinate')
      },
    },
  ]
}
