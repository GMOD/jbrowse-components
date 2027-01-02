import { useState } from 'react'

import { Menu } from '@jbrowse/core/ui'
import { assembleLocString, assembleLocStrings } from '@jbrowse/core/util'
import { copyText } from '@jbrowse/core/util/copyText'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { observer } from 'mobx-react'

import {
  REF_NAME_LABEL_FONT_SIZE,
  regionMoveActions,
  regionRunBounds,
  withRegionMoved,
  withRegionRemoved,
  withRegionReversed,
  withRegionsKept,
} from '../util.ts'
import { scalebarRefLabelProps } from './util.ts'

import type { LinearGenomeViewModel } from '../index.ts'
import type { ScalebarRefNameLabel } from '../util.ts'

type LGV = LinearGenomeViewModel

interface MenuState {
  anchorEl: HTMLElement
  label: ScalebarRefNameLabel
}

const useStyles = makeStyles()(theme => ({
  refLabel: {
    fontSize: REF_NAME_LABEL_FONT_SIZE,
    // maxWidth includes paddingLeft; content-box would clip names
    boxSizing: 'border-box',
    position: 'absolute',
    left: 0,
    top: -1,
    fontWeight: 'bold',
    lineHeight: 'normal',
    zIndex: 1,
    background: theme.palette.background.paper,
    // clip, not hidden: never a scroll container per label
    overflow: 'clip',
    whiteSpace: 'nowrap',
  },
  clickable: {
    cursor: 'pointer',
    '&:hover': {
      background: theme.palette.action.hover,
    },
  },
  caption: {
    zIndex: 100,
  },
}))

const ScalebarRefNameLabels = observer(function ScalebarRefNameLabels({
  model,
}: {
  model: LGV
}) {
  const { classes, cx } = useStyles()
  const [menuState, setMenuState] = useState<MenuState>()

  const { labels, caption } = model.scalebarRefNameLabels

  return (
    <>
      {/* keyed by position: keying by run rebuilds every label on zoom */}
      {labels.map((label, i) => (
        <RefLabel
          // eslint-disable-next-line @eslint-react/no-array-index-key -- position IS the identity here; keying by the run makes the list churn on zoom
          key={i}
          model={model}
          label={label}
          onOpenMenu={setMenuState}
        />
      ))}
      {caption === undefined ? null : (
        <span
          className={cx(classes.caption, classes.refLabel)}
          data-testid="refLabel-prefix"
        >
          {caption}
        </span>
      )}
      {menuState ? (
        <RefNameMenu
          model={model}
          menuState={menuState}
          onClose={() => {
            model.setIsScalebarRefNameMenuOpen(false)
            setMenuState(undefined)
          }}
        />
      ) : null}
    </>
  )
})

const RefLabel = observer(function RefLabel({
  model,
  label,
  onOpenMenu,
}: {
  model: LGV
  label: ScalebarRefNameLabel
  onOpenMenu: (state: MenuState) => void
}) {
  const { classes, cx } = useStyles()
  const { refName, transform, maxWidth, paddingLeft, text } = label
  return (
    <span
      className={cx(classes.refLabel, classes.clickable)}
      style={{
        transform: `translateX(${transform}px)`,
        paddingLeft,
        maxWidth,
      }}
      data-testid={`refLabel-${refName}`}
      {...scalebarRefLabelProps}
      onClick={e => {
        model.setIsScalebarRefNameMenuOpen(true)
        onOpenMenu({ anchorEl: e.currentTarget, label })
      }}
    >
      {text}
    </span>
  )
})

const RefNameMenu = observer(function RefNameMenu({
  model,
  menuState,
  onClose,
}: {
  model: LGV
  menuState: MenuState
  onClose: () => void
}) {
  const { displayedRegions } = model
  const { refName, displayedRegionIndex } = menuState.label
  const { first: idx, last: lastIdx } = regionRunBounds(
    displayedRegions,
    displayedRegionIndex,
  )
  const numRegions = displayedRegions.length
  const run = displayedRegions.slice(idx, lastIdx + 1)
  const oneRegion = idx === lastIdx
  const locString = oneRegion
    ? assembleLocString(run[0]!)
    : assembleLocStrings(run)
  const wholeSpan = {
    ...run[0]!,
    start: Math.min(...run.map(r => r.start)),
    end: Math.max(...run.map(r => r.end)),
  }

  return (
    <Menu
      anchorEl={menuState.anchorEl}
      open
      onClose={onClose}
      menuItems={[
        {
          label: `Focus on ${refName}`,
          // moveTo by index: navTo by refName goes to the first region of that name
          onClick: () => {
            const last = displayedRegions[lastIdx]!
            model.moveTo(
              { index: idx, offset: 0 },
              { index: lastIdx, offset: last.end - last.start },
            )
          },
        },
        ...(run.length < numRegions
          ? [
              {
                label: oneRegion
                  ? 'Show only this region'
                  : `Show only ${refName}`,
                onClick: () => {
                  model.editDisplayedRegions(
                    withRegionsKept(displayedRegions, idx, lastIdx),
                  )
                },
              },
            ]
          : []),
        ...(!oneRegion
          ? [
              {
                label: `Show the whole span of ${refName}`,
                onClick: () => {
                  model.setDisplayedRegions([
                    ...displayedRegions.slice(0, idx),
                    wholeSpan,
                    ...displayedRegions.slice(lastIdx + 1),
                  ])
                  model.moveTo(
                    { index: idx, offset: 0 },
                    {
                      index: idx,
                      offset: wholeSpan.end - wholeSpan.start,
                    },
                  )
                },
              },
            ]
          : []),
        ...model.refNameMenuItems(refName),
        {
          label: 'Copy to clipboard',
          subMenu: [
            {
              label: 'Reference sequence name',
              onClick: () => {
                void copyText(model, refName, 'reference sequence name')
              },
            },
            {
              label: 'Region',
              onClick: () => {
                void copyText(model, locString, 'region')
              },
            },
          ],
        },
        ...(oneRegion
          ? [
              {
                label: 'Actions',
                subMenu: [
                  {
                    label: 'Reverse region',
                    onClick: () => {
                      model.editDisplayedRegions(
                        withRegionReversed(displayedRegions, idx),
                      )
                    },
                  },
                  ...regionMoveActions(idx, numRegions).map(
                    ({ label, to }) => ({
                      label,
                      onClick: () => {
                        model.editDisplayedRegions(
                          withRegionMoved(displayedRegions, idx, to),
                        )
                      },
                    }),
                  ),
                  ...(numRegions > 1
                    ? [
                        {
                          label: 'Remove this region from view',
                          onClick: () => {
                            model.editDisplayedRegions(
                              withRegionRemoved(displayedRegions, idx),
                            )
                          },
                        },
                      ]
                    : []),
                ],
              },
            ]
          : []),
      ]}
    />
  )
})

export default ScalebarRefNameLabels
