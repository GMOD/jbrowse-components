import { setConf } from '@jbrowse/core/configuration'

import { createTestEnvironment } from './testEnv.ts'

const { createDisplay } = createTestEnvironment()

test('a default Hi-C track lists no config problem', () => {
  const { display } = createDisplay()
  expect(display.notices).toEqual([])
})

test('inverted domain ends reach the corner and the plot editor as one line', () => {
  const { display } = createDisplay()
  setConf(display.configuration, ['encoding', 'color'], {
    scale: { domainMin: 10, domainMax: 1 },
  })
  expect(display.notices).toHaveLength(1)
  expect(display.notices[0]).toMatch(
    /^encoding\.color\.scale\.domainMax: domainMax is below domainMin/,
  )
  expect(display.plotProblems(display.plot)).toEqual(display.notices)
})

test('a filter on a count the cells do not carry reaches the corner', () => {
  const { display } = createDisplay()
  setConf(display.configuration, 'filter', [
    { field: 'distance', gte: 2 },
    { field: 'control', gte: 2 },
  ])
  expect(display.notices).toEqual([
    'filter: no field "distance"; it takes observed, control',
    "filter: control is the control map's count, which only an encoding.color.field of observed/control reads",
  ])
})
