import { useExportFontFamily } from '@jbrowse/core/svg/constants'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { measureText } from '@jbrowse/core/util'

import {
  GROUP_LABEL_FONT_SIZE,
  GROUP_LABEL_FONT_WEIGHT,
  GROUP_LABEL_HEIGHT,
  GROUP_LABEL_INSET_X,
  GROUP_LABEL_PADDING_X,
  GROUP_LABEL_RADIUS,
  GROUP_LABEL_TINT,
  groupChipTops,
  groupDividerTops,
  groupSectionLabel,
  sectionKey,
} from './groupLabelStyle.ts'

import type { GroupChipSection } from './GroupLabelChips.tsx'

const MEDIUM_WEIGHT_WIDTH_FACTOR = 1.05

function groupLabelBoxWidth(text: string, fontFamily: string | undefined) {
  return (
    measureText(text, GROUP_LABEL_FONT_SIZE, fontFamily) *
      MEDIUM_WEIGHT_WIDTH_FACTOR +
    GROUP_LABEL_PADDING_X * 2
  )
}

// A name stands at the content's left edge, where the y axis ends: past the
// view's own edge when it is scrolled before the genome's start.
function groupLabelLeft(view: { offsetPx: number }) {
  return Math.max(-view.offsetPx, 0) + GROUP_LABEL_INSET_X
}

type LabelledSection = Pick<
  GroupChipSection,
  'key' | 'label' | 'top' | 'height'
>

/**
 * The box each section's name takes in the export, as `GroupLabelBoxes`
 * draws it: its right edge from the canvas's left, and its top and bottom.
 */
export function groupLabelBoxExtents(
  sections: readonly LabelledSection[],
  view: { offsetPx: number },
  canvasHeight: number,
  fontFamily: string | undefined,
) {
  const chipTops = groupChipTops(sections, canvasHeight)
  return sections.flatMap((section, i) => {
    const chipTop = chipTops[i]
    return chipTop === undefined
      ? []
      : [
          {
            right:
              groupLabelLeft(view) +
              groupLabelBoxWidth(groupSectionLabel(section.label), fontFamily),
            top: chipTop + 1,
            bottom: chipTop + 1 + GROUP_LABEL_HEIGHT,
          },
        ]
  })
}

// The on-screen pill without its buttons, which are interactive-only.
// eslint-disable-next-line no-restricted-syntax -- drawn inside a frozen SVG figure
export default function GroupLabelBox({
  x,
  y,
  text,
}: {
  x: number
  y: number
  text: string
}) {
  const palette = usePalette()
  const fontFamily = useExportFontFamily()
  const fontSize = GROUP_LABEL_FONT_SIZE
  const paddingX = GROUP_LABEL_PADDING_X
  const height = GROUP_LABEL_HEIGHT
  const width = groupLabelBoxWidth(text, fontFamily)
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={GROUP_LABEL_RADIUS}
        fill={palette.background.paper}
      />
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={GROUP_LABEL_RADIUS}
        fill={palette.text.primary}
        fillOpacity={GROUP_LABEL_TINT}
      />
      <text
        x={x + paddingX}
        y={y + height - 4}
        fontSize={fontSize}
        fontWeight={GROUP_LABEL_FONT_WEIGHT}
        fill={palette.text.primary}
      >
        {text}
      </text>
    </g>
  )
}

/**
 * The export's twin of `GroupLabelChips`: a name box per section and a rule
 * at each section's top after the first, placed and thinned by the same
 * `groupChipTops` and `groupDividerTops`, the boxes over every rule.
 * Rendered last, so a group's name sits over what it labels. Without the rule
 * an exported stack ran together, the chip being the only other mark of where
 * one group ends.
 */
// eslint-disable-next-line no-restricted-syntax -- drawn inside a frozen SVG figure
export function GroupLabelBoxes({
  sections,
  view,
  width,
  canvasHeight,
}: {
  sections: readonly LabelledSection[]
  view: { offsetPx: number }
  width: number
  canvasHeight: number
}) {
  const palette = usePalette()
  const chipTops = groupChipTops(sections, canvasHeight)
  const dividerTops = groupDividerTops(sections, canvasHeight)
  return (
    <>
      {dividerTops.map((top, i) =>
        top === undefined ? null : (
          <line
            key={sectionKey(sections[i]!.key)}
            x1={0}
            x2={width}
            y1={top}
            y2={top}
            stroke={palette.divider}
            strokeWidth={1}
          />
        ),
      )}
      {sections.map((section, i) => {
        const chipTop = chipTops[i]
        return chipTop === undefined ? null : (
          <GroupLabelBox
            key={sectionKey(section.key)}
            x={groupLabelLeft(view)}
            y={chipTop + 1}
            text={groupSectionLabel(section.label)}
          />
        )
      })}
    </>
  )
}
