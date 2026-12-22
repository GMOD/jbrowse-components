import { SvgClipRect } from '@jbrowse/core/svg/SvgExport'
import { svgNodeId } from '@jbrowse/core/svg/svgId'
import { usePalette } from '@jbrowse/core/ui/PaletteContext'
import { getStrokeProps } from '@jbrowse/core/util'

import { gridlineTickXs, vlinePath } from './util.ts'

import type { LgvSvgChromeView } from './util.ts'

export default function SVGGridlines({
  model,
  height,
}: {
  model: LgvSvgChromeView
  height: number
}) {
  const { width } = model
  const palette = usePalette()
  const minorProps = getStrokeProps(palette.gridlineMinor)
  const majorProps = getStrokeProps(palette.gridlineMajor)
  const { major, minor } = gridlineTickXs(model)

  return (
    <SvgClipRect
      id={`gridline-clip-${svgNodeId(model)}`}
      width={width}
      height={height}
    >
      <path
        d={vlinePath(minor, 0, height)}
        strokeWidth={1}
        fill="none"
        {...minorProps}
      />
      <path
        d={vlinePath(major, 0, height)}
        strokeWidth={1}
        fill="none"
        {...majorProps}
      />
    </SvgClipRect>
  )
}
