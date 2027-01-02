/* eslint-disable react-refresh/only-export-components */
import TriangleMatrixSvgLayer from '@jbrowse/display-kit/TriangleMatrixSvgLayer'
import { renderDisplaySvg } from '@jbrowse/display-kit/renderDisplaySvg'

import { SvgConnectorField } from '../shared/SvgConnectorField.tsx'
import { LD_CONNECTOR_STROKE_PX } from '../shared/constants.ts'
import { IndexSnpHighlightSvg } from './components/IndexSnpHighlight.tsx'
import { ConnectorLabels } from './components/VariantLabels.tsx'
import { indexSnpHighlightGeometry } from './components/indexArms.ts'
import { LD_MARKS } from './components/ldMarks.ts'

import type { ConnectorCoord } from '../shared/ConnectorLines.tsx'
import type { IndexSnpHighlightSource } from './components/indexArms.ts'
import type {
  LDRenderState,
  LDUploadData,
} from './components/ldRenderingBackendTypes.ts'
import type {
  LgvSvgBodyProps,
  LgvSvgExportable,
} from '@jbrowse/display-kit/renderDisplaySvg'
import type { ExportSvgDisplayOptions } from '@jbrowse/display-kit/types'

interface LdSvgModel extends LgvSvgExportable, IndexSnpHighlightSource {
  paintedCells: ReadonlyMap<number, LDUploadData>
  renderState: LDRenderState
  matrixTop: number
  atGenomicPositions: boolean
  connectorLineCoords: ConnectorCoord[]
  connectorsHeight: number
  drawsLabels: boolean
}

export async function renderSvg(
  model: LdSvgModel,
  opts?: ExportSvgDisplayOptions,
) {
  return renderDisplaySvg(model, opts, LdSvgBody)
}

// `LDColumnZone`'s two forms, read once: the connector field in index mode,
// and the labels in both.
function LdSvgBody({
  model,
  height,
  canvasWidth,
  overlays,
  opts,
}: LgvSvgBodyProps<LdSvgModel>) {
  const { connectorLineCoords: coords, connectorsHeight, drawsLabels } = model
  return (
    <>
      <TriangleMatrixSvgLayer
        marks={LD_MARKS}
        regions={model.paintedCells}
        state={model.renderState}
        width={canvasWidth}
        height={height}
        top={model.matrixTop}
        opts={opts}
      />
      {overlays ? (
        <IndexSnpHighlightSvg geometry={indexSnpHighlightGeometry(model)} />
      ) : null}
      {overlays && !model.atGenomicPositions ? (
        <SvgConnectorField
          coords={coords}
          connectorsHeight={connectorsHeight}
          width={canvasWidth}
          strokeWidth={LD_CONNECTOR_STROKE_PX}
          opts={opts}
        />
      ) : null}
      {overlays && drawsLabels ? <ConnectorLabels coords={coords} /> : null}
    </>
  )
}
