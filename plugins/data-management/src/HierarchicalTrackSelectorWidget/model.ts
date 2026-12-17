import { getConf, readConfObject } from '@jbrowse/core/configuration'
import {
  getSession,
  isSessionModelWithConnectionEditing,
  isSessionModelWithWidgets,
  isSessionWithSessionTracks,
  isTrackContainer,
  localStorageGetJSON,
  localStorageGetStringArray,
  localStorageSetJSON,
  notEmpty,
} from '@jbrowse/core/util'
import { parseSearchQuery, searchMatcher } from '@jbrowse/core/util/searchText'
import { filterTracks, offeredTracks } from '@jbrowse/core/util/tracks'
import { ElementId } from '@jbrowse/core/util/types/mst'
import { addDisposer, destroy, types } from '@jbrowse/mobx-state-tree'
import { autorun, compareShallow, computed, observable, reaction } from 'mobx'

import { trackTableModelFactory } from '../TrackTable/trackTableModel.ts'
import { configScopedKey, keyConfigPostFix } from '../shared/configScopedKey.ts'
import { generateHierarchy } from './generateHierarchy.ts'
import { sortSources, treeOrder } from './sortUtils.ts'
import {
  categoryId,
  getAllTrackNodes,
  hintField,
  trackNodeSourceFor,
} from './util.ts'

import type {
  CategoryMode,
  TrackGroup,
  TreeNode,
  TreeRow,
  TreeTrackNode,
} from './types.ts'
import type PluginManager from '@jbrowse/core/PluginManager'
import type { AnyTrackConfig } from '@jbrowse/core/configuration'
import type { IBaseViewModel } from '@jbrowse/core/pluggableElementTypes'
import type { TrackContainer } from '@jbrowse/core/util'
import type { Instance } from '@jbrowse/mobx-state-tree'

const defaultItemHeight = 22
const categoryItemHeight = 40
const overscan = 20
const MAX_RECENTLY_USED = 10

// the group holding the config's own tracks, as opposed to a connection's
const mainGroupId = 'Tracks'

const listGroupNames = {
  favorites: 'Favorite tracks',
  recent: 'Recently used tracks',
} as const

// a category's mode before a filter forces it open, by id
type ModeOf = (id: string) => CategoryMode

function recentlyUsedK(assemblyNames: string[]) {
  return configScopedKey('recentlyUsedTracks', assemblyNames)
}

// this has a extra } at the end because that's how it was initially
// released
function favoritesK() {
  return `favoriteTracks-${keyConfigPostFix()}}`
}

function scopedK(name: string, assemblyNames: string[], viewType: string) {
  return [name, keyConfigPostFix(), assemblyNames.join(','), viewType].join('-')
}

function connectionCategoryId(connectionId: string) {
  return `connection-${connectionId}`
}

// A filter has to be able to reach a track inside a collapsed category or a
// folder, so an active query forces categories open, without disturbing the
// modes the user gets back when they clear the box. A category collapsed by
// default rather than by choice — a dormant connection, whose tracks aren't
// loaded — is exempt: clicking it is what loads it (see toggleCategory), and
// forcing it open would only draw an open arrow over an empty group
export function isFilterForcedOpen(item: TreeNode, filterActive: boolean) {
  return filterActive && !(item.type === 'category' && item.defaultCollapsed)
}

// The ids of the groups' top-level categories, and of the categories below
// them that directly hold a track
function categoryLevelsOf(groups: TrackGroup[]) {
  const topLevel = new Set<string>()
  const sub = new Set<string>()
  for (const { id, tracks } of groups) {
    for (const { categories } of tracks) {
      if (categories.length > 0) {
        topLevel.add(categoryId(id, categories[0]!))
      }
      if (categories.length > 1) {
        sub.add(categoryId(id, categories.join(',')))
      }
    }
  }
  return { topLevel, sub }
}

// A dormant connection's category is collapsed, whatever was stored for it,
// since expanding it is what loads it (see toggleCategory)
function resolveCategoryMode(
  item: TreeNode,
  modeOf: ModeOf,
  filterActive: boolean,
): CategoryMode {
  return item.type === 'category' && !isFilterForcedOpen(item, filterActive)
    ? item.defaultCollapsed
      ? 'collapsed'
      : modeOf(item.id)
    : 'expanded'
}

