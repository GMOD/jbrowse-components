import { sequenceAssembly } from './sequenceAssembly.ts'

test('a length fills with a, and bases pass through', () => {
  const { sequence } = sequenceAssembly('volvox', { ctgA: 3, ctgB: 'ACGT' })
  expect(sequence.trackId).toBe('volvox_refseq')
  expect(sequence.adapter.features).toEqual([
    { refName: 'ctgA', uniqueId: 'volvox-ctgA', start: 0, end: 3, seq: 'aaa' },
    { refName: 'ctgB', uniqueId: 'volvox-ctgB', start: 0, end: 4, seq: 'ACGT' },
  ])
})
