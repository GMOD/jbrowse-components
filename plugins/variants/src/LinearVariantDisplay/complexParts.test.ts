import { SimpleFeature } from '@jbrowse/core/util'
import { hostIsLinearView } from '@jbrowse/display-kit/foundationView'
import { clickMenuItem } from '@jbrowse/display-test-utils'

import { getSOTermAndDescription } from '../VcfFeature/util.ts'
import { complexPartsOf, complexPartsText } from '../shared/complexParts.ts'
import { recordsDisplayAt } from './recordsBand.fixture.ts'

import type VCF from '@gmod/vcf'

jest.mock('@jbrowse/display-kit/foundationView', () => ({
  ...jest.requireActual('@jbrowse/display-kit/foundationView'),
  hostIsLinearView: jest.fn(() => true),
}))

function record(CPX_INTERVALS: unknown) {
  return new SimpleFeature({
    uniqueId: 'c1',
    refName: 'chr19',
    start: 999,
    end: 5000,
    INFO: { CPX_INTERVALS },
  })
}

const INV_AND_ELSEWHERE = ['INV_chr19:1000-5000', 'DUP_chrY:4980390-4980840']

test('each interval reads as its class and span, one elsewhere marked so', () => {
  expect(complexPartsOf(record(INV_AND_ELSEWHERE))).toEqual([
    { svType: 'INV', refName: 'chr19', start: 999, end: 5000, within: true },
    {
      svType: 'DUP',
      refName: 'chrY',
      start: 4980389,
      end: 4980840,
      within: false,
    },
  ])
})

test('a contig name holding _ or : keeps it', () => {
  const [part] = complexPartsOf(record(['DUP_HLA-A*01:01_x:7-9']))
  expect(part).toMatchObject({ refName: 'HLA-A*01:01_x', start: 6, end: 9 })
})

test('a missing or malformed list is no parts', () => {
  expect(complexPartsOf(record(undefined))).toEqual([])
  expect(complexPartsOf(record(['.', 'DUP', 'WAT_chr1:1-2']))).toEqual([])
  expect(complexPartsOf(record(['DEL_chr19:4000-2000']))).toEqual([])
})

test('the hover says where a part outside the record is', () => {
  expect(
    complexPartsText(
      complexPartsOf(
        record(['INV_chrY:4980390-4980840', ...INV_AND_ELSEWHERE]),
      ),
    ),
  ).toMatch(/^INV 4Kbp; INV, DUP 451bp at chrY:4,980,390\S*$/)
})

test('the description names the kind of complex event', () => {
  const parser = { getMetadata: () => ({}) } as unknown as VCF
  const describeCpx = (info: Record<string, unknown>) =>
    getSOTermAndDescription('N', ['<CPX>'], parser, info)[1]
  expect(describeCpx({ CPX_TYPE: ['dupINV'], SVLEN: [994] })).toBe(
    '<CPX> dupINV 994bp',
  )
  expect(describeCpx({ SVLEN: [994] })).toBe('<CPX> 994bp')
  // `CPX_TYPE=.` and a bare `CPX_TYPE`, as the parser gives them
  expect(describeCpx({ CPX_TYPE: [undefined], SVLEN: [994] })).toBe(
    '<CPX> 994bp',
  )
  expect(describeCpx({ CPX_TYPE: true, SVLEN: [994] })).toBe('<CPX> 994bp')
})

test('the menu goes to a part elsewhere, and offers none for one inside the record', () => {
  const parts = complexPartsOf(
    record([...INV_AND_ELSEWHERE, 'INV_chrY:4980390-4980840']),
  )
  const { display } = recordsDisplayAt(
    [['c1', 999, 5000, '<CPX>', 'CPX', { parts }]],
    10,
  )
  display.openContextMenu({
    feature: display.featureById('c1')!,
    clientX: 0,
    clientY: 0,
  })
  const labels = display
    .contextMenuItems()
    .flatMap(i => ('label' in i ? [String(i.label)] : []))
    .filter(label => label.startsWith('Go to'))
  expect(labels).toHaveLength(1)
  expect(labels[0]).toContain('Go to DUP, INV at chrY:4,980,390')
  const navToLocString = jest
    .spyOn(display.view, 'navToLocString')
    .mockResolvedValue(true)
  clickMenuItem(display.contextMenuItems(), labels[0]!)
  expect(navToLocString).toHaveBeenCalledWith(
    expect.stringContaining('chrY'),
    display.view.assemblyNames[0],
    0.2,
  )
  // a ring has no view to move
  jest.mocked(hostIsLinearView).mockReturnValue(false)
  expect(
    display
      .contextMenuItems()
      .filter(i => 'label' in i && /^(Go|Zoom) to/.test(`${i.label}`)),
  ).toEqual([])
})
