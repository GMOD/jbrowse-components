import { memo, useMemo, useRef, useState } from 'react'

import { ContextMenu } from '@jbrowse/core/ui'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { useEventCallback } from '@jbrowse/core/util/useEventCallback'
import { usePointerDrag } from '@jbrowse/core/util/usePointerDrag'
import { textHalo } from '@jbrowse/display-ui'
import { bandGroundColor, bandInk, bandPalette } from '@jbrowse/synteny-core'
import AcUnitIcon from '@mui/icons-material/AcUnit'
import { observer } from 'mobx-react'

import {
  dropRowAt,
  dropTargetRow,
  laneOrderAfterDrop,
  pastDragSlop,
  sortAfterDrop,
} from '../laneDrag.ts'
import {
  BADGE_PAD_PX,
  HEADER_GAP_PX,
  HEADER_INSET_PX,
  INLINE_CHIP_OPACITY,
  INLINE_CHIP_PAD_PX,
  LABEL_FONT_SIZE,
  LANE_COLOR_SWATCH_PX,
  LANE_COLOR_TINT,
  changesTitle,
  labelBoxTop,
} from '../laneHeader.ts'
import { laneHeaderMenuItems } from '../menus.ts'
import StackScroll from './StackScroll.tsx'

import type { LaneHeaderRow as HeaderRow } from '../laneHeader.ts'
import type { MultiWaySyntenyDisplayModel } from '../model.ts'
import type { ContextMenuAnchor } from '@jbrowse/core/ui'
import type { CSSProperties, ReactNode } from 'react'

const CHIP_BORDER_PX = 1

const HEADER_HALO = textHalo(bandGroundColor())

// text on the gene row reads over the genes it covers
const INLINE_CHIP: CSSProperties = {
  background: `color-mix(in srgb, ${bandGroundColor()} ${INLINE_CHIP_OPACITY * 100}%, transparent)`,
  padding: `0 ${INLINE_CHIP_PAD_PX}px`,
  borderRadius: 2,
}

function colorChip(color: string): CSSProperties {
  return {
    background: `color-mix(in srgb, ${color} ${LANE_COLOR_TINT * 100}%, ${bandGroundColor()})`,
    padding: `0 ${INLINE_CHIP_PAD_PX}px`,
    borderRadius: 2,
    textShadow: 'none',
  }
}

function isPlainValue(value: unknown): value is object {
  return (
    typeof value === 'object' &&
    value !== null &&
    (Array.isArray(value) || Object.getPrototypeOf(value) === Object.prototype)
  )
}

function sameEntries(
  a: object,
  b: object,
  same: (x: unknown, y: unknown) => boolean,
) {
  const aEntries = Object.entries(a)
  const bEntries = new Map<string, unknown>(Object.entries(b))
  return (
    aEntries.length === bEntries.size &&
    aEntries.every(
      ([key, value]) => bEntries.has(key) && same(value, bEntries.get(key)),
    )
  )
}

function sameValue(a: unknown, b: unknown): boolean {
  return (
    Object.is(a, b) ||
    (isPlainValue(a) && isPlainValue(b) && sameEntries(a, b, sameValue))
  )
}

const useStyles = makeStyles()(theme => ({
  textButton: {
    all: 'unset',
    cursor: 'pointer',
    '&:focus-visible': {
      outline: `2px solid ${theme.palette.accent}`,
      outlineOffset: 1,
    },
  },
  alsoOn: {
    pointerEvents: 'all',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    '&:hover': {
      textDecoration: 'underline',
    },
  },
}))

interface LanePress {
  assemblyName: string
  top: number
  startY: number
  armed: boolean
}

interface LaneMenu {
  assemblyName: string
  anchor: ContextMenuAnchor
}

const GutterNote = observer(function GutterNote({
  testId,
  top,
  width,
  children,
}: {
  testId: string
  top: number
  width: number
  children: ReactNode
}) {
  return (
    <div
      data-testid={testId}
      style={{
        position: 'absolute',
        left: 0,
        top: top - LABEL_FONT_SIZE / 2,
        width,
        textAlign: 'center',
        color: bandPalette.text.secondary,
        textShadow: HEADER_HALO,
      }}
    >
      {children}
    </div>
  )
})

