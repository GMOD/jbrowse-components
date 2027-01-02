/**
 * @jest-environment node
 */

import fs from 'node:fs'

import { runInTmpDir } from '../../testUtils.ts'
import { placeFiles } from './placeFiles.ts'

function put(dest: string, text: string) {
  return { dest, write: (part: string) => fs.promises.writeFile(part, text) }
}

test('a save that fails after the files are in place puts the old ones back', async () => {
  await runInTmpDir(async () => {
    fs.writeFileSync('a', 'old')
    await expect(
      placeFiles([put('a', 'new'), put('b', 'new')], {
        force: true,
        save: () => Promise.reject(new Error('disk full')),
      }),
    ).rejects.toThrow('disk full')
    expect(fs.readdirSync('.')).toEqual(['a'])
    expect(fs.readFileSync('a', 'utf8')).toBe('old')
  })
})

test('nothing but the files themselves is left once they are in place', async () => {
  await runInTmpDir(async () => {
    fs.writeFileSync('mine', 'mine')
    fs.symlinkSync('mine', 'a')
    await placeFiles([put('a', 'new')], { force: true })
    expect(fs.readdirSync('.').sort()).toEqual(['a', 'mine'])
    expect(fs.readFileSync('mine', 'utf8')).toBe('mine')
    expect(fs.readFileSync('a', 'utf8')).toBe('new')
  })
})

test('a file that arrives while another is written is refused, not replaced', async () => {
  await runInTmpDir(async () => {
    const write = (part: string) => {
      fs.writeFileSync('a', 'theirs')
      return fs.promises.writeFile(part, 'ours')
    }
    await expect(placeFiles([{ dest: 'a', write }], {})).rejects.toThrow(
      'EEXIST',
    )
    expect(fs.readdirSync('.')).toEqual(['a'])
    expect(fs.readFileSync('a', 'utf8')).toBe('theirs')
  })
})

test.each(['another file there', 'the file itself'])(
  'a move keeps a source whose path holds a later version: %s',
  async how => {
    await runInTmpDir(async () => {
      const warn = jest.spyOn(console, 'warn').mockImplementation(() => {})
      fs.writeFileSync('mine', 'first')
      fs.mkdirSync('site')
      const move = {
        dest: 'site/mine',
        write: (part: string) => fs.promises.copyFile('mine', part),
        source: 'mine',
      }
      const save = async () => {
        if (how === 'another file there') {
          fs.rmSync('mine')
        }
        fs.writeFileSync('mine', 'second version')
      }
      await placeFiles([move], { save })
      expect(fs.readFileSync('mine', 'utf8')).toBe('second version')
      expect(fs.readFileSync('site/mine', 'utf8')).toBe('first')
      expect(warn.mock.calls.flat().join(' ')).toContain('mine changed while')
      warn.mockRestore()
    })
  },
)

test('a move keeps its source until the save, and another .part file', async () => {
  await runInTmpDir(async () => {
    fs.writeFileSync('mine', 'mine')
    fs.mkdirSync('site')
    fs.writeFileSync('site/mine.part', 'my own')
    const move = {
      dest: 'site/mine',
      write: (part: string) => fs.promises.link('mine', part),
      source: 'mine',
    }
    await placeFiles([move], {
      save: async () => {
        expect(fs.readFileSync('mine', 'utf8')).toBe('mine')
      },
    })
    expect(fs.existsSync('mine')).toBe(false)
    expect(fs.readdirSync('site').sort()).toEqual(['mine', 'mine.part'])
  })
})
