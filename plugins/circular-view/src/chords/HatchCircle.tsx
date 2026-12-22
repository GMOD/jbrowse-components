import { useId } from 'react'

import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { textBaselineShift } from '@jbrowse/core/util/SvgCanvas'
import { observer } from 'mobx-react'

import type { ReactNode, SVGProps } from 'react'

const HatchCircle = observer(function HatchCircle({
  radius,
  fill,
  hatchColor,
  discOpacity = 1,
  textLine = 0,
  textStyle,
  text,
  textRotationDeg,
  textXY = [0, 0],
  children,
}: {
  radius: number
  fill: string
  hatchColor: string
  discOpacity?: number
  textLine?: number
  textStyle?: SVGProps<SVGTextElement>
  text: ReactNode
  // rotation that undoes the enclosing figure rotation, so the message reads
  // horizontally at any view rotation
  textRotationDeg: number
  // where the message stands, level with the screen, from the circle's middle
  textXY?: readonly [number, number]
  children?: ReactNode
}) {
  const palette = usePalette()
  const uniqueId = useId()
  const patternId = `hatch${uniqueId.replaceAll(':', '')}`
  return (
    <g>
      <defs>
        <pattern
          id={patternId}
          width="10"
          height="10"
          patternTransform="rotate(45 0 0)"
          patternUnits="userSpaceOnUse"
        >
          <line
            x1="0"
            y1="0"
            x2="0"
            y2="10"
            style={{ stroke: hatchColor, strokeWidth: 10 }}
          />
        </pattern>
      </defs>
      {discOpacity > 0 ? (
        <g opacity={discOpacity}>
          <circle cx="0" cy="0" r={radius} fill={fill} />
          <circle cx="0" cy="0" r={radius} fill={`url(#${patternId})`} />
        </g>
      ) : null}
      <g
        transform={`rotate(${textRotationDeg}) translate(${textXY.join(' ')})`}
      >
        <text
          x="0"
          y={`${textLine * 3 + textBaselineShift('middle', 1)}em`}
          textAnchor="middle"
          fill={palette.text.primary}
          {...textStyle}
        >
          {text}
        </text>
        {children}
      </g>
    </g>
  )
})

export default HatchCircle
