import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import PluginManager from '@jbrowse/core/PluginManager'

import VariantsPlugin from '../index.ts'
import { executeVariantCellData } from './executeVariantCellData.ts'

const pluginManager = new PluginManager([new VariantsPlugin()])
pluginManager.createPluggableElements()
pluginManager.configure()

const VCF = [
  '##fileformat=VCFv4.3',
  '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO',
  'ctgA\t100\tbnd\tA\tA[ctgB:5000[\t.\tPASS\tSVTYPE=BND',
  'ctgA\t200\ttra\tA\t<TRA>\t.\tPASS\tSVTYPE=TRA;CHR2=ctgB;END=700',
  'ctgA\t300\tdel\tA\t<DEL>\t.\tPASS\tSVTYPE=DEL;END=900',
  'ctgA\t400\tsnv\tA\tG\t.\tPASS\t.',
  'ctgA\t500\tins\tA\t<INS>\t.\tPASS\tSVTYPE=INS;SVLEN=300',
  '',
].join('\n')

// The breakpoint overlay draws from these, so each must carry the ends its
// record's own junctionEnds reads, and a record with one end must not appear.
test('the payload carries each junction-bearing record with its ends', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'variantJunctions-'))
  const vcfPath = path.join(dir, 'sv.vcf')
  fs.writeFileSync(vcfPath, VCF)
  const result = await executeVariantCellData({
    pluginManager,
    args: {
      sessionId: 'variantJunctions',
      adapterConfig: {
        type: 'VcfAdapter',
        vcfLocation: { localPath: vcfPath, locationType: 'LocalPathLocation' },
      },
      regions: [
        { assemblyName: 'volvox', refName: 'ctgA', start: 0, end: 1000 },
      ],
      displayedRegionIndices: [0],
      sampleFilter: [],
      siteFilter: [],
      rowsField: 'sample',
      layout: 'genomic',
    },
  })
  fs.rmSync(dir, { recursive: true })
  if (!('transferables' in result)) {
    throw new Error('refused')
  }
  const { junctions } = result.value
  expect(junctions.map(j => j.name)).toEqual(['bnd', 'tra', 'del'])
  const { simplifiedFeatures } = result.value
  for (const junction of junctions) {
    const record = simplifiedFeatures.find(f => f.id === junction.id)!
    expect(junction).toMatchObject({
      refName: record.data.refName,
      start: record.data.start,
      end: record.data.end,
    })
  }
  expect(junctions[0]).toMatchObject({
    own: { refName: 'ctgA', pos: 99, keeps: -1 },
    mate: { refName: 'ctgB', pos: 4999 },
  })
  expect(junctions[2]).toMatchObject({
    own: { refName: 'ctgA', pos: 299 },
    mate: { refName: 'ctgA', pos: 900 },
  })
})