const LoadFailure = observer(function LoadFailure({
  model,
  error,
  testId,
  what,
}: {
  model: MultiWaySyntenyDisplayModel
  error: unknown
  testId: string
  what?: string
}) {
  const { classes } = useStyles()
  return (
    <span
      data-testid={testId}
      title={`${error}`}
      style={{ color: bandPalette.error.main, pointerEvents: 'all' }}
      onContextMenu={event => {
        event.stopPropagation()
      }}
    >
      {what ? `Failed to load ${what}` : 'Failed to load'}{' '}
      <button
        type="button"
        data-testid={`${testId}-retry`}
        className={classes.textButton}
        style={{ textDecoration: 'underline' }}
        onMouseDown={event => {
          event.stopPropagation()
        }}
        onClick={event => {
          event.stopPropagation()
          model.retryFailedLanes()
        }}
      >
        Retry
      </button>
    </span>
  )
})

const HeaderChip = observer(function HeaderChip({
  testId,
  title,
  text,
  leading,
}: {
  testId: string
  title: string
  text: string
  leading: boolean
}) {
  return (
    <span
      data-testid={testId}
      title={title}
      style={{
        marginLeft: leading ? 'auto' : undefined,
        padding: `0 ${INLINE_CHIP_PAD_PX}px`,
        border: `${CHIP_BORDER_PX}px solid ${bandPalette.text.secondary}`,
        borderRadius: 2,
        background: bandGroundColor(),
        color: bandInk().text,
        textShadow: 'none',
        pointerEvents: 'all',
        flex: '0 0 auto',
      }}
    >
      {text}
    </span>
  )
})

interface LaneHeaderRowProps {
  model: MultiWaySyntenyDisplayModel
  row: HeaderRow
  width: number
  draggable: boolean
  dragging: boolean
  frozen: boolean
  failed: boolean
  error: unknown
  menuLabel: string
  pointer: ReturnType<typeof usePointerDrag>
  openMenu: (
    assemblyName: string,
    event: React.MouseEvent,
    anchor?: ContextMenuAnchor,
  ) => void
}

function sameRowProps(
  { row: prevRow, ...prev }: LaneHeaderRowProps,
  { row: nextRow, ...next }: LaneHeaderRowProps,
) {
  return sameValue(prevRow, nextRow) && sameEntries(prev, next, Object.is)
}

