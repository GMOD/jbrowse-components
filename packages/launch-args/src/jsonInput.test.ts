import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { checkOneStdinReader, jsonFile, jsonInput } from './jsonInput.ts'

test('a file is read, and its path is where its own paths resolve', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'json-input-'))
  const file = path.join(dir, 'c.json')
  fs.writeFileSync(file, '{"from":"the file"}')
  try {
    expect(jsonInput('--config', file)).toEqual({
      text: '{"from":"the file"}',
      file,
    })
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a byte-order mark at the start of a file is dropped', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'json-input-'))
  const file = path.join(dir, 'c.json')
  fs.writeFileSync(file, '\uFEFF{"a":1}')
  try {
    expect(jsonInput('--config', file).text).toBe('{"a":1}')
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('a value opening with a brace or bracket is the JSON itself, however long', () => {
  const long = `[${'1,'.repeat(5000)}1]`
  expect(jsonInput('--spec', ' {"type":"x"}')).toEqual({
    text: ' {"type":"x"}',
    file: undefined,
  })
  expect(jsonInput('--spec', long).text).toBe(long)
})

test('anything else is a path that is not there, and a directory says so', () => {
  expect(() => jsonInput('--session', 'missing-session.json')).toThrow(
    '--session "missing-session.json": no such file. Pass a path to a .json, the JSON itself, or "-" to read it from stdin',
  )
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'json-input-'))
  try {
    expect(() => jsonInput('--config', dir)).toThrow(
      `--config "${dir}" is a directory. Pass a path to a .json, the JSON itself, or "-" to read it from stdin`,
    )
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('jsonFile reads a path or stdin and never takes the value as JSON', () => {
  expect(() => jsonFile('--multiwig', '[1]')).toThrow(
    '--multiwig "[1]": no such file. Pass a path to a .json, or "-" to read it from stdin',
  )
})

// the module remembers that stdin was read, so these run in one test rather
// than several that would share that state
test('"-" reads stdin exactly once', () => {
  const readFileSync = jest
    .spyOn(fs, 'readFileSync')
    .mockReturnValue('{"from":"stdin"}')
  expect(jsonInput('--spec', '-')).toEqual({
    text: '{"from":"stdin"}',
    file: undefined,
  })
  expect(readFileSync).toHaveBeenLastCalledWith(0, 'utf8')
  expect(() => jsonInput('--config', '-')).toThrow(/can only be read once/)
  readFileSync.mockRestore()
})

test('only one reader takes stdin', () => {
  expect(() => {
    checkOneStdinReader([
      ['--config', '-'],
      ['--session', 's.json'],
      ['--spec', '-'],
    ])
  }).toThrow('--config and --spec cannot both read stdin (-)')
  expect(() => {
    checkOneStdinReader([
      ['--config', '-'],
      ['--spec', undefined],
    ])
  }).not.toThrow()
})
