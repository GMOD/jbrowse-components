import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import PluginManager from '@jbrowse/core/PluginManager'
import { getFeatureAdapterOrThrow } from '@jbrowse/core/data_adapters/getFeatureAdapter'
import { revcom } from '@jbrowse/core/util'

import ConfigPlugin from '../../../../config/src/index.ts'
import Gff3Plugin from '../../../../gff3/src/index.ts'
import { aminoAcidsByFeature } from '../collect/peptideMapping.ts'
import { mockDisplayConfig } from '../testUtils.ts'
import { createPeptideCache } from './peptideCache.ts'
import { fetchPeptideData } from './peptideUtils.ts'

import type { RenderContext } from '../collect/renderContext.ts'
import type { AggregatedAminoAcid } from './aggregateAminoAcids.ts'
import type { Feature } from '@jbrowse/core/util'

const refName = 'NC_003977.2'
const length = 3182
const hbv = require.resolve('../../../../gff3/src/test_data/hbv_NC_003977.2.gb')
const text = fs.readFileSync(hbv, 'utf8')
const bases = text
  .split('ORIGIN')[1]!
  .replaceAll(/[^acgt]/g, '')
  .toUpperCase()

function translationOf(product: string) {
  const entry = text.slice(text.indexOf(`/product="${product}"`))
  return /\/translation="([^"]*)"/.exec(entry)![1]!.replaceAll(/\s/g, '')
}
const polymerase = translationOf('polymerase')

function oneCdsRecord(location: string, sequence: string, qualifier = '') {
  const file = path.join(
    fs.mkdtempSync(path.join(os.tmpdir(), 'peptide-origin-')),
    'record.gb',
  )
  fs.writeFileSync(
    file,
    `LOCUS       NC_003977               ${length} bp    DNA     circular VRL 25-MAR-2021
ACCESSION   NC_003977
VERSION     NC_003977.2
FEATURES             Location/Qualifiers
     CDS             ${location}
                     /gene="P"
                     /product="polymerase"
${qualifier}ORIGIN
        1 ${sequence.toLowerCase()}
//
`,
  )
  return file
}

function leaves(feature: Feature): Feature[] {
  return [feature, ...(feature.get('subfeatures') ?? []).flatMap(leaves)]
}

// The amino acids drawn in one displayed region, by product, as the view asks
// for them: a region at a time, each its own RPC call.
async function drawn(file: string, start: number, end: number) {
  const pluginManager = new PluginManager([
    new ConfigPlugin(),
    new Gff3Plugin(),
  ])
  pluginManager.createPluggableElements()
  pluginManager.configure()
  const genbankLocation = { localPath: file, locationType: 'LocalPathLocation' }
  const region = { assemblyName: 'hbv', refName, start, end }
  const adapter = await getFeatureAdapterOrThrow({
    pluginManager,
    sessionId: 'test',
    adapterConfig: { type: 'GenbankAdapter', genbankLocation },
  })
  const features = await adapter.getFeaturesArray(region)
  const peptideDataMap = await fetchPeptideData(
    pluginManager,
    {
      sessionId: 'test',
      sequenceAdapter: { type: 'GenbankSequenceAdapter', genbankLocation },
      regions: [region],
    },
    new Map(features.map(f => [f.id(), f])),
    mockDisplayConfig(),
    createPeptideCache(),
  )
  const ctx = { peptideDataMap } as unknown as RenderContext
  const byProduct = new Map<string, AggregatedAminoAcid[]>()
  for (const f of features.flatMap(leaves)) {
    const aminoAcids = aminoAcidsByFeature(f, ctx)
    if (aminoAcids) {
      const product =
        f.get('product') ?? f.get('subfeatures')?.[0]?.get('product')
      byProduct.set(String(product), [...aminoAcids.values()].flat())
    }
  }
  return byProduct
}

function protein(pieces: AggregatedAminoAcid[]) {
  const residues: (string | undefined)[] = []
  for (const { proteinIndex, aminoAcid } of pieces) {
    residues[proteinIndex] = aminoAcid
  }
  return Array.from(residues, r => r ?? '-').join('')
}

function at(pieces: AggregatedAminoAcid[] | undefined, startBp: number) {
  const aa = pieces?.find(p => p.startBp === startBp)
  return aa && `${aa.aminoAcid}${aa.proteinIndex + 1} ${aa.startBp}-${aa.endBp}`
}

test.each(['polymerase', 'large envelope protein', 'middle envelope protein'])(
  'the two sides of the origin draw the one protein: %s',
  async product => {
    const before = (await drawn(hbv, 3100, length)).get(product)!
    const after = (await drawn(hbv, 0, 100)).get(product)!
    expect(protein([...before, ...after])).toBe(`${translationOf(product)}*`)
    expect(before.every(aa => aa.endBp <= length)).toBe(true)
    expect(after.every(aa => aa.startBp >= 0 && aa.endBp <= length)).toBe(true)
  },
)

test('a codon the origin splits is one residue, a part on each side', async () => {
  expect(polymerase[291]).toBe('E')
  const before = await drawn(hbv, 3100, length)
  const after = await drawn(hbv, 0, 100)
  expect(at(before.get('polymerase'), 3181)).toBe('E292 3181-3182')
  expect(at(after.get('polymerase'), 0)).toBe('E292 0-2')
  expect(at(after.get('polymerase'), 2)).toBe('F293 2-5')
  expect(at(after.get('large envelope protein'), 0)).toBe('N112 0-3')
  expect(at(after.get('middle envelope protein'), 0)).toBe('N4 0-3')
})

test('one region holding both sides numbers each', async () => {
  const pieces = await drawn(hbv, 0, length)
  expect(at(pieces.get('small envelope protein'), 156)).toBe('M1 156-159')
  expect(at(pieces.get('capsid protein'), 1902)).toBe('M1 1902-1905')
})

test('a minus-strand protein counts back across the origin', async () => {
  const file = oneCdsRecord(
    'complement(join(1558..3182,1..874))',
    revcom(bases),
  )
  const high = (await drawn(file, 3100, length)).get('polymerase')!
  const low = (await drawn(file, 0, 100)).get('polymerase')!
  expect(protein([...high, ...low])).toBe(`${polymerase}*`)
  expect(at(low, 871)).toBe('M1 871-874')
  expect(at(low, 0)).toBe('E292 0-1')
  expect(at(high, 3180)).toBe('E292 3180-3182')
})

// residue 300 of the polymerase, 21 to 24 bases past the origin
test.each([
  ['plus', 'join(2309..3182,1..1625)', bases, 'pos:24..26', 23],
  [
    'minus',
    'complement(join(1558..3182,1..874))',
    revcom(bases),
    'pos:complement(3157..3159)',
    3156,
  ],
] as const)(
  'a transl_except past the origin lands on its codon, %s strand',
  async (_, location, sequence, pos, startBp) => {
    const file = oneCdsRecord(
      location,
      sequence,
      `                     /transl_except=(${pos},aa:Sec)\n`,
    )
    const pieces = [
      ...(await drawn(file, 3100, length)).get('polymerase')!,
      ...(await drawn(file, 0, 100)).get('polymerase')!,
    ]
    expect(pieces.filter(aa => aa.isTranslExcept)).toMatchObject([
      { aminoAcid: 'U', proteinIndex: 299, startBp },
    ])
  },
)
