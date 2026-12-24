/**
 * @jest-environment node
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { writeFileAtomic } from './writeFileAtomic.ts'

let dir: string
const platform = process.platform

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-atomic-'))
})

afterEach(() => {
  Object.defineProperty(process, 'platform', { value: platform })
  jest.restoreAllMocks()
  fs.rmSync(dir, { recursive: true, force: true })
})

function failRenames(times: number, code: string) {
  const rename = fs.promises.rename
  let failures = 0
  return jest
    .spyOn(fs.promises, 'rename')
    .mockImplementation(async (from, to) => {
      if (failures++ < times) {
        throw Object.assign(new Error(`${code}: rename`), { code })
      }
      return rename(from, to)
    })
}

// Antivirus and the search indexer hold a just-written file open for a moment,
// and Windows refuses a rename over it for that long; the autosave writes once
// a second, so failing outright was an error toast per save.
test('a rename Windows refuses for a moment is retried', async () => {
  Object.defineProperty(process, 'platform', { value: 'win32' })
  const rename = failRenames(2, 'EPERM')
  const file = path.join(dir, 'session.json')

  await writeFileAtomic(file, '{"a":1}')

  expect(rename).toHaveBeenCalledTimes(3)
  expect(fs.readFileSync(file, 'utf8')).toBe('{"a":1}')
  expect(fs.readdirSync(dir)).toEqual(['session.json'])
})

test('elsewhere the same codes fail at once and leave no temp file', async () => {
  Object.defineProperty(process, 'platform', { value: 'linux' })
  const rename = failRenames(1, 'EACCES')
  const file = path.join(dir, 'session.json')

  await expect(writeFileAtomic(file, '{}')).rejects.toThrow('EACCES')

  expect(rename).toHaveBeenCalledTimes(1)
  expect(fs.readdirSync(dir)).toEqual([])
})

test('a link stays a link, and the file it points to is the one written', async () => {
  const file = path.join(dir, 'real.json')
  const link = path.join(dir, 'config.json')
  fs.writeFileSync(file, '{}')
  fs.symlinkSync('real.json', link)

  await writeFileAtomic(link, '{"a":1}')

  expect(fs.readlinkSync(link)).toBe('real.json')
  expect(fs.readFileSync(file, 'utf8')).toBe('{"a":1}')
})

test('the file keeps its mode', async () => {
  const file = path.join(dir, 'config.json')
  fs.writeFileSync(file, '{}')
  fs.chmodSync(file, 0o660)

  await writeFileAtomic(file, '{"a":1}')

  expect(fs.statSync(file).mode & 0o777).toBe(0o660)
})

test('a read-only file is refused rather than replaced', async () => {
  const file = path.join(dir, 'config.json')
  fs.writeFileSync(file, '{}')
  fs.chmodSync(file, 0o444)

  await expect(writeFileAtomic(file, '{"a":1}')).rejects.toThrow('EACCES')

  expect(fs.readFileSync(file, 'utf8')).toBe('{}')
})