const LaneHeaderRow = memo(
  observer(function LaneHeaderRow({
    model,
    row,
    width,
    draggable,
    dragging,
    frozen,
    failed,
    error,
    menuLabel,
    pointer,
    openMenu,
  }: LaneHeaderRowProps) {
    const { classes } = useStyles()
    return (
      <div
        style={{
          position: 'absolute',
          left: HEADER_INSET_PX,
          // `row.y` is a baseline, and the box is placed by its top
          top: labelBoxTop(row.y),
          width: width - 2 * HEADER_INSET_PX,
          display: 'flex',
          alignItems: 'center',
          gap: HEADER_GAP_PX,
          whiteSpace: 'nowrap',
          textShadow: HEADER_HALO,
        }}
        // a right-click on a header control is not one on the gene under it
        onContextMenu={event => {
          event.stopPropagation()
        }}
      >
        {row.against ? (
          <span
            data-testid={`multiway-lane-against-${row.assemblyName}`}
            style={{
              background: bandGroundColor(),
              color: bandInk().text,
              border: `1px solid ${bandInk().text}`,
              fontWeight: 600,
              padding: `0 ${BADGE_PAD_PX}px`,
              borderRadius: 2,
              textShadow: 'none',
              flex: '0 0 auto',
            }}
          >
            vs {row.against}
          </span>
        ) : null}
        {row.color ? (
          <span
            data-testid={`multiway-lane-color-${row.assemblyName}`}
            style={{
              width: LANE_COLOR_SWATCH_PX,
              height: LABEL_FONT_SIZE,
              backgroundColor: row.color,
              flex: '0 0 auto',
            }}
          />
        ) : null}
        <span
          data-testid={`multiway-lane-label-${row.assemblyName}`}
          title={row.isAnchor ? undefined : row.scaleTitle}
          style={{
            color: bandInk().text,
            pointerEvents: 'all',
            cursor: draggable ? (dragging ? 'grabbing' : 'grab') : undefined,
            userSelect: 'none',
            touchAction: draggable ? 'none' : undefined,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            ...(row.inline ? INLINE_CHIP : {}),
            ...(row.color ? colorChip(row.color) : {}),
          }}
          {...(draggable
            ? {
                ...pointer,
                'data-lane-drag': row.assemblyName,
                'data-gesture-owner': 'true',
                onMouseDown: (event: React.MouseEvent) => {
                  event.stopPropagation()
                  event.preventDefault()
                },
              }
            : {})}
          onContextMenu={event => {
            openMenu(row.assemblyName, event)
          }}
        >
          {row.label}
        </span>
        {row.alsoOn ? (
          <button
            type="button"
            data-testid={`multiway-lane-also-on-${row.assemblyName}`}
            className={`${classes.textButton} ${classes.alsoOn}`}
            style={{ color: bandInk().text, flex: '0 1 auto' }}
            onMouseDown={event => {
              event.stopPropagation()
            }}
            onClick={event => {
              event.stopPropagation()
              model.setLaneField('refName')
            }}
          >
            {row.alsoOn}
          </button>
        ) : null}
        {frozen ? (
          <AcUnitIcon
            data-testid={`multiway-lane-frozen-${row.assemblyName}`}
            titleAccess="Frozen: drag or side-scroll the lane to slide it"
            style={{
              fontSize: LABEL_FONT_SIZE,
              color: bandPalette.text.secondary,
              pointerEvents: 'all',
              flex: '0 0 auto',
            }}
          />
        ) : null}
        <button
          type="button"
          aria-label={`${menuLabel} lane options`}
          data-testid={`multiway-lane-menu-${row.assemblyName}`}
          className={classes.textButton}
          style={{
            color: bandPalette.text.secondary,
            pointerEvents: 'all',
            flex: '0 0 auto',
          }}
          onMouseDown={event => {
            event.stopPropagation()
          }}
          onClick={event => {
            // a keyboard click reports 0,0, so the menu opens under the button
            const box = event.currentTarget.getBoundingClientRect()
            openMenu(row.assemblyName, event, {
              clientX: box.left,
              clientY: box.bottom,
            })
          }}
        >
          ⋮
        </button>
        {failed ? (
          <LoadFailure
            model={model}
            error={error}
            testId={`multiway-lane-failed-${row.assemblyName}`}
          />
        ) : null}
        {row.changes ? (
          <HeaderChip
            testId={`multiway-lane-changes-${row.assemblyName}`}
            title={changesTitle(row.changes.anchor)}
            text={row.changes.text}
            leading
          />
        ) : null}
        {row.repeats ? (
          <HeaderChip
            testId={`multiway-lane-repeats-${row.assemblyName}`}
            title={row.repeats.title}
            text={row.repeats.text}
            leading={!row.changes}
          />
        ) : null}
        <span
          title={row.scale ? row.scaleTitle : undefined}
          style={{
            marginLeft: row.changes || row.repeats ? undefined : 'auto',
            color: bandPalette.text.secondary,
            flex: '0 0 auto',
            pointerEvents: row.scale ? 'all' : undefined,
            ...(row.inline ? INLINE_CHIP : {}),
          }}
        >
          {row.scale}
        </span>
      </div>
    )
  }),
  sameRowProps,
)

