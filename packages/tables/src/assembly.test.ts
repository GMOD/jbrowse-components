import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { createTablesEngine } from './index.ts'
import { BAM, CRAM, GFF3 } from './volvox.fixture.ts'

import type { FeatureTablesArgs } from './index.ts'

const engine = createTablesEngine()

const volvox = (file: string) => ({
  uri: pathToFileURL(path.resolve('test_data/volvox', file)).href,
  locationType: 'UriLocation',
})
const dir = mkdtempSync(path.join(tmpdir(), 'tables-assembly-'))
const aliasFile = path.join(dir, 'volvox.chromAlias.txt')
writeFileSync(aliasFile, '# ucsc\tother\nctgA\tA\tcontigA\nctgB\tB\tcontigB\n')

/** The volvox assembly as a config's `assemblies` entry writes it. */
const assembly = {
  name: 'volvox',
  uri: volvox('volvox.fa').uri,
  refNameAliases: { uri: pathToFileURL(aliasFile).href },
}
const ALTNAME_BAM = {
  ...BAM,
  adapterConfig: {
    type: 'BamAdapter',
    bamLocation: volvox('volvox-sorted-altname.bam'),
    index: {
      location: volvox('volvox-sorted-altname.bam.bai'),
      indexType: 'BAI',
    },
  },
}

test('an assembly reads a file under its own name for a contig and its alias', async () => {
  const { sequenceAdapter: _, ...unnamed } = ALTNAME_BAM
  const lost = await engine.alignments(unnamed)
  expect(lost.reads.start).toHaveLength(0)
  expect(lost.missingContigs[0]).toMatch(/^ctgA is not a contig of this file/)

  const asked = await engine.alignments({ ...unnamed, assembly })
  const same = await engine.alignments(BAM)
  expect(asked.missingContigs[0]).toBe('')
  expect(asked.readAs).toEqual({
    refName: ['contigA'],
    originalRefName: ['ctgA'],
  })
  expect(asked.reads.start).toEqual(same.reads.start)
  expect(asked.mismatches.position).toEqual(same.mismatches.position)

  const byAlias = await engine.alignments({
    ...BAM,
    region: { ...BAM.region, refName: 'A' },
    assembly,
  })
  expect(byAlias.readAs.refName).toEqual(['ctgA'])
  expect(byAlias.reads.start).toEqual(same.reads.start)
})

test('a stack reads each file by its own name for the contig', async () => {
  const subadapters = ['ctgA', 'contigA', 'ctgA'].map((refName, i) => {
    const file = path.join(dir, `${i}.bedgraph`)
    writeFileSync(file, `${refName}\t0\t100\t${i + 1}\n`)
    return {
      type: 'BedGraphAdapter',
      source: `${i}`,
      bedGraphLocation: {
        uri: pathToFileURL(file).href,
        locationType: 'UriLocation',
      },
    }
  })
  const { bins } = await engine.wiggle({
    adapterConfig: { type: 'MultiWiggleAdapter', subadapters },
    region: { refName: 'ctgA', start: 0, end: 200 },
    bpPerPx: 1,
    assembly,
  })
  expect([...bins.score]).toEqual([1, 2, 3])
})

test('a host matches a contig name to the file’s through the assembly’s canonical names', async () => {
  const file = await engine.fileRegions({
    adapterConfig: ALTNAME_BAM.adapterConfig,
    assembly,
  })
  expect(file.refName).toEqual(['contigA'])
  expect(file.canonical).toEqual(['ctgA'])
  expect(
    (await engine.fileRegions({ adapterConfig: ALTNAME_BAM.adapterConfig }))
      .canonical,
  ).toEqual(['contigA'])
  expect(
    await engine.canonicalNames({
      assembly,
      refNames: ['A', 'contigA', 'CTGA', 'ctgB', 'chrNope'],
    }),
  ).toEqual({
    refName: ['A', 'contigA', 'CTGA', 'ctgB', 'chrNope'],
    canonical: ['ctgA', 'ctgA', 'ctgA', 'ctgB', 'chrNope'],
  })
})

test('canonicalNames takes one name as a scalar, never resolves a prototype member, and needs an assembly', async () => {
  expect(
    await engine.canonicalNames({ assembly, refNames: 'contigA' }),
  ).toEqual({ refName: ['contigA'], canonical: ['ctgA'] })
  const odd = ['constructor', 'toString', '__proto__', 'hasOwnProperty']
  expect(
    (await engine.canonicalNames({ assembly, refNames: odd })).canonical,
  ).toEqual(odd)
  await expect(engine.canonicalNames({ refNames: ['ctgA'] })).rejects.toThrow(
    /through an assembly/,
  )
})

