import { legendSpecOf } from '@jbrowse/core/ui/colorScale'
import { legendEntries } from '@jbrowse/core/ui/legendSpec'
import { defaultStyleTheme } from '@jbrowse/core/ui/styleTheme'
import { types } from '@jbrowse/mobx-state-tree'

import { circularKey, circularLegendSpec } from './circularLegend.ts'

import type { CircularLegendSource } from './circularLegend.ts'

function viewWith(tracks: { name: string; display: CircularLegendSource }[]) {
  const View = types.model('View', {}).volatile(() => ({
    tracks: tracks.map(({ name, display }) => ({
      configuration: { name, trackId: name, type: 'FeatureTrack' },
      displays: [{ id: `${name}-display`, ...display }],
    })),
  }))
  const Session = types.model('Session', { view: View }).volatile(() => ({
    rpcManager: {},
    configuration: {},
    assemblies: [],
  }))
  return Session.create({ view: {} }).view as unknown as Parameters<
    typeof circularLegendSpec
  >[0]
}

test('an export leaves out the key row of a track it did not draw', () => {
  const spec = circularLegendSpec(
    viewWith([
      { name: 'coverage', display: { legendColor: '#1565c0' } },
      { name: 'reads', display: { legendColor: '#ff8500' } },
    ]),
    undefined,
    ['reads-display'],
  )
  expect(spec.sections).toEqual([
    { id: 'tracks', items: [{ label: 'coverage', color: '#1565c0' }] },
  ])
})

test('a row per track, named by the track, in the color it paints', () => {
  const spec = circularLegendSpec(
    viewWith([
      { name: '<i>coverage</i>', display: { legendColor: '#1565c0' } },
      { name: 'translocations', display: { legendColor: '#ff8500' } },
    ]),
  )
  expect(spec.sections).toEqual([
    {
      id: 'tracks',
      items: [
        { label: 'coverage', color: '#1565c0' },
        { label: 'translocations', color: '#ff8500' },
      ],
    },
  ])
})

test('a ring stacking sources in their own colors keys each under the track', () => {
  const spec = circularLegendSpec(
    viewWith([
      {
        name: 'COLO829 coverage',
        display: {
          legendColor: '#d7191c',
          legendSources: [
            { label: 'Tumor', color: '#d7191c' },
            { label: 'Normal', color: '#2c7bb6' },
          ],
        },
      },
      { name: 'SVs', display: { legendColor: '#ff8500' } },
    ]),
  )
  expect(spec.sections).toEqual([
    { id: 'tracks', items: [{ label: 'SVs', color: '#ff8500' }] },
    {
      id: 'COLO829 coverage-display',
      title: 'COLO829 coverage',
      items: [
        { label: 'Tumor', color: '#d7191c' },
        { label: 'Normal', color: '#2c7bb6' },
      ],
    },
  ])
})

test('a density ring shows its ramp under the track name', () => {
  const gradient = { stops: [], minLabel: '0', maxLabel: '12' }
  const spec = circularLegendSpec(
    viewWith([
      {
        name: 'gene density',
        display: {
          legendColor: '#1565c0',
          legendSpec: {
            sections: [{ id: 'score', items: [{ label: '', gradient }] }],
          },
        },
      },
    ]),
  )
  expect(spec.sections[0]?.items).toEqual([{ label: 'gene density', gradient }])
})

test('a ring coloring by a field keys its colors under the track name', () => {
  const spec = circularLegendSpec(
    viewWith([
      { name: 'translocations', display: { legendColor: '#ff8500' } },
      {
        name: 'genes',
        display: {
          legendColor: '#1565c0',
          legendSpec: {
            sections: [
              {
                id: 'color',
                items: [
                  { label: 'protein_coding', color: '#1b9e77' },
                  { label: 'lncRNA', color: '#d95f02' },
                ],
              },
            ],
          },
        },
      },
    ]),
  )
  expect(spec.sections).toEqual([
    { id: 'tracks', items: [{ label: 'translocations', color: '#ff8500' }] },
    {
      id: 'genes-display-color',
      title: 'genes',
      items: [
        { label: 'protein_coding', color: '#1b9e77' },
        { label: 'lncRNA', color: '#d95f02' },
      ],
    },
  ])
})

test("a track's section keeps its id when a track before it is hidden", () => {
  const byField = (name: string) => ({
    name,
    display: {
      legendSpec: {
        sections: [
          {
            id: 'color',
            items: [
              { label: 'DEL', color: '#1b9e77' },
              { label: 'DUP', color: '#d95f02' },
            ],
          },
        ],
      },
    },
  })
  const both = circularLegendSpec(viewWith([byField('a'), byField('b')]))
  const alone = circularLegendSpec(viewWith([byField('b')]))
  expect(both.sections.map(s => s.id)).toEqual([
    'a-display-color',
    'b-display-color',
  ])
  expect(alone.sections.map(s => s.id)).toEqual(['b-display-color'])
})

test('a track with no single color, such as a jexl stroke, is left out', () => {
  const spec = circularLegendSpec(viewWith([{ name: 'svs', display: {} }]))
  expect(spec.sections).toEqual([])
})

test('given a palette, a ring keys the colors it paints in that theme', () => {
  const swatches = (color: string) => ({
    sections: [
      {
        id: 'color',
        items: [
          { label: 'forward', color },
          { label: 'reverse', color: '#999' },
        ],
      },
    ],
  })
  const view = viewWith([
    {
      name: 'reads',
      display: {
        legendSpec: swatches('#123456'),
        legendSpecIn: palette => swatches(palette.text.primary),
      },
    },
  ])
  const { palette } = defaultStyleTheme
  expect(circularLegendSpec(view).sections[0]?.items[0]?.color).toBe('#123456')
  expect(circularLegendSpec(view, palette).sections[0]?.items[0]?.color).toBe(
    palette.text.primary,
  )
})

test("a lone track coloring by a field titles the key with that track's scale", () => {
  const { sections } = circularLegendSpec(
    viewWith([
      {
        name: 'NCBI genes',
        display: {
          legendSpec: {
            sections: [
              {
                id: 'color',
                title: 'type',
                items: [
                  { label: 'gene', color: '#1b9e77' },
                  { label: 'tRNA', color: '#d95f02' },
                ],
              },
            ],
          },
        },
      },
    ]),
  )
  expect(circularKey(sections).title).toBe('NCBI genes: type')
})

test('a key of several sections, or of single-color rows, has no title', () => {
  const field = {
    id: 'genes',
    title: 'genes: type',
    items: [{ label: 'gene', color: '#1b9e77' }],
  }
  const rows = { id: 'tracks', items: [{ label: 'svs', color: '#ff8500' }] }
  expect(circularKey([rows, field]).title).toBeUndefined()
  expect(circularKey([rows]).title).toBeUndefined()
  expect(circularKey([{ ...field, items: [] }, rows]).title).toBeUndefined()
})

test('a lone synteny ramp prints its title once, on the bar', () => {
  const { sections } = legendSpecOf([
    {
      kind: 'ramp',
      id: 'identity',
      title: 'Identity',
      domain: [0, 1],
      stops: [
        { offset: 0, color: '#000' },
        { offset: 1, color: '#fff' },
      ],
    },
  ])
  const labels = legendEntries(circularKey(sections)).map(e => e.label)
  expect(labels.filter(label => label === 'Identity')).toHaveLength(1)
})