const LaneHeaders = observer(function LaneHeaders({
  model,
}: {
  model: MultiWaySyntenyDisplayModel
}) {
  const palette = usePalette()
  const { lanes } = model.laneStack
  const {
    canvasWidthPx: width,
    laneHeaderRows: rows,
    frozenDecisions: frozen,
    laneFetchErrors: fetchErrors,
  } = model
  const [dragLane, setDragLane] = useState<string>()
  const [dragY, setDragY] = useState<number>()
  const [menu, setMenu] = useState<LaneMenu>()
  const menuLane = menu
    ? lanes.find(lane => lane.assemblyName === menu.assemblyName)
    : undefined
  if (menu && !menuLane) {
    setMenu(undefined)
  }
  const openMenu = useEventCallback(
    (
      assemblyName: string,
      event: React.MouseEvent,
      anchor: ContextMenuAnchor = event,
    ) => {
      event.preventDefault()
      event.stopPropagation()
      setMenu({
        assemblyName,
        anchor: { clientX: anchor.clientX, clientY: anchor.clientY },
      })
    },
  )
  const anchorMoves = model.laneField === 'refName'
  // pointer ys are viewport-relative and the lanes are in stack px
  const dropRow =
    dragY === undefined || dragLane === undefined
      ? undefined
      : dropTargetRow(
          model.laneOrder,
          dragLane,
          dropRowAt(lanes, dragY + model.scrollTop),
          model.anchorAssemblyName,
        )
  const dropIndex = dropRow ?? -1
  const dropLane = lanes[dropIndex]
  const dragIndex = lanes.findIndex(lane => lane.assemblyName === dragLane)

  const pressRef = useRef<LanePress | undefined>(undefined)
  const drag = usePointerDrag({
    onDragStart: event => {
      const label = event.currentTarget
      const assemblyName =
        label instanceof HTMLElement ? label.dataset.laneDrag : undefined
      const top =
        label.closest('[data-lane-headers]')?.getBoundingClientRect().top ?? 0
      pressRef.current =
        assemblyName === undefined
          ? undefined
          : { assemblyName, top, startY: event.clientY - top, armed: false }
      setDragLane(pressRef.current?.assemblyName)
    },
    onDrag: event => {
      const press = pressRef.current
      if (press) {
        const y = event.clientY - press.top
        press.armed ||= pastDragSlop(press.startY, y)
        if (press.armed) {
          setDragY(y)
        }
      }
    },
    onDragEnd: event => {
      const press = pressRef.current
      pressRef.current = undefined
      setDragLane(undefined)
      setDragY(undefined)
      const order =
        press?.armed && event.type === 'pointerup'
          ? laneOrderAfterDrop(
              model.laneOrder,
              press.assemblyName,
              dropRowAt(
                model.laneStack.lanes,
                event.clientY - press.top + model.scrollTop,
              ),
              model.anchorAssemblyName,
            )
          : undefined
      if (order) {
        model.setDomain(
          sortAfterDrop(
            model.domain,
            order,
            model.anchorAssemblyName,
            model.laneKey,
          ),
        )
      }
    },
  })
  const onPointerDown = useEventCallback(drag.onPointerDown)
  const onPointerMove = useEventCallback(drag.onPointerMove)
  const onPointerUp = useEventCallback(drag.onPointerUp)
  const onPointerCancel = useEventCallback(drag.onPointerCancel)
  const pointer = useMemo(
    () => ({ onPointerDown, onPointerMove, onPointerUp, onPointerCancel }),
    [onPointerDown, onPointerMove, onPointerUp, onPointerCancel],
  )

  return (
    <div
      data-lane-headers
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height: model.height,
        pointerEvents: 'none',
        fontSize: LABEL_FONT_SIZE,
        lineHeight: 1,
      }}
    >
      <StackScroll model={model}>
        {dropLane && dropIndex !== dragIndex ? (
          <div
            data-testid="multiway-lane-drop"
            style={{
              position: 'absolute',
              left: 0,
              top: dropLane.bandStart,
              width,
              height: dropLane.bandEnd - dropLane.bandStart,
              background: palette.action.hover,
              [dropIndex > dragIndex ? 'borderBottom' : 'borderTop']:
                `2px solid ${palette.accent}`,
              boxSizing: 'border-box',
            }}
          />
        ) : null}
        {model.noLanesNote ? (
          <GutterNote
            testId="multiway-no-lanes"
            top={model.noLanesNote.y}
            width={width}
          >
            {model.noLanesNote.text}
          </GutterNote>
        ) : null}
        {model.loadingGutterYs.map(y => (
          <GutterNote
            key={`loading-${y}`}
            testId="multiway-gutter-loading"
            top={y}
            width={width}
          >
            Loading alignments…
          </GutterNote>
        ))}
        {model.unheldGutters.map(({ y, labels }) => (
          <GutterNote
            key={`unheld-${y}`}
            testId="multiway-gutter-unheld"
            top={y}
            width={width}
          >
            Add {labels.join(' and ')} as an assembly to draw these ribbons
          </GutterNote>
        ))}
        {model.failedGutters.map(({ y, error }) => (
          <GutterNote
            key={`failed-${y}`}
            testId="multiway-gutter-failed"
            top={y}
            width={width}
          >
            <LoadFailure
              model={model}
              error={error}
              testId="multiway-gutter-failure"
              what="alignments"
            />
          </GutterNote>
        ))}
        {rows.map(row => (
          <LaneHeaderRow
            key={`header-${row.assemblyName}`}
            model={model}
            row={row}
            width={width}
            draggable={!row.isAnchor || anchorMoves}
            dragging={Boolean(dragLane)}
            frozen={frozen.has(row.assemblyName)}
            failed={fetchErrors.has(row.assemblyName)}
            error={fetchErrors.get(row.assemblyName)}
            menuLabel={model.laneLabel(row.assemblyName)}
            pointer={pointer}
            openMenu={openMenu}
          />
        ))}
      </StackScroll>
      {menuLane ? (
        <ContextMenu
          anchor={menu?.anchor}
          menuItems={() => laneHeaderMenuItems(model, menuLane)}
          onClose={() => {
            setMenu(undefined)
          }}
        />
      ) : null}
    </div>
  )
})

export default LaneHeaders