// one level of the tree in draw order — tracks, then folders, then expandable
// categories — each item paired with the mode it resolved to, so the caller
// doesn't resolve it a second time
function sortedTreeChildren(
  items: TreeNode[],
  modeOf: ModeOf,
  filterActive: boolean,
) {
  const tracks: { item: TreeNode; mode: CategoryMode }[] = []
  const folders: typeof tracks = []
  const categories: typeof tracks = []
  for (const item of items) {
    const mode = resolveCategoryMode(item, modeOf, filterActive)
    if (item.type === 'track') {
      tracks.push({ item, mode })
    } else if (mode === 'folder') {
      folders.push({ item, mode })
    } else {
      categories.push({ item, mode })
    }
  }
  return [...tracks, ...folders, ...categories]
}

// The rendered rows, in order, each with the height and offset the virtual
// scroller places it at. One walk produces the layout and the per-row
// presentation together, so the offset math and the row component can't drift
// apart. A folder is a track-height row whose children are not walked; only an
// expandable (non-folder) category gets the taller accordion styling.
function buildRows(
  children: TreeNode[],
  modeOf: ModeOf,
  filterActive: boolean,
) {
  const rows: TreeRow[] = []
  let top = 0
  function walk(items: TreeNode[], depth: number) {
    for (const { item, mode } of sortedTreeChildren(
      items,
      modeOf,
      filterActive,
    )) {
      const accordion = item.type === 'category' && mode !== 'folder'
      const height = accordion ? categoryItemHeight : defaultItemHeight
      rows.push({ item, mode, accordion, height, top, depth })
      top += height
      if (mode === 'expanded' && item.children.length > 0) {
        walk(item.children, depth + 1)
      }
    }
  }
  walk(children, 0)
  return rows
}

// Binary search: returns the index of the last row that starts at or before
// `offset`.
function findRowAtOffset(rows: TreeRow[], offset: number) {
  let lo = 0
  let hi = rows.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (rows[mid]!.top <= offset) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return Math.max(0, lo - 1)
}

export type TrackList = 'all' | 'favorites' | 'recent'

/**
 * #stateModel HierarchicalTrackSelectorWidget
 * Lists a view's available tracks as a tree of categories, with a filter box,
 * favorites and recently used tracks, and a group for each connection.
 */
