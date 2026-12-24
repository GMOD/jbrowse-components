/**
 * @jest-environment node
 */

import fs from 'node:fs'

import { updateConfigFile } from './commands/shared/config-operations.ts'
import {
  ctxDir,
  dataDir,
  readConf,
  runCommand,
  runInTmpDir,
} from './testUtils.ts'

const track = (trackId: string) => ({ type: 'FeatureTrack', trackId })

test('commands saving at once keep the track each one adds', async () => {
  await runInTmpDir(async ctx => {
    fs.writeFileSync('config.json', '{"tracks":[]}')
    const ids = Array.from({ length: 20 }, (_, i) => `t${i}`)
    await Promise.all(
      ids.map(id =>
        updateConfigFile('config.json', config => ({
          ...config,
          tracks: [...(config.tracks ?? []), track(id)],
        })),
      ),
    )
    expect(
      readConf(ctx)
        .tracks.map((t: { trackId: string }) => t.trackId)
        .sort(),
    ).toEqual(ids.sort())
    expect(fs.readdirSync(ctx.dir)).toEqual(['config.json'])
  })
})

test('a lock left by a killed run does not block the next one', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(dataDir('test_config.json'), 'config.json')
    fs.writeFileSync('config.json.lock', '')
    const minuteAgo = Date.now() / 1000 - 60
    fs.utimesSync('config.json.lock', minuteAgo, minuteAgo)
    const { error } = await runCommand([
      'add-track-json',
      JSON.stringify(track('added')),
    ])
    expect(error).toBeUndefined()
    expect(readConf(ctx).tracks).toContainEqual(track('added'))
    expect(fs.existsSync('config.json.lock')).toBe(false)
  })
})

test('a save that fails leaves the config whole', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(dataDir('test_config.json'), 'config.json')
    const before = fs.readFileSync(ctxDir(ctx, 'config.json'), 'utf8')
    const rename = jest
      .spyOn(fs.promises, 'rename')
      .mockRejectedValue(new Error('ENOSPC'))
    const { error } = await runCommand([
      'add-track-json',
      JSON.stringify(track('added')),
    ])
    rename.mockRestore()
    expect(error?.message).toContain('ENOSPC')
    expect(fs.readdirSync(ctx.dir)).toEqual(['config.json'])
    expect(fs.readFileSync(ctxDir(ctx, 'config.json'), 'utf8')).toBe(before)
  })
})
