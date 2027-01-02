import { PaintLayer } from '@jbrowse/core/util/paintLayer'

import { useConnectorFieldPaint } from './ConnectorLines.tsx'

import type { ConnectorCoord } from './ConnectorLines.tsx'
import type { PaintLayerOpts } from '@jbrowse/core/util/paintLayer'

/**
 * The field in an SVG export, with no hover line, tooltip or handle. Not an
 * observer: a live figure is frozen, and one subscribed to the view would slide
 * the lines across the matrix it was drawn with.
 */
export function SvgConnectorField({
  coords,
  connectorsHeight,
  width,
  strokeWidth,
  opts,
}: {
  coords: ConnectorCoord[]
  connectorsHeight: number
  width: number
  strokeWidth: number
  opts?: PaintLayerOpts
}) {
  const paint = useConnectorFieldPaint(
    coords,
    connectorsHeight,
    strokeWidth,
    width,
  )
  return coords.length === 0 || connectorsHeight <= 0 ? null : (
    <PaintLayer
      width={width}
      height={connectorsHeight}
      opts={opts}
      paint={paint}
    />
  )
}
