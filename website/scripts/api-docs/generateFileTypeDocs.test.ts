import { renderFormatList } from './generateFileTypeDocs.ts'

const row = (format: string, adapter: string) => ({
  format,
  adapter,
  trackType: 'FeatureTrack',
  note: '',
})

test('names a format once, however many adapters read it', () => {
  expect(
    renderFormatList({
      variants: [
        row('VCF (tabix)', 'VcfTabixAdapter'),
        row('VCF (plain)', 'VcfAdapter'),
        row('BCF', 'BcfAdapter'),
      ],
    }),
  ).toMatch(/^- \*\*Variants\*\* - BCF, VCF$/m)
})

test('leaves out an adapter that computes from files already listed', () => {
  expect(
    renderFormatList({
      quantitative: [
        row('BigWig', 'BigWigAdapter'),
        row('GC content', 'GCContentAdapter'),
      ],
    }),
  ).toMatch(/^- \*\*Quantitative signal\*\* - BigWig$/m)
})

test('a group with no heading fails rather than going missing', () => {
  expect(() =>
    renderFormatList({ methylation: [row('X', 'XAdapter')] }),
  ).toThrow('methylation')
})
