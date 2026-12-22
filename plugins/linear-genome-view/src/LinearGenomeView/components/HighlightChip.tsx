import CascadingMenuButton from '@jbrowse/core/ui/CascadingMenuButton'
import LinkIcon from '@mui/icons-material/Link'
import { Box, Tooltip, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import type { MenuItem } from '@jbrowse/core/ui'
import type { Colord } from '@jbrowse/core/util/colord'

const HighlightChip = observer(function HighlightChip({
  color,
  label,
  tooltip,
  menuItems,
}: {
  color: Colord
  label?: string
  tooltip?: string
  menuItems: MenuItem[]
}) {
  const chipAlpha = color.alpha() === 0 ? 0 : 0.8
  return (
    <Box
      sx={{
        pointerEvents: 'auto',
        bgcolor: 'background.paper',
        borderRadius: 1,
      }}
    >
      <CascadingMenuButton data-testid="highlight-chip" menuItems={menuItems}>
        <Tooltip title={tooltip} arrow>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <LinkIcon
              fontSize="small"
              sx={{ color: color.alpha(chipAlpha).toRgbString() }}
            />
            {label ? (
              <Typography variant="caption" noWrap>
                {label}
              </Typography>
            ) : null}
          </Box>
        </Tooltip>
      </CascadingMenuButton>
    </Box>
  )
})

export default HighlightChip
