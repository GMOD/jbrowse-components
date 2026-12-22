import { lazy } from 'react'

import {
  CascadingMenuButton,
  PluggableComponent,
  SanitizedHTML,
} from '@jbrowse/core/ui'
import {
  getDialogHost,
  getEnv,
  getSession,
  isSessionModelWithConnectionEditing,
} from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import ArrowDropDownIcon from '@mui/icons-material/ArrowDropDown'
import ArrowRightIcon from '@mui/icons-material/ArrowRight'
import FolderIcon from '@mui/icons-material/Folder'
import { CircularProgress, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import { setTracksShown } from '../../../TrackTable/tableSelection.ts'
import { isFilterForcedOpen } from '../../model.ts'
import {
  getAllSubcategories,
  getAllTrackNodes,
  isUnsupported,
} from '../../util.ts'
import MoreHorizGlyph from './MoreHorizGlyph.tsx'
import { useMenuGuardedClick } from './useMenuGuardedClick.ts'

import type { HierarchicalTrackSelectorModel } from '../../model.ts'
import type {
  CategoryMode,
  TreeCategoryNode,
  TreeTrackNode,
} from '../../types.ts'

// #region folderDialogProps
export interface FolderDialogProps {
  model: HierarchicalTrackSelectorModel
  /** e.g. "Tracks-Wiggle,My Subcategory" */
  categoryId: string
  /** display name of the category */
  title: string
  /** flat list of every track node under this category, recursively */
  subtracks: TreeTrackNode[]
  handleClose: () => void
}
// #endregion

declare module '@jbrowse/core/PluginManager' {
  interface ExtensionPointRegistry {
    'TrackSelector-folderDialog': ComponentSlot<FolderDialogProps>
  }
}

const DefaultFolderDialog = lazy(() => import('../DefaultFolderDialog.tsx'))
const DeleteConnectionDialog = lazy(
  () => import('../dialogs/DeleteConnectionDialog.tsx'),
)

// resolves TrackSelector-folderDialog at render time (consistent with all other
// component extension points) rather than evaluating the point by hand; queued
// into the session dialog stack, which provides its own Suspense boundary
const FolderDialog = observer(function FolderDialog(props: FolderDialogProps) {
  const { pluginManager } = getEnv(props.model)
  return (
    <PluggableComponent
      pluginManager={pluginManager}
      /** #extensionPoint TrackSelector-folderDialog | sync | Replace the dialog shown when a folder category is clicked */
      name="TrackSelector-folderDialog"
      component={DefaultFolderDialog}
      props={props}
    />
  )
})

const useStyles = makeStyles()(theme => ({
  contrastColor: {
    color: theme.palette.tertiary.contrastText,
  },
  accordionText: {
    margin: 'auto 0',
    width: '100%',
    '& a': {
      color: 'inherit',
    },
  },
  arrow: {
    verticalAlign: 'middle',
  },
  folderLabel: {
    display: 'flex',
    alignItems: 'center',
    marginRight: 0,
    '&:hover': {
      backgroundColor: theme.palette.action.selected,
    },
  },
  menuButton: {
    padding: 0,
  },
  countBadge: {
    marginLeft: 4,
    opacity: 0.7,
  },
  spinner: {
    marginLeft: 4,
    verticalAlign: 'middle',
  },
}))

function subcategoryCollapseMenuItems(
  model: HierarchicalTrackSelectorModel,
  item: TreeCategoryNode,
) {
  // a filter pins categories open, and leaves out the ones it emptied
  const subcategoryIds = model.filterActive ? [] : getAllSubcategories(item)
  const suffix = item.nestingLevel === 0 ? ' categories' : ' subcategories'
  return subcategoryIds.length > 0
    ? [
        {
          label: `Collapse all${suffix}`,
          onClick: () => {
            model.setCategoriesCollapsed(subcategoryIds, true)
          },
        },
        {
          label: `Expand all${suffix}`,
          onClick: () => {
            model.setCategoriesCollapsed(subcategoryIds, false)
          },
        },
      ]
    : []
}

function removeConnectionMenuItems(
  model: HierarchicalTrackSelectorModel,
  item: TreeCategoryNode,
) {
  const session = getSession(model)
  const connectionConf =
    item.nestingLevel === 0 ? model.removableConnection(item.id) : undefined
  return connectionConf && isSessionModelWithConnectionEditing(session)
    ? [
        {
          label: 'Delete connection...',
          onClick: () => {
            getDialogHost(model).queueDialog(handleClose => [
              DeleteConnectionDialog,
              {
                deleteDialogDetails: { name: item.name, connectionConf },
                session,
                handleClose,
              },
            ])
          },
        },
      ]
    : []
}

// Reads the mode before a filter forces it open, so a folder that an active
// filter has forced open still offers "Show as list". A top-level group
// row (a connection, or the config's own tracks) is what lazily loads a
// connection when clicked, so it can never become a folder.
function folderModeMenuItems(
  model: HierarchicalTrackSelectorModel,
  item: TreeCategoryNode,
) {
  const isFolder = model.categoryModeOf(item.id) === 'folder'
  return item.nestingLevel > 0
    ? [
        {
          label: isFolder ? 'Show as list' : 'Show as folder',
          onClick: () => {
            model.setFolderCategory(item.id, !isFolder)
          },
        },
      ]
    : []
}

// Menu items shared by folder-mode and normal-mode category labels. Each row
// shows only when it would change something for the category's tracks
function categoryTrackMenuItems(
  model: HierarchicalTrackSelectorModel,
  item: TreeCategoryNode,
) {
  const trackNodes = getAllTrackNodes(item)
  const ids = trackNodes.map(n => n.trackId)
  const { selectionSet, shownTrackIds } = model
  // an unsupported track's checkbox is disabled, so Show all and Add to
  // selection skip it too
  const supported = trackNodes
    .filter(n => !isUnsupported(n.name))
    .map(n => n.trackId)
  const showable = supported.filter(id => !shownTrackIds.has(id))
  return [
    ...(supported.some(id => !selectionSet.has(id))
      ? [
          {
            label: 'Add to selection',
            onClick: () => {
              model.addToSelection(supported)
            },
          },
        ]
      : []),
    ...(ids.some(id => selectionSet.has(id))
      ? [
          {
            label: 'Remove from selection',
            onClick: () => {
              model.removeFromSelection(ids)
            },
          },
        ]
      : []),
    ...(showable.length > 0
      ? [
          {
            label: 'Show all',
            onClick: () => {
              setTracksShown(model, showable, true)
            },
          },
        ]
      : []),
    ...(ids.some(id => shownTrackIds.has(id))
      ? [
          {
            label: 'Hide all',
            onClick: () => {
              setTracksShown(model, ids, false)
            },
          },
        ]
      : []),
  ]
}

// a group row has the Tree | Table toggle for that
function openAsTableMenuItems(
  model: HierarchicalTrackSelectorModel,
  item: TreeCategoryNode,
) {
  return item.nestingLevel > 0
    ? [
        {
          label: 'Open as table...',
          onClick: () => {
            openFolderDialog(model, item)
          },
        },
      ]
    : []
}

function openFolderDialog(
  model: HierarchicalTrackSelectorModel,
  item: TreeCategoryNode,
) {
  const subtracks = getAllTrackNodes(item)
  getDialogHost(model).queueDialog(handleClose => [
    FolderDialog,
    {
      model,
      categoryId: item.id,
      title: item.name,
      subtracks,
      handleClose,
    },
  ])
}

const FolderCategoryLabel = observer(function FolderCategoryLabel({
  item,
  model,
}: {
  item: TreeCategoryNode
  model: HierarchicalTrackSelectorModel
}) {
  const { classes } = useStyles()
  const { name, id } = item
  const stats = model.folderCategoryStats.get(id)
  const { setMenuOpen, guard } = useMenuGuardedClick()

  return (
    <div
      className={classes.folderLabel}
      onClick={() => {
        guard(() => {
          openFolderDialog(model, item)
        })
      }}
    >
      <FolderIcon fontSize="small" color="primary" />
      <span data-testid={`htsCategory-${name}`}>
        <SanitizedHTML html={name} />
      </span>
      {/* shown even at zero: an empty folder and a full one with nothing
      turned on are otherwise indistinguishable */}
      {stats ? (
        <span className={classes.countBadge}>
          ({stats.active}/{stats.total})
        </span>
      ) : null}
      <CascadingMenuButton
        className={classes.menuButton}
        data-testid={`htsCategoryMenu-${name}`}
        // no "Open as table..." — that is what clicking the row
        // does — and no subcategory items, since a folder draws none of them
        menuItems={() => [
          ...folderModeMenuItems(model, item),
          ...categoryTrackMenuItems(model, item),
        ]}
        stopPropagation
        setOpen={open => {
          setMenuOpen(open)
        }}
      >
        <MoreHorizGlyph />
      </CascadingMenuButton>
    </div>
  )
})

const NormalCategoryLabel = observer(function NormalCategoryLabel({
  item,
  model,
  expanded,
}: {
  item: TreeCategoryNode
  model: HierarchicalTrackSelectorModel
  expanded: boolean
}) {
  const { classes } = useStyles()
  const { name, id } = item
  const { setMenuOpen, guard } = useMenuGuardedClick()
  // an active filter pins categories open, so a click here would rewrite the
  // stored mode with no visible effect
  const pinnedOpen = isFilterForcedOpen(item, model.filterActive)
  // an empty group row, such as a dormant connection of the site's config or an
  // empty Favorites list, has no menu item to offer
  const hasMenu =
    item.nestingLevel > 0 ||
    item.children.length > 0 ||
    model.removableConnection(id) !== undefined

  return (
    <div
      className={classes.accordionText}
      onClick={() => {
        guard(() => {
          if (!pinnedOpen) {
            model.toggleCategory(id)
          }
        })
      }}
    >
      <Typography data-testid={`htsCategory-${name}`}>
        {expanded ? (
          <ArrowDropDownIcon className={classes.arrow} />
        ) : (
          <ArrowRightIcon className={classes.arrow} />
        )}
        <SanitizedHTML html={name} />
        {item.loading ? (
          <CircularProgress size={12} className={classes.spinner} />
        ) : null}
        {hasMenu ? (
          <CascadingMenuButton
            data-testid={`htsCategoryMenu-${name}`}
            menuItems={() => [
              ...folderModeMenuItems(model, item),
              ...openAsTableMenuItems(model, item),
              ...categoryTrackMenuItems(model, item),
              ...subcategoryCollapseMenuItems(model, item),
              ...removeConnectionMenuItems(model, item),
            ]}
            className={classes.contrastColor}
            stopPropagation
            setOpen={open => {
              setMenuOpen(open)
            }}
          >
            <MoreHorizGlyph />
          </CascadingMenuButton>
        ) : null}
      </Typography>
    </div>
  )
})

const TrackCategory = observer(function TrackCategory({
  item,
  model,
  mode,
}: {
  item: TreeCategoryNode
  model: HierarchicalTrackSelectorModel
  mode: CategoryMode
}) {
  return mode === 'folder' ? (
    <FolderCategoryLabel item={item} model={model} />
  ) : (
    <NormalCategoryLabel
      item={item}
      model={model}
      expanded={mode === 'expanded'}
    />
  )
})

export default TrackCategory