test('a CRAM spelling its contig another way decodes against the assembly’s sequence', async () => {
  const { sequenceAdapter: _, ...cram } = CRAM
  const t = await engine.alignments({
    ...cram,
    adapterConfig: {
      type: 'CramAdapter',
      cramLocation: volvox('volvox-sorted-altname.cram'),
      craiLocation: volvox('volvox-sorted-altname.cram.crai'),
    },
    assembly,
  })
  expect(t.readAs.originalRefName).toEqual(['ctgA'])
  expect(t.reads.start).toEqual((await engine.alignments(CRAM)).reads.start)
})

test('a CRAM read first under an assembly without its alias decodes against the reference once the alias is given', async () => {
  const { sequenceAdapter: _, ...cram } = CRAM
  const altname = {
    ...cram,
    adapterConfig: {
      type: 'CramAdapter',
      cramLocation: volvox('volvox-sorted-altname.cram'),
      craiLocation: volvox('volvox-sorted-altname.cram.crai'),
    },
    region: { ...cram.region, refName: 'contigA' },
  }
  const { refNameAliases: __, ...unaliased } = assembly
  const lost = await engine.alignments({ ...altname, assembly: unaliased })
  const found = await engine.alignments({ ...altname, assembly })
  const plain = await engine.alignments(CRAM)
  expect(lost.reads.start).toEqual(plain.reads.start)
  expect(lost.mismatches.base).not.toEqual(plain.mismatches.base)
  expect(lost.warnings).toEqual([
    "contigA is not a contig of the assembly's sequence, whose contigs are ctgA, ctgB, so the CRAM's bases on contigA decode as N: an alias table on the assembly can name it as the sequence does",
  ])
  expect(found.mismatches).toEqual(plain.mismatches)
  expect(found.warnings).toEqual([])
})

test('features and the sequence read under an alias, and the regions list the sequence’s contigs', async () => {
  const genes = await engine.features({
    ...GFF3,
    region: { ...GFF3.region, refName: 'contigA' },
    assembly,
  })
  expect(genes.readAs.refName).toEqual(['ctgA'])
  expect(genes.features.name).toEqual(
    (await engine.features(GFF3)).features.name,
  )
  expect(genes.features.name.length).toBeGreaterThan(0)

  const region = { refName: 'contigB', start: 10, end: 30 }
  expect(await engine.sequence({ region, assembly })).toBe(
    await engine.sequence({
      region: { ...region, refName: 'ctgB' },
      sequenceAdapter: BAM.sequenceAdapter,
    }),
  )
  expect(await engine.regions({ assembly })).toEqual({
    refName: ['ctgA', 'ctgB'],
    canonical: ['ctgA', 'ctgB'],
    start: [0, 0],
    end: [50001, 6079],
  })
})

test('a CDS naming no transl_table translates by its contig’s genetic code in the assembly, unless the call names one', async () => {
  const zoomed = {
    ...GFF3,
    region: { refName: 'ctgA', start: 1150, end: 1350 },
    bpPerPx: 0.1,
    display: { heightMode: 'grow' },
  }
  const residues = async (args: Partial<FeatureTablesArgs>) =>
    (await engine.features({ ...zoomed, ...args })).aminoAcids.aminoAcid
  const standard = await residues({})
  const mito = await residues({ geneticCodeId: 2 })
  expect(mito).not.toEqual(standard)
  const codesFile = path.join(dir, 'volvox.genetic_codes.tsv')
  writeFileSync(codesFile, '# refName\tcode\nA\t2\n')
  for (const codes of [
    { geneticCodes: { ctgA: 2 } },
    { geneticCodes: { contigA: 2 } },
    { geneticCodesLocation: { uri: pathToFileURL(codesFile).href } },
  ]) {
    expect(await residues({ assembly: { ...assembly, ...codes } })).toEqual(
      mito,
    )
  }
  expect(
    await residues({
      assembly: { ...assembly, geneticCodes: { ctgA: 2 } },
      geneticCodeId: 1,
    }),
  ).toEqual(standard)
})

test('an assembly whose sequence is a chrom.sizes or a plain FASTA lists its contigs', async () => {
  const sequenceOf = (adapter: Record<string, unknown>) => ({
    name: 'volvox',
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: 'volvox-refseq',
      adapter,
    },
  })
  const expected = {
    refName: ['ctgA', 'ctgB'],
    canonical: ['ctgA', 'ctgB'],
    start: [0, 0],
    end: [50001, 6079],
  }
  expect(
    await engine.regions({
      assembly: sequenceOf({
        type: 'ChromSizesAdapter',
        chromSizesLocation: volvox('volvox.chrom.sizes'),
      }),
    }),
  ).toEqual(expected)
  expect(
    await engine.regions({
      assembly: sequenceOf({
        type: 'UnindexedFastaAdapter',
        fastaLocation: volvox('volvox.fa'),
      }),
    }),
  ).toEqual(expected)
})

