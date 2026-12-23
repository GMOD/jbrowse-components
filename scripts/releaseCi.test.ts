import { failedJobs, onlyMissedRunners } from './releaseCi.ts'

const job = (name: string, conclusion: string) => ({
  id: name,
  name,
  conclusion,
})
const missedMac = ({ id }: { id: string }) => id === 'mac'

test('a job no runner took is named and does not count as failed', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const failed = failedJobs(
    [
      job('lint', 'success'),
      job('windows', 'skipped'),
      job('running', ''),
      job('test', 'failure'),
      job('stopped', 'cancelled'),
      job('mac', 'cancelled'),
    ],
    missedMac,
  )
  expect(failed.map(j => j.name)).toEqual(['test', 'stopped'])
  expect(warn).toHaveBeenCalledTimes(1)
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('mac'))
  warn.mockRestore()
})

test('a failed run passes only when a missed runner explains all of it', () => {
  const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
  const mac = job('mac', 'cancelled')
  expect(onlyMissedRunners([job('lint', 'success'), mac], missedMac)).toBe(true)
  expect(onlyMissedRunners([job('test', 'failure'), mac], missedMac)).toBe(
    false,
  )
  expect(onlyMissedRunners([], missedMac)).toBe(false)
  warn.mockRestore()
})
