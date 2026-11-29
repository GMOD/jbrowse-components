import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { createTestSession } from '../rootModel/test_util.ts'

jest.mock('../makeWorkerInstance', () => () => {})

test('a loaded assembly holds its cytobands under canonical refNames', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cytobands-'))
  const file = path.join(dir, 'cytoBand.txt')
  fs.writeFileSync(
    file,
    ['1\t0\t100\tp11\tgneg', 'CHR2\t0\t50\tq11\tgpos50', ''].join('\n'),
  )
  const session = createTestSession({
    jbrowseConfig: {
      assemblies: [
        {
          name: 'test',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'test_refseq',
            adapter: {
              type: 'FromConfigSequenceAdapter',
              features: [
                { refName: 'chr1', uniqueId: 'chr1', start: 0, end: 1000 },
                { refName: 'chr2', uniqueId: 'chr2', start: 0, end: 1000 },
              ],
            },
          },
          refNameAliases: {
            adapter: {
              type: 'FromConfigAdapter',
              features: [{ refName: 'chr1', uniqueId: 'a1', aliases: ['1'] }],
            },
          },
          cytobands: {
            adapter: {
              type: 'CytobandAdapter',
              cytobandLocation: {
                localPath: file,
                locationType: 'LocalPathLocation',
              },
            },
          },
        },
      ],
    },
  })
  const assembly = await session.assemblyManager.waitForAssembly('test')
  expect(
    assembly?.cytobands?.map(f => [f.get('refName'), f.get('name')]),
  ).toEqual([
    ['chr1', 'p11'],
    ['chr2', 'q11'],
  ])
  fs.rmSync(dir, { recursive: true })
})
