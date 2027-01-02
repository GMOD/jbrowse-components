/**
 * @jest-environment node
 */

import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { indexFiles, indexingSource } from './indexFiles.ts'
import { defaultIndexingPolicy } from './util.ts'

const track = (gffLocation: Record<string, string>) => ({
  trackId: 't',
  adapter: { type: 'Gff3Adapter', gffLocation },
})

function index(gffLocation: Record<string, string>) {
  return Array.fromAsync(
    indexFiles({
      tracks: [track(gffLocation)],
      policy: defaultIndexingPolicy,
      outDir: '.',
    }),
  )
}

function tmpFile(contents: string) {
  const file = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'index-')),
    'a.gff3',
  )
  fs.writeFileSync(file, contents)
  return file
}

test('reads a localPath that has no locationType', async () => {
  const localPath = tmpFile('chr1\t.\tgene\t1\t10\t.\t+\t.\tName=abc\n')
  expect(await index({ localPath })).toHaveLength(1)
})

test('a location without a locationType is read by its uri, as in the app', () => {
  expect(
    indexingSource(track({ uri: 'a.gff3', baseUri: 'http://x.org/d/' })),
  ).toBe('http://x.org/d/a.gff3')
})

test('refuses a track with no file to read', async () => {
  await expect(index({})).rejects.toThrow(
    'Track t has no file that can be indexed',
  )
})

test('an empty file indexes to nothing', async () => {
  expect(await index({ localPath: tmpFile('') })).toEqual([])
})
