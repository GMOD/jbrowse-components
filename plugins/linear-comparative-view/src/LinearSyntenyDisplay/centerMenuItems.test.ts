import { resolveSubMenu } from '@jbrowse/core/ui'

import { centerMenuItems } from './centerMenuItems.ts'

import type { FeatPos, LinearSyntenyDisplayModel } from './model.ts'

jest.mock('@jbrowse/core/util', () => ({
  ...jest.requireActual('@jbrowse/core/util'),
  getSession: () => ({}),
}))

const model = { view: {}, level: 0 } as unknown as LinearSyntenyDisplayModel

const alignment: FeatPos = {
  id: 'f1',
  lodTier: 'fine',
  strand: 1,
  name: '',
  refName: 'chr1',
  start: 0,
  end: 100,
  assemblyName: 'hg38',
  mate: { start: 0, end: 100, refName: 'chr2', assemblyName: 'mm10' },
  attributes: {},
}
const genePair = { ...alignment, mate: { ...alignment.mate, name: 'geneB' } }
const stretch = { uniqueId: 'f1', refName: 'chr1', start: 0, end: 40 }

function labels(feature: FeatPos, clicked?: typeof stretch) {
  return centerMenuItems({ model, feature, stretch: clicked }).map(item =>
    'subMenu' in item
      ? [
          item.label,
          resolveSubMenu(item).map(sub => 'label' in sub && sub.label),
        ]
      : 'label' in item && item.label,
  )
}

const BLOCK = [
  'Whole synteny block',
  'Left end of synteny block',
  'Right end of synteny block',
]

test('the targets share one submenu, the narrowest first', () => {
  expect(labels(alignment, stretch)).toEqual([
    [
      'Center view on',
      ['This stretch of matches', 'Whole alignment', ...BLOCK],
    ],
  ])
  expect(labels(alignment)).toEqual([
    ['Center view on', ['This feature', ...BLOCK]],
  ])
})

test('a gene pair with no stated block has the one row and no submenu', () => {
  expect(labels(genePair)).toEqual(['Center view on this feature'])
})
