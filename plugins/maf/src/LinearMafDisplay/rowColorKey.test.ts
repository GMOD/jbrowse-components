import { rowPaletteColorAt } from '@jbrowse/core/ui/colors'

import { createMafTestEnvironment } from './testEnv.ts'

function loaded(color?: string) {
  const { display, view } = createMafTestEnvironment({
    displayConfig: color ? { rows: { color } } : {},
  }).createDisplay()
  view.setCoarseDynamicBlocks(view.dynamicBlocks, view.bpPerPx)
  display.setSamples({
    samples: [
      { name: 'hg38', label: 'Human', color: '#aa0000' },
      { name: 'panTro4', label: 'Chimp' },
    ],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  return display
}

const rowColorKey = (display: ReturnType<typeof loaded>) =>
  display.legendSpec.sections.find(s => s.id === 'rows.color')?.items ?? []

it('keys nothing by name, whose labels are the key', () => {
  const display = loaded()
  expect(display.rowColorScales).toEqual([])
  expect(rowColorKey(display)).toEqual([])
})

it('keys a row attribute, and a click focuses its rows', () => {
  const display = loaded('label')
  expect(rowColorKey(display)).toEqual([
    { value: 'Chimp', label: 'Chimp', color: rowPaletteColorAt(1) },
    { value: 'Human', label: 'Human', color: rowPaletteColorAt(0) },
  ])
  expect(display.hasLegendKey).toBe(true)
  display.focusLegendEntry('rows.color', 'Chimp')
  expect(display.rowFocus).toEqual(['panTro4'])
})

it('colors the rows by a species attribute, offering no plumbing field', () => {
  const { display } = createMafTestEnvironment({
    displayConfig: { rows: { color: 'clade' } },
  }).createDisplay()
  display.setSamples({
    samples: [
      {
        name: 'hg38',
        label: 'Human',
        assemblyName: 'hg38',
        assemblyConfigLocation: {
          uri: 'hg38.json',
          locationType: 'UriLocation',
        },
        clade: 'Primates',
      },
      { name: 'mm39', label: 'Mouse', clade: 'Glires' },
    ],
    treeNewick: undefined,
    samplesCanonical: true,
  })
  expect(display.rowColorFields).toEqual(['clade'])
  expect(display.drawnRows.map(row => row.rowColor)).toEqual([
    rowPaletteColorAt(0),
    rowPaletteColorAt(1),
  ])
})

it('focuses no entry whose one row is the hidden reference', () => {
  const { display } = createMafTestEnvironment({
    displayConfig: { rows: { color: 'clade' } },
    assemblyAliases: { hg38: 'volvox' },
  }).createDisplay()
  const clades = { hg38: 'Hominini', mm39: 'Glires', rn7: 'Glires' }
  display.setShowReferenceRow(false)
  display.setSamples({
    samples: Object.entries(clades).map(([name, clade]) => ({
      name,
      label: name,
      clade,
    })),
    treeNewick: undefined,
    samplesCanonical: true,
  })
  display.focusLegendEntry('rows.color', 'Hominini')
  expect(display.drawnRows.map(row => row.name)).toEqual(['mm39', 'rn7'])
  display.setShowReferenceRow(true)
  display.focusLegendEntry('rows.color', 'Hominini')
  expect(display.drawnRows.map(row => row.name)).toEqual(['hg38'])
})
