import { getSnapshot } from '@jbrowse/mobx-state-tree'

import { makeFlatbushItem } from '../RenderFeatureDataRPC/testUtils.ts'
import {
  clickContextMenuItem,
  createTestEnvironment,
  rightClick,
} from './testEnv.ts'

import type { SubfeatureInfo } from '../RenderFeatureDataRPC/rpcTypes.ts'

const gene = makeFlatbushItem({
  featureId: 'EDEN',
  type: 'gene',
  name: 'EDEN',
  startBp: 1050,
  endBp: 9000,
})

const eden1: SubfeatureInfo = {
  kind: 'subfeature',
  featureId: 'EDEN.1',
  type: 'mRNA',
  startBp: 1050,
  endBp: 9000,
  topPx: 0,
  bottomPx: 10,
  parentFeatureId: 'EDEN',
  displayLabel: 'EDEN.1',
}

function loadedGene(subfeatureInfos: SubfeatureInfo[]) {
  return { regions: [{ data: { flatbushItems: [gene], subfeatureInfos } }] }
}

describe('feature "Get sequence" context menu', () => {
  it('opens the feature sequence dialog for the clicked feature', () => {
    const { createDisplay } = createTestEnvironment()
    const { display, session } = createDisplay(undefined, loadedGene([]))

    rightClick(display, gene)
    clickContextMenuItem(display, 'Get sequence...')

    expect(session.queuedDialogs).toHaveLength(1)
    expect(session.queuedDialogs[0]![1]).toMatchObject({
      parentFeatureId: 'EDEN',
      featureId: 'EDEN',
      displayedRegionIndex: 0,
      assemblyName: 'volvox',
    })
  })

  it('descends to the clicked isoform, as "open feature details" does', () => {
    const { createDisplay } = createTestEnvironment()
    const { display, session } = createDisplay(undefined, loadedGene([eden1]))

    rightClick(display, gene, eden1)
    clickContextMenuItem(display, 'Get sequence...')

    expect(session.queuedDialogs[0]![1]).toMatchObject({
      parentFeatureId: 'EDEN',
      featureId: 'EDEN.1',
    })
  })

  it('fetches the drawn feature, not whatever the subfeature calls its parent', () => {
    const { createDisplay } = createTestEnvironment()
    const nested: SubfeatureInfo = { ...eden1, parentFeatureId: 'EDEN.1' }
    const { display, session } = createDisplay(undefined, loadedGene([nested]))

    rightClick(display, gene, nested)
    clickContextMenuItem(display, 'Get sequence...')

    expect(session.queuedDialogs[0]![1]).toMatchObject({
      parentFeatureId: 'EDEN',
      featureId: 'EDEN.1',
    })
  })

  it('publishes sequence panel hovers for the LGV crosshair', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    const pos = { refName: 'ctgA', start: 100, end: 101 }

    display.setSequenceHoverPosition(pos)
    expect(display.sequenceHoverPosition).toEqual(pos)
    expect(getSnapshot(display)).not.toHaveProperty('sequenceHoverPosition')

    display.setSequenceHoverPosition(undefined)
    expect(display.sequenceHoverPosition).toBeUndefined()
  })
})
