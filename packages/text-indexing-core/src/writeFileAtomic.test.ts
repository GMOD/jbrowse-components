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
  // resolved, since macOS's temp folder is a link and the mocks compare paths
  dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'jb-atomic-')))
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

test('elsewhere a full disk fails at once, leaving the old file and no temp file', async () => {
  Object.defineProperty(process, 'platform', { value: 'linux' })
  const rename = failRenames(1, 'ENOSPC')
  const file = path.join(dir, 'session.json')
  fs.writeFileSync(file, 'old')

  await expect(writeFileAtomic(file, '{}')).rejects.toThrow('ENOSPC')

  expect(rename).toHaveBeenCalledTimes(1)
  expect(fs.readdirSync(dir)).toEqual(['session.json'])
  expect(fs.readFileSync(file, 'utf8')).toBe('old')
})

describe('a file its folder will not let be replaced is written in place', () => {
  let file: string
  let inode: number

  beforeEach(() => {
    Object.defineProperty(process, 'platform', { value: 'linux' })
    file = path.join(dir, 'config.json')
    fs.writeFileSync(file, 'the longer old contents')
    fs.chmodSync(file, 0o660)
    inode = fs.statSync(file).ino
  })

  afterEach(() => {
    fs.chmodSync(dir, 0o755)
  })

  function expectWrittenInPlace() {
    expect(fs.readFileSync(file, 'utf8')).toBe('new')
    expect(fs.statSync(file).ino).toBe(inode)
    expect(fs.statSync(file).mode & 0o777).toBe(0o660)
    expect(fs.readdirSync(dir)).toEqual(['config.json'])
  }

  test.each([
    'EACCES',
    'EPERM',
    'EBUSY',
    'EROFS',
    'ENOSYS',
    'ENOTSUP',
    'EXDEV',
  ])('a rename refused with %s', async code => {
    failRenames(1, code)
    await writeFileAtomic(file, 'new')
    expectWrittenInPlace()
  })

  test('a folder that takes no new file', async () => {
    fs.chmodSync(dir, 0o555)
    await writeFileAtomic(file, 'new')
    expectWrittenInPlace()
  })

  test.each(['chown', 'chmod'] as const)(
    'an owner and mode %s cannot keep',
    async call => {
      if (call === 'chown') {
        // as if a colleague's: the copy is ours, the file is theirs
        const { stat } = fs.promises
        jest
          .spyOn(fs.promises, 'stat')
          .mockImplementation(async p =>
            Object.assign(await stat(p), p === file ? { uid: 12345 } : {}),
          )
      }
      jest
        .spyOn(fs.promises, call)
        .mockRejectedValue(Object.assign(new Error('EPERM'), { code: 'EPERM' }))
      await writeFileAtomic(file, 'new')
      expectWrittenInPlace()
    },
  )

  // a folder that takes no new file holds no copy, so it goes in the temp folder
  function openFailing(fails: (p: string) => boolean) {
    const { open } = fs.promises
    const opened: string[] = []
    jest.spyOn(fs.promises, 'open').mockImplementation(async (p, ...rest) => {
      opened.push(String(p))
      if (fails(String(p))) {
        throw Object.assign(new Error('ENOSPC: write'), { code: 'ENOSPC' })
      }
      return open(p, ...rest)
    })
    return opened
  }
  const inTempFolder = (p: string) => path.dirname(p) === os.tmpdir()

  test('a write in place names the copy it leaves where the folder takes none', async () => {
    fs.chmodSync(dir, 0o555)
    const opened = openFailing(p => p === file)

    const error: unknown = await writeFileAtomic(file, 'new').catch(
      (e: unknown) => e,
    )

    const copy = opened.find(inTempFolder)!
    expect(String(error)).toContain(copy)
    expect(fs.readFileSync(copy, 'utf8')).toBe('new')
    expect(fs.statSync(copy).mode & 0o777).toBe(0o600)
    fs.rmSync(copy)
  })

  test('the old file is left whole where no copy can be made', async () => {
    fs.chmodSync(dir, 0o555)
    openFailing(inTempFolder)
    const error: unknown = await writeFileAtomic(file, 'new').catch(
      (e: unknown) => e,
    )
    expect(String(error)).toContain(`${file} was left unchanged`)
    expect(String(error)).toContain('ENOSPC')
    expect(String(error)).toContain('TMPDIR')
    expect(fs.readFileSync(file, 'utf8')).toBe('the longer old contents')
  })

  // Desktop saves once a second, and says where the copy is the first time only
  test.each([
    ['the temp folder', 0o555],
    ['its own folder', 0o755],
  ])(
    'saves that go on failing leave one copy in %s, the latest, until one lands',
    async (_where, mode) => {
      let failing = true
      const { rename } = fs.promises
      jest.spyOn(fs.promises, 'rename').mockImplementation(async (from, to) => {
        if (failing && to === file) {
          throw Object.assign(new Error('EBUSY: rename'), { code: 'EBUSY' })
        }
        return rename(from, to)
      })
      fs.chmodSync(dir, mode)
      const opened = openFailing(p => failing && p === file)
      const messages: string[] = []
      for (const data of ['first', 'second', 'third']) {
        await writeFileAtomic(file, data).catch((e: unknown) => {
          messages.push(String(e))
        })
      }
      const copies = opened.filter(p => p !== file)
      const left = copies.filter(p => fs.existsSync(p))
      expect(left).toHaveLength(1)
      expect(path.dirname(left[0]!)).toBe(mode === 0o755 ? dir : os.tmpdir())
      expect(fs.readFileSync(left[0]!, 'utf8')).toBe('third')
      expect(messages.map(m => m.includes(left[0]!))).toEqual([
        true,
        true,
        true,
      ])

      failing = false
      await writeFileAtomic(file, 'new')
      expect(copies.filter(p => fs.existsSync(p))).toEqual([])
      expect(fs.readFileSync(file, 'utf8')).toBe('new')
    },
  )

  test('a write in place that fails names the copy it leaves', async () => {
    failRenames(1, 'EBUSY')
    const { open } = fs.promises
    jest.spyOn(fs.promises, 'open').mockImplementation(async (p, ...rest) => {
      if (p === file) {
        throw Object.assign(new Error('ENOSPC: write'), { code: 'ENOSPC' })
      }
      return open(p, ...rest)
    })

    const error: unknown = await writeFileAtomic(file, 'new').catch(
      (e: unknown) => e,
    )

    const copy = fs.readdirSync(dir).find(name => name.endsWith('.tmp'))!
    expect(String(error)).toContain('ENOSPC')
    expect(String(error)).toContain(path.join(dir, copy))
    expect(fs.readFileSync(path.join(dir, copy), 'utf8')).toBe('new')
  })
})

test('a new file its folder will not take fails, leaving no copy behind', async () => {
  fs.chmodSync(dir, 0o555)
  const open = jest.spyOn(fs.promises, 'open')
  await expect(writeFileAtomic(path.join(dir, 'a.json'), '{}')).rejects.toThrow(
    'EACCES',
  )
  fs.chmodSync(dir, 0o755)
  expect(open).toHaveBeenCalledTimes(1)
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

test('a link planted at a copy’s name is not written through', async () => {
  const file = path.join(dir, 'config.json')
  const victim = path.join(dir, 'victim')
  fs.writeFileSync(file, 'old')
  fs.writeFileSync(victim, 'untouched')
  const { open } = fs.promises
  jest.spyOn(fs.promises, 'open').mockImplementation(async (p, ...rest) => {
    fs.symlinkSync(victim, String(p))
    return open(p, ...rest)
  })
  await expect(writeFileAtomic(file, 'new')).rejects.toThrow('EEXIST')
  expect(fs.readFileSync(victim, 'utf8')).toBe('untouched')
  expect(fs.readFileSync(file, 'utf8')).toBe('old')
})
