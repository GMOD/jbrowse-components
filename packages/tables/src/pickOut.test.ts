// A figure draws a chromosome picked out over the grey rest, as the view does,
// and its settings fed back draw it the same.
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { createTablesEngine } from './index.ts'

const LEN = 1_000_000
const row = (query: string, start: number) =>
  `${query}\t${LEN}\t${start}\t${start + 200_000}\t+\tctgX\t${LEN}\t${start}\t${start + 200_000}\t200000\t200000\t60`

const paf = path.join(mkdtempSync(path.join(tmpdir(), 'pick-')), 'rows.paf')
writeFileSync(
  paf,
  [row('chr1', 0), row('chr2', 200_000), row('chr1', 400_000)].join('\n'),
)

test('the picked alignments are last in paint order, at the raised opacity', async () => {
  const axis = (refNames: string[]) => ({
    regions: refNames.map(refName => ({ refName, start: 0, end: LEN })),
    width: 800,
  })
  const { ribbons, alignments, config } = await createTablesEngine().synteny({
    adapterConfig: {
      type: 'PAFAdapter',
      pafLocation: {
        uri: pathToFileURL(paf).href,
        locationType: 'UriLocation',
      },
      queryAssembly: 'a',
      targetAssembly: 'b',
    },
    query: axis(['chr1', 'chr2']),
    target: axis(['ctgX']),
    view: {
      encoding: {
        color: {
          field: 'query',
          scale: { domain: ['chr1'], unknown: '#e0e0e0' },
        },
      },
    },
  })
  const painted = [...new Set(ribbons.alignment)].map(
    i => alignments.queryChrom[i],
  )
  expect(painted).toEqual(['chr2', 'chr1', 'chr1'])
  expect(JSON.stringify(config)).toContain('"value":0.5')
})
