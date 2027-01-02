import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import {
  getSession,
  isSessionModelWithConnectionEditing,
  isSessionWithPublishTrackConf,
} from '@jbrowse/core/util'
import { canonicalTrackId } from '@jbrowse/core/util/tracks'
import MenuIcon from '@mui/icons-material/Menu'
import { observer } from 'mobx-react'

import {
  showAddConnectionWidget,
  showAddTrackWidget,
} from '../../showAddWidget.ts'

import type { HierarchicalTrackSelectorModel } from '../../model.ts'
import type { MenuItem } from '@jbrowse/core/ui'

function clearListMenuItems(model: HierarchicalTrackSelectorModel) {
  const { trackList, trackTable, listedTrackConfigurations } = model
  const { keptIds } = trackTable
  const shown = new Set(
    listedTrackConfigurations
      .map(t => t.trackId)
      .filter(id => keptIds?.has(id) ?? true),
  )
  if (trackList === 'all' || shown.size === 0) {
    return []
  }
  const session = getSession(model)
  const isFavorites = trackList === 'favorites'
  const name = isFavorites ? 'favorites' : 'recently used'
  const stored = () => (isFavorites ? model.favorites : model.recentlyUsed)
  const store = (ids: string[]) => {
    if (isFavorites) {
      model.setFavorites(ids)
    } else {
      model.setRecentlyUsed(ids)
    }
  }
  return [
    {
      label: `Clear ${name}`,
      onClick: () => {
        const previous = stored()
        const removed = new Set(
          previous.filter(id => shown.has(canonicalTrackId(session, id))),
        )
        store(previous.filter(id => !removed.has(id)))
        session.notify(`Cleared ${name}`, 'info', {
          name: 'Undo',
          onClick: () => {
            const current = stored()
            store([
              ...previous.filter(id => removed.has(id) || current.includes(id)),
              ...current.filter(id => !previous.includes(id)),
            ])
          },
        })
      },
    },
  ]
}

const HamburgerMenu = observer(function HamburgerMenu({
  model,
  tableMenuItems,
}: {
  model: HierarchicalTrackSelectorModel
  tableMenuItems?: () => MenuItem[]
}) {
  const session = getSession(model)
  const menuItems = () => [
    ...(isSessionWithPublishTrackConf(session)
      ? [
          {
            label: 'Add track...',
            onClick: () => {
              showAddTrackWidget(
                session,
                model.view?.id,
                model.trackContainerId,
              )
            },
          },
        ]
      : []),
    ...(isSessionModelWithConnectionEditing(session)
      ? [
          {
            label: 'Add connection...',
            onClick: () => {
              showAddConnectionWidget(session)
            },
          },
        ]
      : []),
    ...clearListMenuItems(model),
    ...(tableMenuItems?.() ?? []),
  ]
  return tableMenuItems || menuItems().length > 0 ? (
    <CascadingMenuButton
      data-testid="track-selector-hamburger"
      tooltip="Track selector menu"
      menuItems={menuItems}
    >
      <MenuIcon />
    </CascadingMenuButton>
  ) : null
})

export default HamburgerMenu
