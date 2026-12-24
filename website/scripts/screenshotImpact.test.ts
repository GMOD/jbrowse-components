/// <reference types="jest" />

import { execFileSync } from 'node:child_process'
import path from 'node:path'

// Which figures `--affected` picks for a change. Selecting too few is silent: a
// run that renders nothing reads as nothing to do. Run in node, since the module
// reaches puppeteer, which jest cannot transform.
const cases = {
  fixtureConfig: 'test_data/volvox/config.json',
  fixtureData: 'test_data/volvox/volvox-sorted.bam',
  fixtureIndex: 'test_data/volvox/volvox-sorted.bam.bai',
  sharedData: 'test_data/ce11.26way.nh',
  demoConfig: 'demos/cgiab/config.json',
  jb2export: 'products/jbrowse-img/src/bin.ts',
  embedded: 'products/jbrowse-react-linear-genome-view/src/index.ts',
  features: 'plugins/features/src/index.ts',
  savedSession: 'website/scripts/specs/kras_g12c.session.json',
  verdicts: 'website/scripts/screenshot-review.json',
  docs: 'website/docs/faq.md',
  generator: 'website/scripts/screenshot-ready.ts',
}

const script = `
const { selectAffected, selectCover } = await import('./screenshot-impact.ts')
const { specs } = await import('./screenshot-specs.ts')
const out = {}
for (const [name, file] of Object.entries(${JSON.stringify(cases)})) {
  const { kind, names } = await selectAffected([file])
  out[name] = { kind, names: [...(names ?? [])] }
}
const modes = Object.fromEntries(specs.map(s => [s.name, s.mode]))
console.log(JSON.stringify({ out, modes, cover: selectCover().size }))
`

const { out, modes, cover } = JSON.parse(
  execFileSync('node', ['--input-type=module', '-e', script], {
    cwd: path.resolve('website/scripts'),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  }),
) as {
  out: Record<keyof typeof cases, { kind: string; names: string[] }>
  modes: Record<string, string>
  cover: number
}

const ofMode = (mode: string) =>
  Object.keys(modes).filter(name => modes[name] === mode)

test('a fixture config, by the path git gives it, and the data it names', () => {
  expect(out.fixtureConfig.names.length).toBeGreaterThan(20)
  for (const { names } of [out.fixtureData, out.fixtureIndex]) {
    expect(names).toEqual(expect.arrayContaining(out.fixtureConfig.names))
  }
  expect(out.sharedData.names.length).toBeGreaterThan(0)
})

test('a hosted demo config', () => {
  expect(out.demoConfig.names).toEqual(
    expect.arrayContaining([expect.stringMatching(/^sv_cgiab\//)]),
  )
})

test('a product that draws a mode of its own', () => {
  expect(out.jb2export.names.sort()).toEqual(ofMode('cli').sort())
  expect(out.embedded.names).toEqual(ofMode('embedded'))
})

test('a plugin whose track a click opens', () => {
  expect(out.features.names).toEqual(
    expect.arrayContaining(['recent_tracks', 'pangenome/rgfa_strain_launch']),
  )
})

test('a saved session a spec module reads', () => {
  expect(out.savedSession.names).toEqual(['protein/kras_g12c'])
})

test('a review verdict or a docs page renders nothing', () => {
  expect(out.verdicts.kind).toBe('none')
  expect(out.docs.kind).toBe('none')
})

test('a generator module renders everything', () => {
  expect(out.generator.kind).toBe('all')
})

test('the cover set is a small part of the corpus', () => {
  expect(cover).toBeGreaterThan(10)
  expect(cover).toBeLessThan(60)
})
