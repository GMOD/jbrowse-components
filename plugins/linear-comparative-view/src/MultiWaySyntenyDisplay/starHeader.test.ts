import { createDisplayWithSession } from './testEnv.ts'

async function until(done: () => boolean) {
  const deadline = Date.now() + 5000
  while (!done() && Date.now() < deadline) {
    await new Promise(r => setTimeout(r, 10))
  }
  expect(done()).toBe(true)
}

test('an untiered source declaring no lanes is asked for its header, which can name a star anchor', async () => {
  const { display } = createDisplayWithSession({
    syntenyAdapter: { type: 'PAFAdapter' },
    trackAssemblyNames: ['volvox', 'volvox_ins', 'volvox_del'],
    geneTracks: [],
    rpc: async name =>
      name === 'CoreGetInfo' ? { anchorAssemblyName: 'volvox' } : [],
  })
  await until(() => display.starAnchor === 'volvox')
  expect(display.canReanchor).toBe(false)
})
