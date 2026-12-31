import { useId } from 'react'

import { SvgClipRect } from '@jbrowse/core/svg/SvgExport'
import { getFillProps } from '@jbrowse/core/util'
import { layoutBpToPx } from '@jbrowse/core/util/Base1DUtils'
import { UNIVERSAL_FIELD_PRESETS } from '@jbrowse/core/util/colorScale'
import { observer } from 'mobx-react'

import { HEADER_OVERVIEW_HEIGHT } from '../consts.ts'

import type { Cytoband } from '@jbrowse/core/assemblyManager/assembly'
import type { ViewLayout } from '@jbrowse/core/util/Base1DUtils'
import type { ContentBlock } from '@jbrowse/core/util/blockTypes'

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

// a centromere given as one row, not a row per arm
function hourglass(x: number, y: number, width: number, height: number) {
  return [
    [x, y],
    [x + width, y + height],
    [x + width, y],
    [x, y + height],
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
  const { displayedRegionIndex } = block
  // absent on a region straight off the assembly
  const reversed = !!block.reversed
  const firstAcenIdx = cytobands.findIndex(({ stain }) => stain === 'acen')
  const oneAcen =
    cytobands.findLastIndex(({ stain }) => stain === 'acen') === firstAcenIdx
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
            acenShape:
              stain === 'acen'
                ? oneAcen
                  ? hourglass
                  : // eslint-disable-next-line unicorn/no-chained-comparison -- parenthesised XOR, not `a === b !== c`
                    (index === firstAcenIdx) !== reversed
                    ? triangleRight
                    : triangleLeft
                : undefined,
          }
        : undefined
    })
    .filter(f => f !== undefined)
}

const Cytobands = observer(function Cytobands({
  id,
  overview,
  block,
  cytobands,
}: {
  // names the clip that rounds the chromosome's ends. An export passes the
  // view's `svgNodeId` so it saves the same bytes each time; on screen that
  // repeats between embedded views, and the React id does not
  id?: string
  overview: ViewLayout
  cytobands: Cytoband[]
  block: ContentBlock
}) {
  const reactId = useId()
  const h = HEADER_OVERVIEW_HEIGHT
  const bands = layoutBands(cytobands, overview, block)
  const left = Math.min(...bands.map(b => b.left))
  const right = Math.max(...bands.map(b => b.left + b.width))

  return bands.length ? (
    <g transform={`translate(-${block.offsetPx})`}>
      <SvgClipRect
        id={id ?? reactId}
        x={left}
        width={right - left}
        height={h}
        rx={8}
      >
        {/* light in both themes: the Giemsa greys run to black */}
        <rect x={left} y={0} width={right - left} height={h} fill="white" />
        {bands.map(({ key, color, left, width, acenShape }) =>
          acenShape ? (
            <polygon
              key={key}
              points={acenShape(left, 0, width, h)}
              {...getFillProps(color)}
            />
          ) : (
            <rect
              key={key}
              x={left}
              y={0}
              width={width}
              height={h}
              {...getFillProps(color)}
            />
          ),
        )}
      </SvgClipRect>
    </g>
  ) : null
})

export default Cytobands
