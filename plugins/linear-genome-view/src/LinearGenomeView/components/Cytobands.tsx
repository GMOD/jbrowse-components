import { getFillProps } from '@jbrowse/core/util'
import { layoutBpToPx } from '@jbrowse/core/util/Base1DUtils'
import { UNIVERSAL_FIELD_PRESETS } from '@jbrowse/core/util/colorScale'
import { observer } from 'mobx-react'

import { HEADER_OVERVIEW_HEIGHT } from '../consts.ts'

import type { Cytoband } from '@jbrowse/core/assemblyManager/assembly'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { ContentBlock } from '@jbrowse/core/util/blockTypes'

function rightRoundedRect(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  return `M${x},${y}h${width - radius}a${radius},${radius} 0 0 1 ${radius},${radius}v${height - 2 * radius}a${radius},${radius} 0 0 1 ${-radius},${radius}h${radius - width}z`
}

function leftRoundedRect(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  return `M${x + radius},${y}h${width - radius}v${height}h${radius - width}a${radius},${radius} 0 0 1 ${-radius},${-radius}v${2 * radius - height}a${radius},${radius} 0 0 1 ${radius},${-radius}z`
}

function triangleRight(x: number, y: number, width: number, height: number) {
  return [
    [x, y],
    [x + width, y + height / 2],
    [x, y + height],
  ].toString()
}

function triangleLeft(x: number, y: number, width: number, height: number) {
  return [
    [x, y + height / 2],
    [x + width, y],
    [x + width, y + height],
  ].toString()
}

const { domain, range } = UNIVERSAL_FIELD_PRESETS.gieStain.scale
const stainColors = new Map<string, string | undefined>(
  domain.map((stain, i) => [stain, range[i]]),
)

function bandColors(cytobands: Cytoband[]) {
  let prevKey = ''
  let group = 0
  return cytobands.map(({ name, stain }) => {
    if (stain !== 'n/a') {
      return stainColors.get(stain) ?? 'black'
    }
    const [, digits, letter] = name?.match(/^(\d+)([A-Za-z])/) ?? []
    const key = digits && letter ? digits + letter : ''
    if (key && key !== prevKey) {
      prevKey = key
      group++
    }
    return group % 2 ? 'rgb(120,120,120)' : 'rgb(190,190,190)'
  })
}

// an out-of-block coord projects to undefined, which must not be treated as px 0
function layoutBands(
  cytobands: Cytoband[],
  overview: ViewLayout,
  block: ContentBlock,
) {
  const { displayedRegionIndex, reversed } = block
  const firstAcenIdx = cytobands.findIndex(({ stain }) => stain === 'acen')
  const colors = bandColors(cytobands)
  return cytobands
    .map((band, index) => {
      const { refName, stain } = band
      const start = Math.max(band.start, block.start)
      const end = Math.min(band.end, block.end)
      const toPx = (coord: number) =>
        layoutBpToPx(overview, { refName, coord, displayedRegionIndex })
      const s = toPx(start)
      const e = toPx(end)
      return start < end && s !== undefined && e !== undefined
        ? {
            key: `${band.start}-${band.end}`,
            color: colors[index]!,
            left: Math.min(s, e),
            width: Math.abs(e - s),
            isAcen: stain === 'acen',
            // eslint-disable-next-line unicorn/no-chained-comparison -- parenthesised XOR, not `a === b !== c`
            pointsRight: (index === firstAcenIdx) !== reversed,
          }
        : undefined
    })
    .filter(f => f !== undefined)
}

const Cytobands = observer(function Cytobands({
  overview,
  block,
  cytobands,
}: {
  overview: ViewLayout
  cytobands: Cytoband[]
  block: ContentBlock
}) {
  const { offsetPx, reversed } = block
  const h = HEADER_OVERVIEW_HEIGHT
  const bands = layoutBands(cytobands, overview, block)
  const lcap = reversed ? bands.length - 1 : 0
  const rcap = reversed ? 0 : bands.length - 1

  return (
    <g transform={`translate(-${offsetPx})`}>
      {bands.map(({ key, color, left, width, isAcen, pointsRight }, index) => {
        if (isAcen) {
          const triangle = pointsRight ? triangleRight : triangleLeft
          return (
            <polygon
              key={key}
              points={triangle(left, 0, width, h)}
              {...getFillProps(color)}
            />
          )
        }
        if (index === lcap || index === rcap) {
          const rect = index === lcap ? leftRoundedRect : rightRoundedRect
          return (
            <path
              key={key}
              d={rect(left, 0, width, h, 8)}
              {...getFillProps(color)}
            />
          )
        }
        return (
          <rect
            key={key}
            x={left}
            y={0}
            width={width}
            height={h}
            {...getFillProps(color)}
          />
        )
      })}
    </g>
  )
})

export default Cytobands
