import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { firstValueFrom } from 'rxjs'
import { toArray } from 'rxjs/operators'

import BgzipMafAdapter from '../BgzipMafAdapter/BgzipMafAdapter.ts'
import bgzipMafConfigSchema from '../BgzipMafAdapter/configSchema.ts'
import BgzipTaffyAdapter from '../BgzipTaffyAdapter/BgzipTaffyAdapter.ts'
import bgzipTaffyConfigSchema from '../BgzipTaffyAdapter/configSchema.ts'
import { BGZF_EOF, bgzfBlock } from './bgzf.fixture.ts'

const REF = 'Wm82.a4.v1.Gm01'

describe('a reference assembly name holding dots', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'maf-dotted-'))

  function write(name: string, header: string, body: string) {
    const data = path.join(dir, name)
    fs.writeFileSync(
      data,
      Buffer.concat([bgzfBlock(Buffer.from(header + body)), BGZF_EOF]),
    )
    fs.writeFileSync(`${data}.tai`, `${REF}\t100\t${header.length}\n`)
    return {
      data: { localPath: data, locationType: 'LocalPathLocation' },
      tai: { localPath: `${data}.tai`, locationType: 'LocalPathLocation' },
    }
  }

  const maf = write(
    'dotted.maf.gz',
    '##maf version=1\n',
    `a\ns ${REF} 100 4 + 5000 ACGT\ns Lj.1.chr2 7 4 + 900 ACGA\n\n`,
  )
  const taf = write(
    'dotted.taf.gz',
    '#taf version:1\n',
    `AA ; i 0 ${REF} 100 + 5000 i 1 Lj.1.chr2 7 + 900\nCC\nGG\nTA\n`,
  )

  const adapters = {
    BgzipMafAdapter: (samples: string[]) =>
      new BgzipMafAdapter(
        bgzipMafConfigSchema.create({
          mafGzLocation: maf.data,
          taiLocation: maf.tai,
          samples,
        }),
      ),
    BgzipTaffyAdapter: (samples: string[]) =>
      new BgzipTaffyAdapter(
        bgzipTaffyConfigSchema.create({
          tafGzLocation: taf.data,
          taiLocation: taf.tai,
          samples,
        }),
      ),
  }

  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  describe.each(['BgzipMafAdapter', 'BgzipTaffyAdapter'] as const)(
    '%s',
    type => {
      test.each([
        ['listed, answers its contig', ['Wm82.a4.v1', 'Lj.1'], 'Gm01'],
        ['not listed, is cut at its first dot', ['Lj.1'], 'a4.v1.Gm01'],
      ])('%s', async (_, samples, refName) => {
        const adapter = adapters[type](samples)
        expect(await adapter.getRefNames()).toEqual([refName])
        const features = await firstValueFrom(
          adapter
            .getFeatures({
              assemblyName: 'Wm82',
              refName,
              start: 0,
              end: 1000,
            })
            .pipe(toArray()),
        )
        expect(features.map(f => [f.get('start'), f.get('seq')])).toEqual([
          [100, 'ACGT'],
        ])
        expect(Object.keys(features[0]!.get('alignments') as object)).toEqual(
          samples,
        )
      })
    },
  )
})
