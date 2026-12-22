import { waitFor } from '@testing-library/react'

import {
  makeFeatureData,
  makeFlatbushItem,
  packStackedGenes,
} from '../RenderFeatureDataRPC/testUtils.ts'
import {
  clickContextMenuItem,
  contextMenuLabels,
  createLoadedDisplay,
  createTestEnvironment,
  rightClick,
} from './testEnv.ts'

import type { SubfeatureInfo } from '../RenderFeatureDataRPC/rpcTypes.ts'
import type { TestDisplay } from './testEnv.ts'

const ctgA = { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 10_000 }

const gene = makeFlatbushItem({
  featureId: 'EDEN',
  type: 'gene',
  name: 'EDEN',
  startBp: 1050,
  endBp: 9000,
})

const transcript: SubfeatureInfo = {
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

function open(display: TestDisplay, hgvsLabel?: string, tooltipText?: string) {
  display.setRpcData(
    0,
    makeFeatureData({ flatbushItems: [gene], subfeatureInfos: [transcript] }),
    ctgA,
  )
  rightClick(display, gene, transcript, { hgvsLabel, tooltipText })
}

describe('HGVS position context menu', () => {
  it('offers the clicked position, naming it in the label', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    open(display, 'EDEN.1:c.93+1')

    expect(contextMenuLabels(display)).toContain(
      'Copy HGVS position (EDEN.1:c.93+1)',
    )
  })

  it('offers nothing when the click resolved no position', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    open(display)

    expect(
      contextMenuLabels(display).some(l => String(l).startsWith('Copy HGVS')),
    ).toBe(false)
    expect(contextMenuLabels(display)).toContain('Open feature details')
  })
})

describe('Copy tooltip context menu item', () => {
  it('offers a tooltip copy when the hit resolved tooltip text', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    open(display, undefined, 'EDEN.1\nexon 2/3 c.93+1')

    expect(contextMenuLabels(display)).toContain('Copy tooltip text')
  })

  it('offers nothing when the hit resolved no tooltip text', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    open(display)

    expect(contextMenuLabels(display)).not.toContain('Copy tooltip text')
  })
})

function mockClipboard() {
  const writeText = jest.fn().mockResolvedValue(undefined)
  Object.defineProperty(navigator, 'clipboard', {
    value: { writeText },
    configurable: true,
  })
  // copyToClipboard gates the async API on `isSecureContext` and otherwise
  // falls back to execCommand, which jsdom does not implement.
  Object.defineProperty(window, 'isSecureContext', {
    value: true,
    configurable: true,
  })
  return writeText
}

describe('Copy location context menu item', () => {
  it('copies the feature span as a locString', async () => {
    const writeText = mockClipboard()
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    open(display)

    expect(contextMenuLabels(display)).toContain('Copy location')
    clickContextMenuItem(display, 'Copy location')

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('ctgA:1,051..9,000')
    })
  })

  it('copies the whole gene when the track trimmed its isoforms', async () => {
    const writeText = mockClipboard()
    const { display } = createLoadedDisplay({
      regions: [
        {
          data: packStackedGenes([
            {
              featureId: 'g',
              startBp: 100,
              endBp: 2000,
              isoforms: 10,
              spans: [
                [100, 1000],
                ...Array.from(
                  { length: 9 },
                  () => [100, 2000] as [number, number],
                ),
              ],
            },
          ]),
        },
      ],
    })
    display.setHeight(20)
    const drawn = display.featureIdIndex.get('g')!
    expect(drawn.endBp).toBe(1000)

    rightClick(display, drawn)
    clickContextMenuItem(display, 'Copy location')

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('ctgA:101..2,000')
    })
  })

  it('copies the whole gene when the worker drew one transcript of it', async () => {
    const writeText = mockClipboard()
    const drawn = makeFlatbushItem({
      featureId: 'g',
      startBp: 1100,
      endBp: 1500,
      wholeSpan: [100, 2500],
    })
    const { display } = createLoadedDisplay({
      regions: [{ data: { flatbushItems: [drawn] } }],
    })

    rightClick(display, drawn)
    clickContextMenuItem(display, 'Copy location')

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('ctgA:101..2,500')
    })
  })

  it('copies the base a zero-length feature is painted at', async () => {
    const writeText = mockClipboard()
    const insertion = makeFlatbushItem({
      featureId: 'ins',
      type: 'insertion',
      startBp: 4000,
      endBp: 4000,
    })
    const { display } = createLoadedDisplay({
      regions: [{ data: { flatbushItems: [insertion] } }],
    })

    rightClick(display, insertion)
    clickContextMenuItem(display, 'Copy location')

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('ctgA:4,001')
    })
  })

  it('offers nothing when the hit region is no longer loaded', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    rightClick(display, gene)

    expect(contextMenuLabels(display)).not.toContain('Copy location')
  })
})

describe('Feature info (JSON) copy', () => {
  it('copies the transcript clicked on the piece of a gene past a circular origin', async () => {
    const writeText = mockClipboard()
    const { createDisplay } = createTestEnvironment()
    const { display, mockRpcCall } = createDisplay()
    const span = { refName: 'ctgA', start: 1050, end: 9000 }
    mockRpcCall.mockResolvedValue({
      feature: {
        ...span,
        uniqueId: 'gene',
        type: 'gene',
        subfeatures: [
          { ...span, uniqueId: 'gene-0', type: 'mRNA', name: 'first' },
          { ...span, uniqueId: 'gene-1', type: 'mRNA', name: 'second' },
        ],
      },
    })
    const tail = { ...gene, featureId: 'gene-origin' }
    const clicked = {
      ...transcript,
      featureId: 'gene-origin-1',
      parentFeatureId: 'gene-origin',
      displayLabel: 'second',
    }
    display.setRpcData(
      0,
      makeFeatureData({ flatbushItems: [tail], subfeatureInfos: [clicked] }),
      ctgA,
    )
    rightClick(display, tail, clicked)
    clickContextMenuItem(display, 'Copy second attributes (JSON)')

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledTimes(1)
    })
    expect(JSON.parse(writeText.mock.calls[0][0])).toMatchObject({
      type: 'mRNA',
      name: 'second',
    })
  })

  it('offers both the subfeature and the whole feature, named individually', () => {
    const { createDisplay } = createTestEnvironment()
    const { display } = createDisplay()
    open(display)

    expect(contextMenuLabels(display)).toContain(
      'Copy EDEN.1 attributes (JSON)',
    )
    expect(contextMenuLabels(display)).toContain('Copy EDEN attributes (JSON)')
  })
})
