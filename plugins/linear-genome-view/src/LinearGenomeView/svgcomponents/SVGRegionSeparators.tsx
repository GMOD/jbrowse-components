import { usePalette } from '@jbrowse/core/ui/PaletteContext'

import { viewportSeams } from './util.ts'

import type { LgvSvgChromeView } from './util.ts'

export default function SVGRegionSeparators({
  model,
  height,
}: {
  height: number
  model: LgvSvgChromeView
}) {
  const fill = usePalette().regionSeparator
  return (
    <>
      {viewportSeams(model).map(({ key, x, width }) => (
        <rect key={key} x={x} width={width} y={0} height={height} fill={fill} />
      ))}
    </>
  )
}