const CALLS_VCF = `##fileformat=VCFv4.3
##FILTER=<ID=PASS,Description="All filters passed">
##FILTER=<ID=Too_low_VAF,Description="Low VAF">
##INFO=<ID=SVTYPE,Number=1,Type=String,Description="Type of structural variant">
##INFO=<ID=MATEID,Number=1,Type=String,Description="ID of mate breakend">
##FORMAT=<ID=DP,Number=1,Type=Float,Description="Tumor depth">
##FORMAT=<ID=AD,Number=1,Type=Float,Description="Tumor alt depth">
##FORMAT=<ID=NAD,Number=1,Type=Float,Description="Normal alt depth">
#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tTUMOR
ctgA\t1100\tr_0_0\tA\tA[ctgB:200[\t.\tPASS\tSVTYPE=BND;MATEID=r_0_1\tDP:AD:NAD\t40:12:0
ctgA\t3000\td_1\tC\t<DEL>\t.\tToo_low_VAF\tSVTYPE=DEL;END=3400\tDP:AD:NAD\t35:2:0
`

test('a one-sample calls VCF with no GT lists the records the display draws, with their FILTER, INFO and FORMAT, and no genotype row', async () => {
  const callsFile = path.join(dir, 'calls.vcf')
  writeFileSync(callsFile, CALLS_VCF)
  const adapterConfig = {
    type: 'VcfAdapter',
    vcfLocation: {
      uri: pathToFileURL(callsFile).href,
      locationType: 'UriLocation',
    },
  }
  const region = { refName: 'ctgA', start: 0, end: 50000 }
  const matrix = await engine.variants({ adapterConfig, region })
  expect(matrix.variants.start).toEqual([1099, 2999])
  expect(matrix.rows.name).toHaveLength(0)

  const { features, vcf } = await engine.features({
    adapterConfig,
    region,
    bpPerPx: 50,
  })
  const byStart = features.start
    .map((_, i) => i)
    .sort((a, b) => features.start[a]! - features.start[b]!)
  function inStartOrder<T>(column: readonly T[] | undefined) {
    return byStart.map(i => column?.[i])
  }
  expect(inStartOrder(features.name)).toEqual(['r_0_0', 'd_1'])
  expect(inStartOrder(vcf?.records.ref)).toEqual(['A', 'C'])
  expect(inStartOrder(vcf?.records.alt)).toEqual(['A[ctgB:200[', '<DEL>'])
  expect(inStartOrder(vcf?.records.filter)).toEqual(['PASS', 'Too_low_VAF'])
  expect(inStartOrder(vcf?.info.SVTYPE)).toEqual(['BND', 'DEL'])
  expect(inStartOrder(vcf?.info.MATEID)).toEqual(['r_0_1', null])
  expect(vcf?.samples.sample).toEqual(['TUMOR', 'TUMOR'])
  expect(inStartOrder(vcf?.samples.feature)).toEqual(byStart)
  expect(inStartOrder(vcf?.format.DP)).toEqual([40, 35])
  expect(inStartOrder(vcf?.format.AD)).toEqual([12, 2])
  expect(vcf?.format.NAD).toEqual([0, 0])
  expect(vcf?.formatFields.type).toEqual(['Float', 'Float', 'Float'])
})

test('an assembly that fails to resolve is read again on the next call', async () => {
  await engine.clearCache()
  const missing = { name: 'nowhere', uri: volvox('nowhere.fa').uri }
  await expect(engine.regions({ assembly: missing })).rejects.toThrow()
  expect((await engine.cache()).assemblies).toBe(0)
  await engine.regions({ assembly })
  expect((await engine.cache()).assemblies).toBe(1)
})

test("a facet, color or filter by a mate's reference goes by the assembly's names over a file spelling them another way", async () => {
  const chrAliases = path.join(dir, 'chr.chromAlias.txt')
  writeFileSync(chrAliases, '# ucsc\tother\nchrA\tctgA\nchrB\tctgB\n')
  const read = async (display: Record<string, unknown>) =>
    engine.alignments({
      adapterConfig: {
        type: 'BamAdapter',
        bamLocation: volvox('volvox-translocation.bam'),
        index: {
          location: volvox('volvox-translocation.bam.bai'),
          indexType: 'BAI',
        },
      },
      region: { refName: 'chrA', start: 19700, end: 20200 },
      assembly: {
        ...assembly,
        refNameAliases: { uri: pathToFileURL(chrAliases).href },
      },
      display,
    })
  const facet = { field: 'mateRefName' }
  const all = await read({ facet })
  expect(all.sections.key).toEqual(['chrA', 'chrB', ''])

  const hidden = await read({ facet: { ...facet, hidden: ['chrB'] } })
  expect(hidden.sections.key).toEqual(['chrA', ''])

  const filtered = await read({
    filter: [{ field: 'mateRefName', equal: 'chrB' }],
  })
  expect(filtered.reads.start.length).toBe(
    all.reads.start.length - hidden.reads.start.length,
  )
})
