import { readFileSync } from 'node:fs'
import path from 'node:path'

const jobs = readFileSync(
  path.join(__dirname, '../.github/workflows/push.yml'),
  'utf8',
)
  .split('\njobs:\n')[1]!
  .split(/^(?= {2}[\w-]+:$)/m)
  .flatMap(text => {
    const name = /^ {2}([\w-]+):\n/.exec(text)?.[1]
    const needs: string = /^ {4}needs:(.*(?:\n {6}.*)*)/m.exec(text)?.[1] ?? ''
    return name
      ? [{ name, needs: [...needs.matchAll(/[\w-]*\w/g)].map(m => m[0]) }]
      : []
  })

// A job promote does not wait for can fail while main moves past it.
test('main moves only after every job that does not itself wait for promote', () => {
  const gates = jobs.filter(
    j => j.name !== 'promote' && !j.needs.includes('promote'),
  )
  expect(gates.length).toBeGreaterThan(15)
  expect(jobs.find(j => j.name === 'promote')!.needs.toSorted()).toEqual(
    gates.map(j => j.name).toSorted(),
  )
})
