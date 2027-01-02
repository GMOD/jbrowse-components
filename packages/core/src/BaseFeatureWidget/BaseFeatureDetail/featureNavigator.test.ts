import { types } from '@jbrowse/mobx-state-tree'

import { ConfigurationSchema } from '../../configuration/index.ts'
import { featureNavigator } from './featureNavigator.ts'

import type { FeatureDetailsModel } from '../types.tsx'

function setup(
  navTo: (loc: unknown, grow?: number) => void,
  assemblyNames = ['hg38'],
  viewAssemblyName?: string,
) {
  const navToLocString = jest.fn(() => Promise.resolve(true))
  const view = { assemblyNames, navTo, navToLocString }
  const Widget = types
    .model('W', {})
    .volatile(() => ({ view, viewAssemblyName }))
  const Session = types
    .model({
      rpcManager: types.optional(types.frozen(), {}),
      configuration: ConfigurationSchema('test', {}),
      widget: types.optional(Widget, {}),
    })
    .volatile(() => ({
      assemblyManager: {
        has: (name: string) => name === 'hg38' || name === 'mm10',
        getCanonicalAssemblyName: (name: string) => name,
        get: () => ({
          getCanonicalRefName2: (refName: string) => refName,
          getRegionForRefName: () => ({ end: 1000 }),
          isCircularRefName: (refName: string) => refName === 'chr1',
        }),
      },
      notifyError: jest.fn(),
    }))
  const session = Session.create({})
  // the navigator reads only these two off the widget, and a plugin's own model may
  // have no viewAssemblyName
  const model = session.widget as unknown as FeatureDetailsModel
  return { locate: featureNavigator(model)!, navToLocString }
}

const feature = { uniqueId: 'f', refName: 'chr1', start: 10, end: 20 }

test('navTo keeps the region list when the feature is displayed', () => {
  const navTo = jest.fn()
  const { locate, navToLocString } = setup(navTo)
  locate(feature)!()
  expect(navTo).toHaveBeenCalledWith(
    { refName: 'chr1', start: 10, end: 20, assemblyName: 'hg38' },
    0.1,
  )
  expect(navToLocString).not.toHaveBeenCalled()
})

test("in a view of two genomes the feature is looked for on its track's", () => {
  const navTo = jest.fn()
  const { locate } = setup(navTo, ['hg38', 'mm10'], 'mm10')
  locate(feature)!()
  expect(navTo).toHaveBeenCalledWith(
    { refName: 'chr1', start: 10, end: 20, assemblyName: 'mm10' },
    0.1,
  )
})

test('a feature outside every displayed region falls back to its locus', () => {
  const { locate, navToLocString } = setup(() => {
    throw new Error('could not find a region')
  })
  locate(feature)!()
  expect(navToLocString).toHaveBeenCalledWith('chr1:11..20', 'hg38', 0.1)
})

test('a feature crossing a circular origin goes to its part before the origin', () => {
  const navTo = jest.fn()
  const { locate } = setup(navTo)
  locate({ ...feature, start: 900, end: 1100 })!()
  expect(navTo).toHaveBeenCalledWith(
    { refName: 'chr1', start: 900, end: 1000, assemblyName: 'hg38' },
    0.1,
  )
})

test('a span wholly past a circular origin goes to where it lies', () => {
  const navTo = jest.fn()
  const { locate } = setup(navTo)
  locate({ ...feature, start: 1010, end: 1040 })!()
  expect(navTo).toHaveBeenCalledWith(
    { refName: 'chr1', start: 10, end: 40, assemblyName: 'hg38' },
    0.1,
  )
})

test('a feature ending past a linear sequence goes to its span as written', () => {
  const navTo = jest.fn()
  const { locate } = setup(navTo)
  locate({ ...feature, refName: 'ctgL', start: 900, end: 1100 })!()
  expect(navTo).toHaveBeenCalledWith(
    { refName: 'ctgL', start: 900, end: 1100, assemblyName: 'hg38' },
    0.1,
  )
})

test('a feature its file marks crossing a circular origin goes to its part before it though the assembly does not list it circular', () => {
  const navTo = jest.fn()
  const { locate } = setup(navTo)
  locate({
    ...feature,
    refName: 'ctgL',
    start: 900,
    end: 1100,
    circularLength: 1000,
  })!()
  expect(navTo).toHaveBeenCalledWith(
    { refName: 'ctgL', start: 900, end: 1000, assemblyName: 'hg38' },
    0.1,
  )
})

test('a feature on an assembly the view does not show gets no link', () => {
  const { locate } = setup(jest.fn())
  expect(locate({ ...feature, assemblyName: 'mm10' })).toBeUndefined()
})
