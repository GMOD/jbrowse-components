/**
 * @jest-environment node
 */

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { gzipSync } from 'node:zlib'

import { runCommand } from '../testUtils.ts'

const bin = path.join(__dirname, '..', 'bin.ts')
const dataDir = path.join(__dirname, '..', '..', 'test', 'data')

function sortBed(args: string[], input?: string | Buffer) {
  const { status, stdout, stderr } = spawnSync(
    'node',
    [bin, 'sort-bed', ...args],
    { encoding: 'utf8', input },
  )
  return { status, stdout, stderr }
}

const bed = [
  '#track name=x',
  'chr2\t5\t9\ta',
  'chr1\t100\t200\tb',
  '',
  'chr1\t20\t30\tc',
  '# a comment in the data',
  'chr1\t9\t10\td',
  '',
].join('\n')

const sorted = [
  '#track name=x',
  '# a comment in the data',
  'chr1\t9\t10\td',
  'chr1\t20\t30\tc',
  'chr1\t100\t200\tb',
  'chr2\t5\t9\ta',
  '',
].join('\n')

describe('sort-bed', () => {
  test('hoists # lines, drops blank lines and sorts numerically by start, from stdin', () => {
    const { status, stdout, stderr } = sortBed([], bed)
    expect(stderr).toBe('')
    expect(status).toBe(0)
    expect(stdout).toBe(sorted)
  })

  test('gives a file the same output as the same data on stdin', () => {
    const file = path.join(dataDir, 'volvox.bed')
    const fromFile = sortBed([file])
    const fromStdin = sortBed([], fs.readFileSync(file, 'utf8'))
    expect(fromFile.status).toBe(0)
    expect(fromFile.stdout).toBe(fromStdin.stdout)
    expect(fromFile.stdout.length).toBeGreaterThan(0)
  })

  test('drops the track and browser lines tabix rejects', () => {
    const custom = `browser position chr1:1-100\ntrack name=x\ntrack\nbrowser\tx\n${bed}`
    expect(sortBed([], custom).stdout).toBe(sorted)
  })

  test('reads gzipped input as the text it holds', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jb-sort-bed-'))
    expect(sortBed([], gzipSync(bed)).stdout).toBe(sorted)
    const file = path.join(dir, 'in.bed')
    try {
      fs.writeFileSync(file, gzipSync(bed))
      expect(sortBed([file]).stdout).toBe(sorted)
      fs.writeFileSync(file, gzipSync(bed).subarray(0, 40))
      expect(sortBed([file]).status).toBe(1)
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  test('surfaces an error for a nonexistent input file instead of exiting 0', async () => {
    const { error } = await runCommand([
      'sort-bed',
      path.join(dataDir, 'definitely-missing.bed'),
    ])
    expect(error?.message).toMatch(/does not exist/)
  })

  test('keeps a header row with no # at the top, giving it one', () => {
    const { stdout } = sortBed(
      [],
      'track name=x\nchrom\tstart\tend\tname\nchr2\t5\t9\ta\nchr1\t1\t2\tb\n',
    )
    expect(stdout).toBe(
      '#chrom\tstart\tend\tname\nchr1\t1\t2\tb\nchr2\t5\t9\ta\n',
    )
  })

  test('takes no first data row for a header, whatever its contig is named', () => {
    const { stdout } = sortBed([], 'chrom\t5\t9\tstart\nchr\t1\t2\tb\n')
    expect(stdout).toBe('chr\t1\t2\tb\nchrom\t5\t9\tstart\n')
  })

  test('leaves a first row with a malformed coordinate in the data', () => {
    for (const bad of ['chr1\tNA\t200\tx', 'chr1\t1,000\t2,000\tx']) {
      expect(sortBed([], `${bad}\n`).stdout).toBe(`${bad}\n`)
    }
  })
})
