/**
 * @jest-environment node
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { LocalFile } from 'generic-filehandle2'

import { openLocation } from './index.ts'

let dir: string
let localPath: string

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-local-file-'))
  localPath = path.join(dir, 'reads.txt')
})

afterEach(() => {
  fs.rmSync(dir, { recursive: true })
})

const open = () =>
  openLocation({ localPath, locationType: 'LocalPathLocation' })

const text = async (file: ReturnType<typeof open>, position = 0) =>
  new TextDecoder().decode(await file.read(5, position))

test('a file rewritten on disk serves its new bytes once opened again', async () => {
  fs.writeFileSync(localPath, 'AAAAAAAAAA')
  expect(await text(open())).toBe('AAAAA')

  fs.writeFileSync(localPath, 'BBBBBBBBBBBBBBB')
  const reopened = open()
  expect(await text(reopened)).toBe('BBBBB')
  expect(await text(reopened, 10)).toBe('BBBBB')
})

test('two handles on an unchanged file share its ranges, and each stats it once', async () => {
  fs.writeFileSync(localPath, 'AAAAAAAAAA')
  const read = jest.spyOn(LocalFile.prototype, 'read')
  const stat = jest.spyOn(LocalFile.prototype, 'stat')
  const [first, second] = [open(), open()]
  await text(first)
  await text(first, 5)
  await text(second)
  expect(read).toHaveBeenCalledTimes(1)
  expect(stat).toHaveBeenCalledTimes(2)
  jest.restoreAllMocks()
})

test('a file missing at the first read is read once it is there', async () => {
  const file = open()
  await expect(text(file)).rejects.toThrow('ENOENT')
  fs.writeFileSync(localPath, 'AAAAAAAAAA')
  expect(await text(file)).toBe('AAAAA')
})
