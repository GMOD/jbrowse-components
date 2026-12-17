import { findMenuItem, menuSubItems } from '@jbrowse/display-test-utils'
import { SIDEBAR_HINT_LINE_PX } from '@jbrowse/tree-sidebar'

import { createTestEnvironment } from './testEnv.ts'
import { variantTrackMenuItems } from './variantDisplayMenuItems.ts'
import { BAND_CHIPS_HEIGHT } from './variantTopBands.ts'

test('the layout is a fetch input, and only columns reserve a connector zone', () => {
  const { display } = createTestEnvironment().createDisplay()
  expect(display.rpcProps().layout).toBe('genomic')
  expect(display.connectorsHeight).toBe(0)
  expect(display.rowsTopOffset).toBe(BAND_CHIPS_HEIGHT)

  display.setVariantLayout('columns')

  expect(display.rpcProps().layout).toBe('columns')
  // columns draw reference cells whatever the setting says
  expect(display.rpcProps()).toHaveProperty('showReference', true)
  expect(display.connectorsHeight).toBe(20)
  expect(display.rowsTopOffset).toBe(20)
})

test('Layout → Genotype matrix switches the layout both ways', () => {
  const { display } = createTestEnvironment().createDisplay()
  const matrixItem = () => {
    const item = findMenuItem(
      menuSubItems(variantTrackMenuItems(display), 'Layout'),
      'Genotype matrix',
    )
    if (!item || !('checked' in item) || !('onClick' in item)) {
      throw new Error('no "Genotype matrix" checkbox')
    }
    return item
  }

  expect(matrixItem().checked).toBe(false)
  matrixItem().onClick()
  expect(display.variantLayout).toBe('columns')
  expect(matrixItem().checked).toBe(true)
  matrixItem().onClick()
  expect(display.variantLayout).toBe('genomic')
})

test('a kept subset puts the focus chip in a line above the rows', () => {
  const { display } = createTestEnvironment().createDisplay()
  display.setSources([{ name: 'a' }, { name: 'b' }])
  const height = display.availableHeight

  display.setRowFocus(['a'])

  expect(display.rowsTopOffset).toBe(BAND_CHIPS_HEIGHT + SIDEBAR_HINT_LINE_PX)
  expect(display.availableHeight).toBe(height - SIDEBAR_HINT_LINE_PX)
})

test('columns leave the view highlight bands a gap over the track', () => {
  const { display, view } = createTestEnvironment().createDisplay()
  expect(view.nonGenomicTrackBands()).toEqual([])

  display.setVariantLayout('columns')

  expect(view.nonGenomicTrackBands()).toEqual([
    expect.objectContaining({ height: display.height }),
  ])
})

test('the highlight gap follows the backend drawing, not the setting', () => {
  const { display, view } = createTestEnvironment().createDisplay()
  const backend = (columns: boolean) =>
    ({
      columns,
      uploadRegion: jest.fn(),
      pruneRegions: jest.fn(),
      renderBlocks: jest.fn(),
      dispose: jest.fn(),
    }) as unknown as Parameters<typeof display.startRenderingBackend>[0]
  display.startRenderingBackend(backend(false))

  // the setting changes first; the genomic backend still draws
  display.setVariantLayout('columns')
  expect(view.nonGenomicTrackBands()).toEqual([])

  display.startRenderingBackend(backend(true))
  expect(view.nonGenomicTrackBands()).toEqual([
    expect.objectContaining({ height: display.height }),
  ])
})
