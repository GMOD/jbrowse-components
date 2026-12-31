import { useState } from 'react'

import { LegendSwatchGlyph } from '@jbrowse/core/ui/LegendSwatchGlyph'
import { legendSwatches } from '@jbrowse/core/ui/legendSpec'
import { bandInk, bandPalette } from '@jbrowse/synteny-core'
import HelpIcon from '@mui/icons-material/Help'
import WarningAmberIcon from '@mui/icons-material/WarningAmber'
import { IconButton, Tooltip } from '@mui/material'
import { observer } from 'mobx-react'

import {
  KEY_FONT_PX,
  KEY_ITEM_GAP_PX,
  KEY_LINE_PX,
  KEY_SWATCH_GAP_PX,
  KEY_SWATCH_PX,
} from '../legend.ts'
import { REPEAT_NOTICE_HELP } from '../repeatNotice.ts'

import type { MultiWaySyntenyDisplayModel } from '../model.ts'

/**
 * The marks every lane draws alike, swatch and label after swatch and label
 * in the band above the anchor lane; a label wider than a line wraps. It
 * scrolls away with the lanes
 */
const LaneKeyRow = observer(function LaneKeyRow({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  const { keyBandPx, canvasWidthPx, treeGutterPx, keyRowScales } = model
  const [helpOpen, setHelpOpen] = useState(false)
  const entries = keyRowScales.flatMap(scale =>
    scale.kind === 'categorical' ? scale.entries : [],
  )
  return keyBandPx > 0 && entries.length > 0 ? (
    <div
      data-testid="multiway-key-row"
      style={{
        position: 'absolute',
        top: 0,
        left: treeGutterPx,
        width: canvasWidthPx - treeGutterPx,
        height: keyBandPx,
        display: 'flex',
        flexWrap: 'wrap',
        alignContent: 'flex-start',
        alignItems: 'flex-start',
        fontSize: KEY_FONT_PX,
        lineHeight: `${KEY_LINE_PX}px`,
        color: bandInk().text,
      }}
    >
      {entries.map(entry => (
        <span
          key={entry.value}
          data-testid="multiway-key-entry"
          style={{
            display: 'inline-flex',
            alignItems: 'flex-start',
            maxWidth: '100%',
            marginRight: KEY_ITEM_GAP_PX,
            boxSizing: 'border-box',
          }}
        >
          {entry.color === undefined ? null : (
            <svg
              width={KEY_SWATCH_PX}
              height={KEY_SWATCH_PX}
              style={{
                flex: 'none',
                marginTop: (KEY_LINE_PX - KEY_SWATCH_PX) / 2,
                marginRight: KEY_SWATCH_GAP_PX,
              }}
            >
              {legendSwatches(entry).map(swatch => (
                <LegendSwatchGlyph
                  key={swatch.color}
                  swatch={swatch}
                  size={KEY_SWATCH_PX}
                />
              ))}
            </svg>
          )}
          <span style={{ overflowWrap: 'anywhere' }}>{entry.label}</span>
        </span>
      ))}
      {model.repeatNotice === undefined ? null : (
        <span
          data-testid="multiway-repeat-notice"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            flex: '1 1 0',
            minWidth: 0,
            height: KEY_LINE_PX,
            color: bandInk().text,
          }}
        >
          <WarningAmberIcon
            data-testid="multiway-repeat-notice-icon"
            sx={{
              flex: 'none',
              fontSize: KEY_FONT_PX + 2,
              marginRight: '3px',
              color: bandPalette.warning.main,
            }}
          />
          <span
            title={model.repeatNotice}
            style={{
              minWidth: 0,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              pointerEvents: 'all',
            }}
          >
            {model.repeatNotice}
          </span>
          <Tooltip
            title={REPEAT_NOTICE_HELP}
            arrow
            open={helpOpen}
            onOpen={() => {
              setHelpOpen(true)
            }}
            onClose={() => {
              setHelpOpen(false)
            }}
          >
            <IconButton
              onClick={() => {
                setHelpOpen(open => !open)
              }}
              aria-label="Why some repeated sequence has no ribbon"
              data-testid="multiway-repeat-notice-help"
              size="small"
              sx={{
                flex: 'none',
                padding: 0,
                marginLeft: '3px',
                color: bandPalette.warning.main,
                pointerEvents: 'all',
              }}
            >
              <HelpIcon sx={{ fontSize: KEY_FONT_PX + 2 }} />
            </IconButton>
          </Tooltip>
        </span>
      )}
      <button
        type="button"
        aria-label="Hide legend"
        title="Hide legend"
        onClick={() => {
          model.setShowLegend(false)
        }}
        style={{
          marginLeft: 'auto',
          height: KEY_LINE_PX,
          padding: '0 3px',
          border: 0,
          background: 'none',
          font: 'inherit',
          color: bandPalette.text.secondary,
          cursor: 'pointer',
          pointerEvents: 'all',
        }}
      >
        ×
      </button>
    </div>
  ) : null
})

export default LaneKeyRow
