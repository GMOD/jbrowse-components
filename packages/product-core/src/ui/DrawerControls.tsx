import { useState } from 'react'

import { getEnv } from '@jbrowse/core/util'
import CloseIcon from '@mui/icons-material/Close'
import MinimizeIcon from '@mui/icons-material/Minimize'
import MoreVertIcon from '@mui/icons-material/MoreVert'
import { Divider, IconButton, Menu, MenuItem, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import type {
  DrawerPosition,
  SessionWithDrawerWidgets,
} from '@jbrowse/core/util'

const drawerPositionOptions: DrawerPosition[] = ['left', 'right']

const DrawerControls = observer(function DrawerControls({
  session,
}: {
  session: SessionWithDrawerWidgets
}) {
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null)
  const { drawerPosition, visibleWidget } = session
  const widgetItems = visibleWidget?.drawerMenuItems?.() ?? []
  const minimal =
    !!visibleWidget &&
    getEnv(session).pluginManager.getWidgetType(visibleWidget.type)
      .minimalHeader
  const close = () => {
    setAnchorEl(null)
  }
  return (
    <>
      <Tooltip title={widgetItems.length > 0 ? 'More' : 'Drawer position'}>
        <IconButton
          data-testid="drawer-position-button"
          color="inherit"
          onClick={event => {
            setAnchorEl(event.currentTarget)
          }}
        >
          <MoreVertIcon />
        </IconButton>
      </Tooltip>
      {minimal ? null : (
        <Tooltip title="Minimize drawer">
          <IconButton
            data-testid="drawer-minimize"
            color="inherit"
            onClick={() => {
              session.notify(
                `Drawer minimized, click button on ${drawerPosition} side of screen to re-open`,
                'info',
              )
              session.minimizeWidgetDrawer()
            }}
          >
            <MinimizeIcon />
          </IconButton>
        </Tooltip>
      )}
      <Tooltip title="Close drawer">
        <IconButton
          data-testid="drawer-close"
          color="inherit"
          onClick={() => {
            if (visibleWidget) {
              session.hideWidget(visibleWidget)
            }
          }}
        >
          <CloseIcon />
        </IconButton>
      </Tooltip>
      <Menu anchorEl={anchorEl} open={Boolean(anchorEl)} onClose={close}>
        {widgetItems.map(item => (
          <MenuItem
            key={item.label}
            onClick={() => {
              close()
              item.onClick()
            }}
          >
            {item.label}
          </MenuItem>
        ))}
        {widgetItems.length > 0 ? <Divider /> : null}
        {drawerPositionOptions.map(option => (
          <MenuItem
            key={option}
            selected={drawerPosition === option}
            onClick={() => {
              session.setDrawerPosition(option)
              close()
            }}
          >
            {widgetItems.length > 0 ? `Dock ${option}` : option}
          </MenuItem>
        ))}
      </Menu>
    </>
  )
})

export default DrawerControls
