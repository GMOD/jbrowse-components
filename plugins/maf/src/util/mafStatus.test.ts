import { describeMafStatus } from './mafStatus.ts'

test('describeMafStatus explains each status', () => {
  expect(describeMafStatus('C')).toMatch(/contiguous/)
  expect(describeMafStatus('n')).toMatch(/bridged/)
  expect(describeMafStatus('M')).toMatch(/Ns/)
  expect(describeMafStatus('T')).toMatch(/tandem duplication/)
})
