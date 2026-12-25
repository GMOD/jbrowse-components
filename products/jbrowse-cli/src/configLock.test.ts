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
    let clock = Date.now()
    const now = jest.spyOn(Date, 'now').mockImplementation(() => {
      clock += 6000
      return clock
    })
    const { error } = await runCommand([
      'add-track-json',
      JSON.stringify(track('added')),
    ])
    now.mockRestore()
    expect(error).toBeUndefined()
    expect(readConf(ctx).tracks).toContainEqual(track('added'))
    expect(fs.existsSync('config.json.lock')).toBe(false)
  })
})

test('a stale lock this user may not delete does not block the save', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(dataDir('test_config.json'), 'config.json')
    fs.writeFileSync('config.json.lock', '')
    fs.chmodSync(ctx.dir, 0o555)
    let clock = Date.now()
    const now = jest.spyOn(Date, 'now').mockImplementation(() => {
      clock += 6000
      return clock
    })
    const { error, warnings } = await runCommand([
      'add-track-json',
      JSON.stringify(track('added')),
    ])
    now.mockRestore()
    fs.chmodSync(ctx.dir, 0o755)
    expect(error).toBeUndefined()
    expect(readConf(ctx).tracks).toContainEqual(track('added'))
    expect(warnings).toContain('config.json.lock was left by a run')
  })
})

test('a lock is waited for however old its clock says it is', async () => {
  await runInTmpDir(async ctx => {
    fs.writeFileSync('config.json', '{"tracks":[]}')
    fs.writeFileSync('config.json.lock', '')
    fs.utimesSync('config.json.lock', 0, 0)
    const saved = updateConfigFile('config.json', config => ({
      ...config,
      tracks: [track('added')],
    }))
    await new Promise(resolve => setTimeout(resolve, 200))
    expect(readConf(ctx).tracks).toEqual([])
    fs.rmSync('config.json.lock')
    await saved
    expect(readConf(ctx).tracks).toEqual([track('added')])
  })
})

test('a folder that takes no lock still has its config saved', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(dataDir('test_config.json'), 'config.json')
    fs.chmodSync(ctx.dir, 0o555)
    const { error } = await runCommand([
      'add-track-json',
      JSON.stringify(track('added')),
    ])
    fs.chmodSync(ctx.dir, 0o755)
    expect(error).toBeUndefined()
    expect(readConf(ctx).tracks).toContainEqual(track('added'))
    expect(fs.readdirSync(ctx.dir)).toEqual(['config.json'])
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