export default function stateTreeFactory(pluginManager: PluginManager) {
  return types
    .model('HierarchicalTrackSelectorWidget', {
      /**
       * #property
       */
      id: ElementId,
      /**
       * #property
       */
      type: types.literal('HierarchicalTrackSelectorWidget'),

      /**
       * #property
       */
      view: types.safeReference(
        pluginManager.pluggableMstType('view', 'stateModel'),
      ),

      /**
       * #property
       * Which of the view's track containers this selector writes into, by id.
       * Absent — the usual case — means the view itself. A view owning several
       * track lists (the synteny view, one per level band) names one here; the
       * container is resolved through `view.trackContainerFor` rather than
       * referenced directly, because it isn't a view and so isn't a legal
       * target for the `view` reference above.
       */
      trackContainerId: types.maybe(types.string),
    })
    .volatile(() => ({
      /**
       * #volatile
       */
      favorites: localStorageGetStringArray(favoritesK()),
      /**
       * #volatile
       */
      recentlyUsed: [] as string[],
      /**
       * #volatile
       * the shopping cart, by trackId; `selection` resolves the configs
       */
      selectedTrackIds: [] as string[],
      /**
       * #volatile
       * the user's own per-category modes, where they differ from the
       * config's default (defaultCategoryModes). Collapsed and folder are
       * mutually exclusive by construction, so un-foldering a category can't
       * reveal a stale collapse underneath it
       */
      categoryMode: observable.map<string, CategoryMode>(),
      /**
       * #volatile
       * the view whose tracks the drawer shows as a table in place of the tree.
       * Keyed by view because every view's selector is this one widget, so
       * table mode opened for one view stays with it
       */
      tableViewId: undefined as string | undefined,
      /**
       * #volatile
       * the drawer width the table asks for, read by the session as
       * `preferredDrawerWidth` and never written into its saved width
       */
      tableDrawerWidth: undefined as number | undefined,
      /**
       * #volatile
       * the width the table slides out to over the views, showing every
       * column; undefined while it sits in the drawer
       */
      tableOverlayWidth: undefined as number | undefined,
      /**
       * #volatile
       * which tracks the tree and the table list: all of them, or only the
       * favorites or the recently used
       */
      trackList: 'all' as TrackList,
      /**
       * #volatile
       * the filter box, facet filters, sort and columns the tree and the
       * table share
       */
      trackTable: trackTableModelFactory().create(),
    }))
    .views(self => ({
      /**
       * #getter
       * the text in the filter box
       */
      get filterText() {
        return self.trackTable.filterText
      },
      /**
       * #getter
       * The track list this selector shows and writes into: the view itself,
       * or one of its containers when `trackContainerId` names one.
       */
      get trackContainer(): TrackContainer | undefined {
        const { view, trackContainerId } = self
        if (trackContainerId !== undefined) {
          return view?.trackContainerFor?.(trackContainerId)
        }
        return isTrackContainer(view) ? view : undefined
      },
      /**
       * #getter
       * whether the drawer shows this view's tracks as a table
       */
      get showTable() {
        return (
          self.tableViewId !== undefined && self.tableViewId === self.view?.id
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the drawer width the session draws while the table shows
       */
      get preferredDrawerWidth() {
        return self.showTable ? self.tableDrawerWidth : undefined
      },
      /**
       * #getter
       */
      get tableWide() {
        return self.showTable && self.tableOverlayWidth !== undefined
      },
      /**
       * #getter
       * the width the drawer's paper slides out to over the views
       */
      get overlayDrawerWidth() {
        return this.tableWide ? self.tableOverlayWidth : undefined
      },
    }))
    .views(self => {
      // a view hands back a new array of the same names whenever its displayed
      // regions change, and every track list below is derived from this one
      const assemblyNames = computed(
        () => self.trackContainer?.assemblyNames ?? [],
        { equals: compareShallow },
      )
      return {
        /**
         * #getter
         */
        get shownTrackIds() {
          return new Set<string>(
            self.trackContainer?.tracks.map(t => t.configuration.trackId),
          )
        },
        /**
         * #getter
         */
        get favoritesSet() {
          return new Set(self.favorites)
        },
        /**
         * #getter
         */
        get recentlyUsedSet() {
          return new Set(self.recentlyUsed)
        },
        /**
         * #getter
         */
        get assemblyNames(): string[] {
          return assemblyNames.get()
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       */
      setSelection(trackIds: string[]) {
        self.selectedTrackIds = [...new Set(trackIds)]
      },
      /**
       * #action
       */
      addToSelection(trackIds: string[]) {
        self.selectedTrackIds = [
          ...new Set([...self.selectedTrackIds, ...trackIds]),
        ]
      },
      /**
       * #action
       */
      removeFromSelection(trackIds: string[]) {
        const s = new Set(trackIds)
        self.selectedTrackIds = self.selectedTrackIds.filter(id => !s.has(id))
      },
      /**
       * #action
       */
      clearSelection() {
        self.selectedTrackIds = []
      },

      /**
       * #action
       */
      addToFavorites(trackId: string) {
        if (!self.favoritesSet.has(trackId)) {
          self.favorites = [...self.favorites, trackId]
        }
      },
      /**
       * #action
       */
      removeFromFavorites(trackId: string) {
        if (self.favoritesSet.has(trackId)) {
          self.favorites = self.favorites.filter(f => f !== trackId)
        }
      },
      /**
       * #action
       */
      clearFavorites() {
        self.favorites = []
      },
      /**
       * #action
       */
      setRecentlyUsed(str: string[]) {
        self.recentlyUsed = str
      },
      /**
       * #action
       */
      addToRecentlyUsed(id: string) {
        // re-using a track moves it to the most recent (end) slot
        const next = [...self.recentlyUsed.filter(f => f !== id), id]
        self.recentlyUsed = next.slice(-MAX_RECENTLY_USED)
      },
      /**
       * #action
       */
      clearRecentlyUsed() {
        self.recentlyUsed = []
      },
      /**
       * #action
       */
      setTrackList(trackList: TrackList) {
        self.trackList = trackList
      },
      /**
       * #action
       */
      setView(view: IBaseViewModel | undefined) {
        self.view = view
      },
      /**
       * #action
       */
      setTrackContainerId(id: string | undefined) {
        self.trackContainerId = id
      },
      /**
       * #action
       */
      setCategoryMode(id: string, mode: CategoryMode | undefined) {
        if (mode) {
          self.categoryMode.set(id, mode)
        } else {
          self.categoryMode.delete(id)
        }
      },
      /**
       * #action
       */
      clearCategoryModes() {
        self.categoryMode.clear()
      },
      /**
       * #action
       */
      clearFilterText() {
        self.trackTable.setFilterText('')
      },
      /**
       * #action
       */
      setFilterText(newText: string) {
        self.trackTable.setFilterText(newText)
      },
      /**
       * #action
       * shows this view's tracks as a table in the drawer, at the drawer's
       * current width
       * @param drawerWidth - the drawer column's width, measured by the caller;
       * absent when there is no drawer column (popped out, or a phone host),
       * and the table then asks for no width
       */
      openTable(drawerWidth?: number) {
        self.tableViewId = self.view?.id
        self.tableDrawerWidth = drawerWidth
      },
      /**
       * #action
       */
      closeTable() {
        self.tableViewId = undefined
        self.tableDrawerWidth = undefined
        self.tableOverlayWidth = undefined
      },
      /**
       * #action
       * slides the table out over the views to 80% of the room they share
       * with the drawer, or back into the drawer
       * @param availableWidth - the width the drawer and the views share;
       * absent slides it back
       */
      setTableWide(availableWidth?: number) {
        self.tableOverlayWidth =
          availableWidth === undefined
            ? undefined
            : Math.round(availableWidth * 0.8)
      },
      /**
       * #action
       * a drag of the drawer edge while the table is open resizes the table's
       * width, so closing it returns to the user's own
       */
      setPreferredDrawerWidth(width: number) {
        self.tableDrawerWidth = width
      },
    }))
    .actions(self => ({
      /**
       * #action
       * shows or hides a track, recording one it showed as recently used
       */
      async toggleTrack(trackId: string) {
        if (await self.trackContainer?.launchToggleTrack(trackId)) {
          self.addToRecentlyUsed(trackId)
        }
      },
    }))
    .views(self => ({
      /**
       * #method
       */
      isFavorite(trackId: string) {
        return self.favoritesSet.has(trackId)
      },
      /**
       * #method
       */
      isRecentlyUsed(trackId: string) {
        return self.recentlyUsedSet.has(trackId)
      },
    }))

    .views(self => ({
      /**
       * #getter
       * the tracks this view can be offered — its assemblies' sequence tracks,
       * then the session's list filtered to what it can draw
       */
      get configAndSessionTrackConfigurations() {
        return offeredTracks(getSession(self).tracks, self)
      },

      /**
       * #getter
       * a non-admin's added/copied tracks, which the tree groups under a
       * "Session tracks" category. Membership is the session's own list — the
       * source of truth — not a suffix baked into the trackId
       */
      get sessionTrackIds() {
        const session = getSession(self)
        return new Set(
          isSessionWithSessionTracks(session)
            ? session.sessionTracks.map(t => t.trackId)
            : [],
        )
      },
    }))
    .views(self => {
      // Resolved and sorted here rather than in generateHierarchy, so a
      // filterText keystroke reads no configs and re-sorts nothing
      function resolve(
        tracks: AnyTrackConfig[],
        sessionTrackIds = new Set<string>(),
      ) {
        const session = getSession(self)
        return treeOrder(
          sortSources(
            tracks.map(t =>
              trackNodeSourceFor(t, {
                session,
                isSessionTrack: sessionTrackIds.has(t.trackId),
              }),
            ),
            getConf(session, ['hierarchical', 'sort', 'trackNames']),
            getConf(session, ['hierarchical', 'sort', 'categories']),
          ),
        )
      }
      return {
        /**
         * #getter
         * the config's own and the session's tracks, resolved and sorted. Its
         * own getter, so a connection loading re-reads none of them
         */
        get mainGroupTracks() {
          return resolve(
            self.configAndSessionTrackConfigurations,
            self.sessionTrackIds,
          )
        },
        /**
         * #getter
         * the main group, then one group per connection config whether or not
         * it is loaded. A dormant connection has no tracks and defaults
         * collapsed; expanding it loads it (see toggleCategory)
         */
        get allTracks(): TrackGroup[] {
          const { connectionInstances = [], connections } = getSession(self)
          const liveByConnectionId = new Map(
            connectionInstances.map(c => [c.connectionId, c]),
          )
          return [
            {
              group: mainGroupId,
              id: mainGroupId,
              tracks: this.mainGroupTracks,
              defaultCollapsed: false,
              loading: false,
            },
            ...connections.map(conf => {
              const { connectionId } = conf
              const live = liveByConnectionId.get(connectionId)
              return {
                group: readConfObject(conf, 'name'),
                id: connectionCategoryId(connectionId),
                connectionId,
                tracks: live ? resolve(filterTracks(live.tracks, self)) : [],
                defaultCollapsed: !live,
                // a failed connect breaks the instance, which clears this too
                loading: live?.loading ?? false,
              }
            }),
          ]
        },

        /**
         * #method
         * the connection a top-level group's row may delete: any for an admin,
         * otherwise one the session itself holds, which is every connection
         * where the session and the config are one document
         */
        removableConnection(groupId: string) {
          const session = getSession(self)
          const connectionId = this.allTracks.find(
            g => g.id === groupId,
          )?.connectionId
          const connectionConf = session.connections.find(
            c => c.connectionId === connectionId,
          )
          return connectionConf &&
            isSessionModelWithConnectionEditing(session) &&
            (session.adminMode ||
              (session.sessionConnections?.includes(connectionConf) ?? true))
            ? connectionConf
            : undefined
        },

        /**
         * #getter
         * every track the view can display by trackId, in tree order; a
         * track in both the config and a connection resolves to the config's
         * copy, as the session's getTrackById does. A connection's tracks are
         * its live entries, before any edit.
         */
        get allTrackConfigurationMap() {
          const byId = new Map(
            this.allTracks.flatMap(g =>
              g.tracks.map(s => [s.conf.trackId, s.conf]),
            ),
          )
          for (const { conf } of this.mainGroupTracks) {
            byId.set(conf.trackId, conf)
          }
          return byId
        },
        /**
         * #getter
         * every track the view can display, once each, in tree order: what
         * the table selector, favorites and recently-used resolve against
         */
        get allTrackConfigurations() {
          return [...this.allTrackConfigurationMap.values()]
        },
      }
    })
    .views(self => ({
      /**
       * #getter
       * the ids of every group's top-level categories, and of the categories
       * below them that directly hold a track
       */
      get categoryLevels() {
        return categoryLevelsOf(self.allTracks)
      },
      /**
       * #getter
       * the mode the config gives each category it doesn't leave expanded,
       * by id. Derived from the current tracks, so a category that appears
       * later, or a connection's once it loads, gets its default too.
       * Session tracks are left out, so a track the user adds shows up in an
       * open category
       */
      get defaultCategoryModes() {
        const session = getSession(self)
        const collapse = ['hierarchical', 'defaultCollapsed'] as const
        const inMainGroup = (paths: string[]) =>
          paths.map(path => categoryId(mainGroupId, path))
        const { topLevel, sub } = categoryLevelsOf(
          self.allTracks.map(g =>
            g.id === mainGroupId
              ? {
                  ...g,
                  tracks: g.tracks.filter(
                    t => !self.sessionTrackIds.has(t.conf.trackId),
                  ),
                }
              : g,
          ),
        )
        const collapsed = [
          ...(getConf(session, [...collapse, 'topLevelCategories'])
            ? topLevel
            : []),
          ...(getConf(session, [...collapse, 'subCategories']) ? sub : []),
          ...inMainGroup(getConf(session, [...collapse, 'categoryNames'])),
        ]
        const folders = inMainGroup(
          getConf(session, ['hierarchical', 'defaultFolderCategories']),
        )
        return new Map<string, CategoryMode>([
          ...collapsed.map(id => [id, 'collapsed'] as const),
          // last, so a folder wins over a collapse of the same category
          ...folders.map(id => [id, 'folder'] as const),
        ])
      },
      /**
       * #method
       * a category's mode before a filter forces it open: the user's own
       * choice, else the config's default
       */
      categoryModeOf(id: string): CategoryMode {
        return (
          self.categoryMode.get(id) ??
          this.defaultCategoryModes.get(id) ??
          'expanded'
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the selected track configs, resolved from `selectedTrackIds` on read,
       * so a deleted track drops out and an edited one stays selected
       */
      get selection(): AnyTrackConfig[] {
        return self.selectedTrackIds
          .map(t => self.allTrackConfigurationMap.get(t))
          .filter(notEmpty)
      },
      /**
       * #getter
       * the selected trackIds that still resolve to a track
       */
      get selectionSet() {
        return new Set(this.selection.map(t => t.trackId))
      },
      /**
       * #method
       */
      isSelected(trackId: string) {
        return this.selectionSet.has(trackId)
      },
      /**
       * #getter
       * filters out tracks that are not in the favorites group
       */
      get favoriteTracks() {
        return self.favorites
          .map(t => self.allTrackConfigurationMap.get(t))
          .filter(notEmpty)
      },

      /**
       * #getter
       * filters out tracks that are not in the recently used group
       */
      get recentlyUsedTracks() {
        return self.recentlyUsed
          .map(t => self.allTrackConfigurationMap.get(t))
          .filter(notEmpty)
      },
      /**
       * #getter
       * the favorites in the order they were added, or the recently used
       * newest first; undefined when listing all
       */
      get listedTrackOrder() {
        return self.trackList === 'favorites'
          ? self.favorites
          : self.trackList === 'recent'
            ? self.recentlyUsed.toReversed()
            : undefined
      },
      /**
       * #getter
       * the track configs the tree and the table list, in the list's own order
       */
      get listedTrackConfigurations() {
        const order = this.listedTrackOrder
        return order
          ? order
              .map(id => self.allTrackConfigurationMap.get(id))
              .filter(notEmpty)
          : self.allTrackConfigurations
      },
      /**
       * #getter
       * what the tree and the table say when the list itself has no tracks;
       * favorites are kept across a config's genomes and views, so some may
       * be ones this view cannot show
       */
      get emptyListMessage() {
        const { trackList } = self
        return trackList === 'favorites'
          ? self.favorites.length > 0
            ? 'None of your favorite tracks can show in this view. Add one from a track’s menu.'
            : 'No favorite tracks yet. Add one from a track’s menu.'
          : trackList === 'recent'
            ? 'No recently used tracks yet.'
            : 'No tracks'
      },
    }))
    .views(self => ({
      /**
       * #getter
       * the trackIds whose searchText (name, categories, description and
       * metadata values) holds every term in the filter box;
       * undefined when the box holds no terms
       */
      get textKeptIds() {
        const matches = searchMatcher(self.filterText)
        return matches
          ? new Set(
              self.allTracks
                .flatMap(s => s.tracks)
                .filter(t => matches(t.searchText))
                .map(t => t.conf.trackId),
            )
          : undefined
      },
      /**
       * #getter
       * the terms a kept row must contain, which matchHint explains
       */
      get searchTerms() {
        return parseSearchQuery(self.filterText)
          .filter(term => !term.exclude)
          .map(term => term.text)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * a query, a facet filter or the favorites or recent list narrows the
       * tree, which forces categories open (isFilterForcedOpen)
       */
      get filterActive() {
        return self.trackTable.narrowed || self.trackList !== 'all'
      },
      /**
       * #getter
       * a connection's group is kept even when no track in it survives the
       * filter, since clicking it is what loads it; the config's own group
       * goes, so a filter that keeps nothing says so instead of drawing a
       * lone "Tracks" row
       */
      get hierarchy() {
        const { trackList } = self
        const { keptIds } = self.trackTable
        return {
          name: 'Root',
          id: 'Root',
          type: 'category' as const,
          children:
            trackList === 'all'
              ? self.allTracks.flatMap(s => {
                  const children = generateHierarchy(
                    s.tracks.filter(t => keptIds?.has(t.conf.trackId) ?? true),
                    s.id,
                  )
                  return s.connectionId || children.length > 0
                    ? [
                        {
                          name: s.group,
                          id: s.id,
                          type: 'category' as const,
                          nestingLevel: 0,
                          defaultCollapsed: s.defaultCollapsed,
                          loading: s.loading,
                          children,
                        },
                      ]
                    : []
                })
              : [
                  {
                    name: listGroupNames[trackList],
                    id: trackList,
                    type: 'category' as const,
                    nestingLevel: 0,
                    children: this.flatList,
                  },
                ],
        }
      },
      /**
       * #getter
       * the favorites or recently used tracks as a flat list in the list's own
       * order, newest first for recent, with no category tree; hierarchy puts
       * them under one group row named for the list
       */
      get flatList(): TreeNode[] {
        const { trackList, listedTrackOrder = [] } = self
        const { keptIds } = self.trackTable
        const sources = new Map(
          self.allTracks.flatMap(s => s.tracks.map(t => [t.conf.trackId, t])),
        )
        const tracks = listedTrackOrder
          .map(id => sources.get(id))
          .filter(notEmpty)
          .filter(t => keptIds?.has(t.conf.trackId) ?? true)
          .map(t => ({
            ...t,
            categories: [],
            hintFields: t.categories.length
              ? [
                  hintField(
                    'category',
                    t.categories.map(c => c.trim()).join(', '),
                  ),
                  ...t.hintFields,
                ]
              : t.hintFields,
          }))
        return generateHierarchy(tracks, trackList)
      },
    }))
    .views(self => ({
      /**
       * #getter
       * every rendered row, in order, with its height and scroll offset
       */
      get rows() {
        return buildRows(
          self.hierarchy.children,
          id => self.categoryModeOf(id),
          self.filterActive,
        )
      },
    }))
    .views(self => ({
      /**
       * #getter
       */
      get treeHeight() {
        const last = self.rows.at(-1)
        return last ? last.top + last.height : 0
      },
      /**
       * #method
       */
      visibleRange(height: number, scrollTop: number) {
        const { rows } = self
        return rows.length === 0
          ? { startIndex: 0, endIndex: -1 }
          : {
              startIndex: Math.max(
                0,
                findRowAtOffset(rows, scrollTop) - overscan,
              ),
              endIndex: Math.min(
                rows.length - 1,
                findRowAtOffset(rows, scrollTop + height) + overscan,
              ),
            }
      },
      /**
       * #getter
       * the tracks under each category row drawn as a folder, keyed by the
       * category's id. It reads the tree's structure alone, so showing or
       * hiding a track re-runs only folderCategoryStats' count
       */
      get folderTrackNodes() {
        const map = new Map<string, TreeTrackNode[]>()
        for (const { item, mode } of self.rows) {
          if (mode === 'folder' && item.type === 'category') {
            map.set(item.id, getAllTrackNodes(item))
          }
        }
        return map
      },
      /**
       * #getter
       * how many of each folder's tracks are shown, out of its total, keyed by
       * the category's id
       */
      get folderCategoryStats() {
        const stats = new Map<string, { active: number; total: number }>()
        const { shownTrackIds } = self
        for (const [id, trackNodes] of this.folderTrackNodes) {
          let active = 0
          for (const n of trackNodes) {
            if (shownTrackIds.has(n.trackId)) {
              active++
            }
          }
          stats.set(id, { active, total: trackNodes.length })
        }
        return stats
      },
    }))
    .actions(self => {
      // only a choice that differs from the config's default is stored, so
      // a later change to the config reaches every category the user left
      function choose(id: string, mode: CategoryMode) {
        const fallback = self.defaultCategoryModes.get(id) ?? 'expanded'
        self.setCategoryMode(id, mode === fallback ? undefined : mode)
      }
      return {
        /**
         * #action
         * the single gate on accordion state: a folder is a mode, not an
         * accordion that happens to be shut, so every collapse/expand — one
         * row, a bulk menu item, or "expand all" — passes it by
         */
        setCategoryCollapsed(id: string, collapsed: boolean) {
          if (self.categoryModeOf(id) !== 'folder') {
            choose(id, collapsed ? 'collapsed' : 'expanded')
          }
        },
        /**
         * #action
         * folder and collapsed are the same slot, so leaving folder mode
         * always yields an expanded category
         */
        setFolderCategory(id: string, isFolder: boolean) {
          choose(id, isFolder ? 'folder' : 'expanded')
        },
      }
    })
    .actions(self => ({
      /**
       * #action
       */
      collapseSubCategories() {
        for (const id of self.categoryLevels.sub) {
          self.setCategoryCollapsed(id, true)
        }
      },
      /**
       * #action
       */
      collapseTopLevelCategories() {
        for (const id of self.categoryLevels.topLevel) {
          self.setCategoryCollapsed(id, true)
        }
      },
      /**
       * #action
       * expanding a dormant connection's category loads the connection
       */
      toggleCategory(id: string) {
        const group = self.allTracks.find(g => g.id === id)
        const collapsed =
          !!group?.defaultCollapsed || self.categoryModeOf(id) === 'collapsed'
        self.setCategoryCollapsed(id, !collapsed)
        if (collapsed && group?.connectionId !== undefined) {
          getSession(self).hydrateConnection?.(group.connectionId)
        }
      },
    }))
    .actions(self => {
      // recentlyUsed and the category modes are scoped to the assemblies and
      // view type, known only once the view resolves. They save only into the
      // scope now loaded, so an assembly switch can't write one scope's state
      // under another's key, whichever autorun runs first
      let loadedScope: string | undefined

      function currentScope() {
        const { assemblyNames, view } = self
        return view ? `${assemblyNames.join(',')}|${view.type}` : ''
      }

      // The user's modes, persisted as the two lists they shipped as, so an
      // older build reads the user's choices back; it drops an expanded entry,
      // `[id, false]`, or reads it as expanded. It takes the `[]` of an
      // untouched visit as already visited, though, and skips its defaults
      function loadCategoryModes(assemblyNames: string[], viewType: string) {
        self.clearCategoryModes()
        for (const [id, collapsed] of localStorageGetJSON<[string, boolean][]>(
          scopedK('collapsedCategories', assemblyNames, viewType),
          [],
        )) {
          self.setCategoryMode(id, collapsed ? 'collapsed' : 'expanded')
        }
        // applied last: folder wins over a collapse recorded for the same
        // category, the two can't both be in effect
        for (const id of localStorageGetStringArray(
          scopedK('folderCategories', assemblyNames, viewType),
        )) {
          self.setCategoryMode(id, 'folder')
        }
      }

      function loadFromLocalStorage() {
        const { assemblyNames, view } = self
        self.setRecentlyUsed(
          localStorageGetStringArray(recentlyUsedK(assemblyNames)),
        )
        if (view) {
          loadCategoryModes(assemblyNames, view.type)
        }
        loadedScope = currentScope()
      }

      // one autorun per key, so another tab's stale copy of one setting is
      // only written back when that setting changes here
      function persist(write: () => void) {
        addDisposer(self, autorun(write))
      }

      return {
        beforeDestroy() {
          destroy(self.trackTable)
        },
        afterAttach() {
          const { trackTable } = self
          trackTable.setTextKeptIdsSource(() =>
            self.showTable ? undefined : self.textKeptIds,
          )
          addDisposer(
            self,
            reaction(
              () => self.assemblyNames,
              assemblyNames => {
                trackTable.setTrackSource(
                  () => self.listedTrackConfigurations,
                  getSession(self),
                  assemblyNames,
                  () => self.allTrackConfigurations,
                )
              },
              { fireImmediately: true, name: 'TrackSelectorTableSource' },
            ),
          )
          addDisposer(
            self,
            autorun(loadFromLocalStorage, { name: 'TrackSelectorInit' }),
          )
          addDisposer(
            self,
            autorun(
              function closeTableWhenClosed() {
                const session = getSession(self)
                if (
                  self.tableViewId !== undefined &&
                  isSessionModelWithWidgets(session) &&
                  !session.activeWidgets.has(self.id)
                ) {
                  self.closeTable()
                }
              },
              { name: 'TrackSelectorCloseTable' },
            ),
          )
          persist(() => {
            localStorageSetJSON(favoritesK(), self.favorites)
          })
          persist(() => {
            const { recentlyUsed, assemblyNames } = self
            if (currentScope() === loadedScope) {
              localStorageSetJSON(recentlyUsedK(assemblyNames), recentlyUsed)
            }
          })
          persist(() => {
            const { assemblyNames, view } = self
            const modes = [...self.categoryMode]
            if (view && currentScope() === loadedScope) {
              localStorageSetJSON(
                scopedK('collapsedCategories', assemblyNames, view.type),
                modes
                  .filter(([, m]) => m !== 'folder')
                  .map(([id, m]) => [id, m === 'collapsed']),
              )
              localStorageSetJSON(
                scopedK('folderCategories', assemblyNames, view.type),
                modes.filter(([, m]) => m === 'folder').map(([id]) => id),
              )
            }
          })
        },
      }
    })
}

export type HierarchicalTrackSelectorStateModel = ReturnType<
  typeof stateTreeFactory
>
export type HierarchicalTrackSelectorModel =
  Instance<HierarchicalTrackSelectorStateModel>
