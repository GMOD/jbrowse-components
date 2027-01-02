/**
 * @jest-environment node
 */

import fs from 'node:fs'
import path from 'node:path'

import {
  ctxDir,
  dataDir,
  mockFetch,
  mockGlobalFetch,
  readConf,
  readConfAlt,
  runCommand,
  runInTmpDir,
} from '../../testUtils.ts'

jest.mock('../../cliFetch')

const { copyFile, writeFile, mkdir } = fs.promises

test('add-assembly no load flag', async () => {
  const { error } = await runCommand(['add-assembly', dataDir('simple.2bit')])
  expect(error?.message).toMatchSnapshot()
})

test('fails on invalid --load value', async () => {
  const { error } = await runCommand([
    'add-assembly',
    dataDir('simple.fasta'),
    '--load',
    'coyp',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('fails if using inline JSON sequence custom with no --name', async () => {
  const { error } = await runCommand(['add-assembly', '{}', '--load', 'copy'])
  expect(error?.message).toMatchSnapshot()
})
test('fails if custom sequence adapter has no type', async () => {
  const { error } = await runCommand([
    'add-assembly',
    '{}',
    '--name',
    'simple',
    '--load',
    'copy',
  ])
  expect(error?.message).toMatchSnapshot()
})
test('fails if custom refNameAliases adapter has no type', async () => {
  const { error } = await runCommand([
    'add-assembly',
    '{"type":"fromConfigSequenceAdapter"}',
    '--name',
    'simple',
    '--refNameAliases',
    '{}',
    '--refNameAliasesType',
    'custom',
    '--load',
    'copy',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('fails if trying to add an assembly with a name that already exists', async () => {
  await runInTmpDir(async () => {
    await runCommand(['add-assembly', dataDir('simple.2bit'), '--load', 'copy'])
    const { error } = await runCommand([
      'add-assembly',
      dataDir('simple.2bit'),
      '--load',
      'copy',
    ])
    expect(error?.message).toMatchSnapshot()
  })
})
test('fails on an unrecognized --type value', async () => {
  const { error } = await runCommand([
    'add-assembly',
    dataDir('simple.fasta'),
    '--type',
    'indexedfasta',
    '--load',
    'copy',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('fails if it cannot guess the sequence type', async () => {
  const { error } = await runCommand([
    'add-assembly',
    'simple.unusual.extension.xyz',
    '--load',
    'copy',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('fails if it cannot find a file', async () => {
  const { error } = await runCommand([
    'add-assembly',
    'simple.doesNotExist.fasta',
    '--load',
    'copy',
  ])
  expect(error?.message).toBe('Error: Missing simple.doesNotExist.fasta')
})

test('fails if using invalid inline JSON', async () => {
  const { error } = await runCommand([
    'add-assembly',
    '{"type":"fromConfigSequenceAdapter"}',
    '--name',
    'simple',
    '--refNameAliases',
    'notValidJSON',
    '--refNameAliasesType',
    'custom',
    '--load',
    'copy',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('fails if load flag is passed with a URL', async () => {
  const { error } = await runCommand([
    'add-assembly',
    'https://mysite.com/data/simple.2bit',
    '--load',
    'copy',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('adds an assembly from a FASTA', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      dataDir('simple.fasta'),
      '--load',
      'copy',
    ])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('adds an assembly from a FASTA (.fa extension)', async () => {
  await runInTmpDir(async ctx => {
    await mkdir(ctxDir(ctx, 'files'))
    fs.copyFileSync(dataDir('simple.fasta'), ctxDir(ctx, 'files/simple.fa'))
    fs.copyFileSync(
      dataDir('simple.fasta.fai'),
      ctxDir(ctx, 'files/simple.fa.fai'),
    )
    await runCommand([
      'add-assembly',
      path.join('files', 'simple.fa'),
      '--load',
      'copy',
    ])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('adds an assembly from a FASTA (bgzip)', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      dataDir('simple.fasta.gz'),
      '--load',
      'copy',
    ])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('generates a missing .fai into the install dir when copying', async () => {
  await runInTmpDir(async ctx => {
    await mkdir(ctxDir(ctx, 'src'))
    await mkdir(ctxDir(ctx, 'jb2'))
    await copyFile(dataDir('simple.fasta'), ctxDir(ctx, 'src/simple.fa'))
    const { error } = await runCommand([
      'add-assembly',
      path.join('src', 'simple.fa'),
      '--load',
      'copy',
      '--out',
      'jb2',
    ])
    expect(error).toBe(undefined)
    expect(fs.readFileSync(ctxDir(ctx, 'jb2/simple.fa.fai'), 'utf8')).toBe(
      fs.readFileSync(dataDir('simple.fasta.fai'), 'utf8'),
    )
    expect(fs.existsSync(ctxDir(ctx, 'src/simple.fa.fai'))).toBe(false)
    expect(
      readConf(ctx, 'jb2').assemblies[0].sequence.adapter.faiLocation.uri,
    ).toBe('simple.fa.fai')
  })
})

test('--force replaces a linked .fai rather than writing into the file it points at', async () => {
  await runInTmpDir(async ctx => {
    for (const dir of ['old', 'new', 'jb2']) {
      await mkdir(ctxDir(ctx, dir))
    }
    fs.writeFileSync(ctxDir(ctx, 'old/g.fa'), '>chrOLD\nACGTACGT\n')
    fs.writeFileSync(ctxDir(ctx, 'old/g.fa.fai'), 'chrOLD\t8\t8\t8\t9\n')
    fs.writeFileSync(ctxDir(ctx, 'new/g.fa'), '>chrNEW\nAC\n')
    await runCommand(
      'add-assembly old/g.fa --load symlink --out jb2'.split(' '),
    )
    const { error } = await runCommand(
      'add-assembly new/g.fa --load copy --out jb2 --force'.split(' '),
    )
    expect(error).toBe(undefined)
    expect(fs.readFileSync(ctxDir(ctx, 'old/g.fa.fai'), 'utf8')).toBe(
      'chrOLD\t8\t8\t8\t9\n',
    )
    expect(fs.readFileSync(ctxDir(ctx, 'jb2/g.fa.fai'), 'utf8')).toBe(
      'chrNEW\t2\t8\t2\t3\n',
    )
  })
})

test('a FASTA that cannot be indexed leaves the .fai already there', async () => {
  await runInTmpDir(async ctx => {
    for (const dir of ['old', 'bad', 'jb2']) {
      await mkdir(ctxDir(ctx, dir))
    }
    fs.writeFileSync(ctxDir(ctx, 'old/g.fa'), '>chrOLD\nACGTACGT\n')
    await runCommand('add-assembly old/g.fa --load copy --out jb2'.split(' '))
    const fai = fs.readFileSync(ctxDir(ctx, 'jb2/g.fa.fai'), 'utf8')

    fs.writeFileSync(ctxDir(ctx, 'bad/g.fa'), '>a\nACGT\nAC\nACGT\n')
    const bad = await runCommand(
      'add-assembly bad/g.fa --load copy --out jb2 --force'.split(' '),
    )
    expect(bad.error?.message).toMatch(/same width/)
    expect(fs.readFileSync(ctxDir(ctx, 'jb2/g.fa.fai'), 'utf8')).toBe(fai)
    expect(fs.readdirSync(ctxDir(ctx, 'jb2')).sort()).toEqual([
      'config.json',
      'g.fa',
      'g.fa.fai',
    ])
  })
})

test('a run that fails partway leaves no file behind, so the corrected one works', async () => {
  await runInTmpDir(async ctx => {
    await mkdir(ctxDir(ctx, 'aliases'))
    await mkdir(ctxDir(ctx, 'src'))
    fs.writeFileSync(ctxDir(ctx, 'src/g.fa'), '>a\nAC\n')
    const args = 'add-assembly src/g.fa --load copy --out jb2'.split(' ')
    // a directory copies as no file does
    const failed = await runCommand([...args, '--refNameAliases', 'aliases'])
    expect(failed.error).toBeTruthy()
    expect(fs.readdirSync(ctxDir(ctx, 'jb2'))).toEqual([])
    expect(fs.readdirSync(ctxDir(ctx, 'src'))).toEqual(['g.fa'])
    const { error } = await runCommand(args)
    expect(error).toBe(undefined)
  })
})

test('--load inPlace leaves a missing .fai alone', async () => {
  await runInTmpDir(async ctx => {
    await copyFile(dataDir('simple.fasta'), ctxDir(ctx, 'simple.fa'))
    const { error } = await runCommand([
      'add-assembly',
      'simple.fa',
      '--load',
      'inPlace',
    ])
    expect(error).toBe(undefined)
    expect(fs.existsSync(ctxDir(ctx, 'simple.fa.fai'))).toBe(false)
    expect(readConf(ctx).assemblies[0].sequence.adapter.faiLocation.uri).toBe(
      'simple.fa.fai',
    )
  })
})

test('a bgzip FASTA missing its .gzi fails naming samtools faidx', async () => {
  await runInTmpDir(async ctx => {
    await copyFile(dataDir('simple.fasta.gz'), ctxDir(ctx, 'simple.fa.gz'))
    await copyFile(
      dataDir('simple.fasta.gz.fai'),
      ctxDir(ctx, 'simple.fa.gz.fai'),
    )
    const { error } = await runCommand([
      'add-assembly',
      'simple.fa.gz',
      '--load',
      'copy',
      '--out',
      'jb2',
    ])
    expect(error?.message).toBe(
      'Error: Missing simple.fa.gz.gzi (samtools faidx writes it)',
    )
    expect(fs.existsSync(ctxDir(ctx, 'jb2/config.json'))).toBe(false)
  })
})

test('adds an assembly from a 2bit', async () => {
  await runInTmpDir(async ctx => {
    await runCommand(['add-assembly', dataDir('simple.2bit'), '--load', 'copy'])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('adds an assembly from chrom.sizes', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      dataDir('simple.chrom.sizes'),
      '--load',
      'copy',
    ])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('adds an assembly from a custom adapter JSON file', async () => {
  await runInTmpDir(async ctx => {
    await runCommand(['add-assembly', dataDir('simple.json'), '--load', 'copy'])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('adds an assembly from a custom adapter inline JSON', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      '{"type":"FromConfigRegionsAdapter","features":[{"refName":"SEQUENCE_1","uniqueId":"firstId","start":0,"end":233},{"refName":"SEQUENCE_2","uniqueId":"secondId","start":0,"end":120}]}',
      '--name',
      'simple',
      '--load',
      'copy',
    ])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('inline JSON whose uri carries a query string is a custom adapter, not a FASTA', async () => {
  await runInTmpDir(async ctx => {
    const adapter = {
      type: 'IndexedFastaAdapter',
      fastaLocation: {
        uri: 'https://x/g.fa?sig=1',
        locationType: 'UriLocation',
      },
    }
    await runCommand([
      'add-assembly',
      JSON.stringify(adapter),
      '--name',
      'g',
      '--load',
      'copy',
    ])
    expect(readConf(ctx).assemblies[0].sequence.adapter).toEqual(adapter)
  })
})

test("can specify --type when the type can't be inferred from the extension", async () => {
  await runInTmpDir(async ctx => {
    await mkdir(ctxDir(ctx, 'files'))
    await copyFile(dataDir('simple.2bit'), ctxDir(ctx, 'files/simple.2bit.xyz'))

    await runCommand([
      'add-assembly',
      path.join('files', 'simple.2bit.xyz'),
      '--type',
      'twoBit',
      '--load',
      'copy',
    ])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('can specify a custom faiLocation and gziLocation', async () => {
  await runInTmpDir(async ctx => {
    await mkdir(ctxDir(ctx, 'files'))
    await copyFile(
      dataDir('simple.fasta.gz.fai'),
      ctxDir(ctx, 'files/simple.fasta.gz.fai.abc'),
    )
    await copyFile(
      dataDir('simple.fasta.gz.gzi'),
      ctxDir(ctx, 'files/simple.fasta.gz.gzi.def'),
    )

    await runCommand([
      'add-assembly',
      dataDir('simple.fasta.gz'),
      '--faiLocation',
      path.join('files', 'simple.fasta.gz.fai.abc'),
      '--gziLocation',
      path.join('files', 'simple.fasta.gz.gzi.def'),
      '--load',
      'copy',
    ])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('can specify a custom name and alias', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      '{"type":"CustomAdapter"}',
      '--name',
      'customName',
      '--alias',
      'customAlias',
      '--load',
      'copy',
    ])

    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('can specify a multiple aliases', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      '{"type":"CustomAdapter"}',
      '--name',
      'simple',
      '--alias',
      'firstAlias',
      '--alias',
      'secondAlias',
      '--load',
      'copy',
    ])

    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('can specify a refNameAliases file', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      '{"type":"CustomAdapter"}',
      '--name',
      'simple',
      '--refNameAliases',
      dataDir('simple.aliases'),
      '--load',
      'copy',
    ])

    expect(readConf(ctx)).toMatchSnapshot()
    // --load copy rewrites the aliases location to a bare basename, so the
    // file itself must be copied into the config dir
    expect(fs.existsSync(ctxDir(ctx, 'simple.aliases'))).toBe(true)
  })
})

test('an NCBI sequence report is written with the adapter that reads it', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      'https://example.com/data/simple.2bit',
      '--refNameAliases',
      'https://example.com/data/GCF_1_sequence_report.tsv',
    ])
    expect(readConf(ctx).assemblies[0].refNameAliases.adapter.type).toBe(
      'NcbiSequenceReportAliasAdapter',
    )
  })
})

test('keeps a local refNameAliases path when there is no --load mode', async () => {
  await runInTmpDir(async ctx => {
    const aliases = dataDir('simple.aliases')
    await runCommand([
      'add-assembly',
      'https://example.com/data/simple.2bit',
      '--refNameAliases',
      aliases,
    ])

    expect(
      readConf(ctx).assemblies[0].refNameAliases.adapter.location.uri,
    ).toBe(aliases)
    expect(fs.existsSync(ctxDir(ctx, 'simple.aliases'))).toBe(false)
  })
})

test('--load copies a local refNameAliases file beside a URL sequence', async () => {
  await runInTmpDir(async ctx => {
    const { error } = await runCommand([
      'add-assembly',
      'https://example.com/data/simple.2bit',
      '--refNameAliases',
      dataDir('simple.aliases'),
      '--load',
      'copy',
    ])
    expect(error).toBeUndefined()
    const [assembly] = readConf(ctx).assemblies
    expect(assembly.sequence.adapter.twoBitLocation.uri).toBe(
      'https://example.com/data/simple.2bit',
    )
    expect(assembly.refNameAliases.adapter.location.uri).toBe('simple.aliases')
    expect(fs.existsSync(ctxDir(ctx, 'simple.aliases'))).toBe(true)
  })
})

test('can specify a refNameAliases file type custom', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      '{"type":"CustomAdapter"}',
      '--name',
      'simple',
      '--refNameAliases',
      '{"type":"CustomAdapter"}',
      '--refNameAliasesType',
      'custom',
      '--load',
      'copy',
    ])

    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('can specify a custom name and alias and refNameColors', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      '{"type":"CustomAdapter"}',
      '--name',
      'simple',
      '--refNameColors',
      'red,orange,yellow,green,blue,purple',
      '--load',
      'copy',
    ])

    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('can use --config to add extra assembly settings', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      dataDir('simple.2bit'),
      '--load',
      'copy',
      '--config',
      '{"sequence":{"formatAbout":{"uris":{"show":false}}},"refNameColors":["red"]}',
    ])

    // the sequence hunk layers onto the generated ReferenceSequenceTrack
    // instead of replacing it, so the adapter survives
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('typed flags win over --config', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      dataDir('simple.2bit'),
      '--load',
      'copy',
      '--displayName',
      'from flag',
      '--config',
      '{"displayName":"from config"}',
    ])

    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('fails on invalid --config JSON', async () => {
  const { error } = await runCommand([
    'add-assembly',
    dataDir('simple.2bit'),
    '--load',
    'copy',
    '--config',
    '{invalid}',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('fails when --config sets name', async () => {
  const { error } = await runCommand([
    'add-assembly',
    dataDir('simple.2bit'),
    '--load',
    'copy',
    '--config',
    '{"name":"other"}',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('can use an existing config file', async () => {
  await runInTmpDir(async ctx => {
    await writeFile('config.json', '{}')
    await runCommand([
      'add-assembly',
      '{"type":"CustomAdapter"}',
      '--name',
      'simple',
      '--load',
      'copy',
    ])

    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test('can use --force to replace an existing assembly', async () => {
  await runInTmpDir(async ctx => {
    await runCommand(['add-assembly', dataDir('simple.2bit'), '--load', 'copy'])
    const { error } = await runCommand([
      'add-assembly',
      dataDir('simple.2bit'),
      '--load',
      'copy',
      '--force',
    ])
    expect(error).toBe(undefined)
    expect(readConf(ctx)).toMatchSnapshot()
  })
})

test('relative path', async () => {
  await runInTmpDir(async ctx => {
    await mkdir('jbrowse')
    await copyFile(dataDir('simple.2bit'), ctxDir(ctx, 'simple.2bit'))
    process.chdir('jbrowse')

    await runCommand([
      'add-assembly',
      path.join('..', 'simple.2bit'),
      '--load',
      'inPlace',
    ])

    expect(readConf(ctx, 'jbrowse')).toMatchSnapshot()
  })
})

test('--load inPlace names the files by their path from another --out folder', async () => {
  await runInTmpDir(async ctx => {
    await copyFile(dataDir('simple.fasta'), ctxDir(ctx, 'simple.fasta'))
    await runCommand([
      'add-assembly',
      'simple.fasta',
      '--load',
      'inPlace',
      '--out',
      'jb',
    ])
    const { adapter } = readConf(ctx, 'jb').assemblies[0].sequence
    expect(adapter.fastaLocation.uri).toBe('../simple.fasta')
    expect(adapter.faiLocation.uri).toBe('../simple.fasta.fai')
  })
})

test('adds an assembly from a URL', async () => {
  await runInTmpDir(async ctx => {
    mockFetch({})
    await runCommand(['add-assembly', 'https://mysite.com/data/simple.2bit'])
    expect(readConf(ctx)).toMatchSnapshot()
  })
})
test.each([
  ['https://mysite.com/data/genome.fa.bgz', 'BgzipFastaAdapter'],
  ['https://mysite.com/data/genome.fas', 'IndexedFastaAdapter'],
  ['https://mysite.com/data/genome.fa?sig=abc', 'IndexedFastaAdapter'],
])(
  'guesses %s the way add-track does and names it genome',
  async (uri, adapterType) => {
    await runInTmpDir(async ctx => {
      mockFetch({})
      await runCommand(['add-assembly', uri])
      const [assembly] = readConf(ctx).assemblies
      expect(assembly.name).toBe('genome')
      expect(assembly.sequence.adapter.type).toBe(adapterType)
    })
  },
)

test('guesses a GenBank file from its extension and names the assembly after it', async () => {
  await runInTmpDir(async ctx => {
    mockFetch({})
    await runCommand(['add-assembly', 'https://mysite.com/data/pUC19.gbk.gz'])
    expect(readConf(ctx).assemblies).toEqual([
      {
        name: 'pUC19',
        sequence: {
          type: 'ReferenceSequenceTrack',
          trackId: 'pUC19-ReferenceSequenceTrack',
          adapter: {
            type: 'GenbankSequenceAdapter',
            genbankLocation: {
              uri: 'https://mysite.com/data/pUC19.gbk.gz',
              locationType: 'UriLocation',
            },
          },
        },
      },
    ])
  })
})
test('can use --out to make a new directory', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(dataDir('simple.2bit'), ctxDir(ctx, 'simple.2bit'))
    await runCommand([
      'add-assembly',
      'simple.2bit',
      '--load',
      'copy',
      '--out',
      'testing',
    ])
    expect(readConf(ctx, 'testing').assemblies.length).toBe(1)
  })
})
test('can use --out to write to a file', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(dataDir('simple.2bit'), ctxDir(ctx, 'simple.2bit'))
    await runCommand([
      'add-assembly',
      'simple.2bit',
      '--load',
      'copy',
      '--out',
      'out/testing.json',
    ])
    expect(readConfAlt(ctx, 'out', 'testing.json').assemblies.length).toBe(1)
  })
})

describe('--genome', () => {
  afterEach(() => {
    jest.restoreAllMocks()
  })

  const hubUrl = 'https://jbrowse.org/ucsc/hg38/config.json'
  const hubAssembly = {
    name: 'hg38',
    displayName: 'Human (hg38)',
    sequence: {
      type: 'ReferenceSequenceTrack',
      trackId: 'hg38-refseq',
      metadata: { ucsc: { chromSizes: 'hg38.chrom.sizes.txt' } },
      adapter: {
        type: 'TwoBitAdapter',
        uri: 'https://hgdownload.soe.ucsc.edu/goldenPath/hg38/bigZips/hg38.2bit',
        chromSizes: 'hg38.chrom.sizes',
      },
    },
    refNameAliases: {
      adapter: { type: 'RefNameAliasAdapter', uri: 'hg38.chromAlias.txt' },
    },
  }
  const serveHub = () =>
    mockGlobalFetch(url =>
      url === hubUrl
        ? { json: { assemblies: [structuredClone(hubAssembly)] } }
        : undefined,
    )

  test('copies the hosted assembly, resolving its relative files against the hub but not its metadata', async () => {
    await runInTmpDir(async ctx => {
      serveHub()
      const { error } = await runCommand(['add-assembly', '--genome', 'hg38'])
      expect(error).toBeUndefined()
      expect(readConf(ctx).assemblies).toEqual([
        {
          ...hubAssembly,
          sequence: {
            ...hubAssembly.sequence,
            trackId: 'hg38-ReferenceSequenceTrack',
            adapter: {
              ...hubAssembly.sequence.adapter,
              chromSizes: 'https://jbrowse.org/ucsc/hg38/hg38.chrom.sizes',
            },
          },
          refNameAliases: {
            adapter: {
              type: 'RefNameAliasAdapter',
              uri: 'https://jbrowse.org/ucsc/hg38/hg38.chromAlias.txt',
            },
          },
        },
      ])
    })
  })

  test('applies --name and --alias to the hosted assembly', async () => {
    await runInTmpDir(async ctx => {
      serveHub()
      await runCommand([
        'add-assembly',
        '--genome',
        'hg38',
        '--name',
        'GRCh38',
        '--alias',
        'hg38',
      ])
      const [assembly] = readConf(ctx).assemblies
      expect(assembly.name).toBe('GRCh38')
      expect(assembly.sequence.trackId).toBe('GRCh38-ReferenceSequenceTrack')
      expect(assembly.aliases).toEqual(['hg38'])
    })
  })

  test('fetches a GenArk accession from its hub path', async () => {
    await runInTmpDir(async ctx => {
      const accession = 'GCF_000001405.40'
      mockGlobalFetch(url =>
        url ===
        `https://jbrowse.org/hubs/genark/GCF/000/001/405/${accession}/config.json`
          ? { json: { assemblies: [{ ...hubAssembly, name: accession }] } }
          : undefined,
      )
      await runCommand(['add-assembly', '--genome', accession])
      expect(readConf(ctx).assemblies[0].name).toBe(accession)
    })
  })

  test('fails when the hub has no assembly by that name', async () => {
    await runInTmpDir(async () => {
      mockGlobalFetch({ json: { assemblies: [{ name: 'other' }] } })
      const { error } = await runCommand(['add-assembly', '--genome', 'hg38'])
      expect(error?.message).toBe(
        `Error: ${hubUrl} has no assembly named "hg38". See https://genomes.jbrowse.org for the available assemblies.`,
      )
    })
  })

  test('fails when given a sequence as well', async () => {
    const { error } = await runCommand([
      'add-assembly',
      dataDir('simple.2bit'),
      '--genome',
      'hg38',
    ])
    expect(error?.message).toMatch(/--genome hg38 takes no sequence argument/)
  })

  test.each([
    [['--load', 'copy'], '--load'],
    [['--type', 'twoBit'], '--type'],
    [
      ['--faiLocation', 'x.fai', '--gziLocation', 'x.gzi'],
      '--faiLocation, --gziLocation',
    ],
  ])('fails when given %j', async (extra, named) => {
    const { error } = await runCommand([
      'add-assembly',
      '--genome',
      'hg38',
      ...extra,
    ])
    expect(error?.message).toContain(`${named} does not apply to --genome`)
  })
})

test('a local FASTA takes a .fai at a URL', async () => {
  await runInTmpDir(async ctx => {
    const { error } = await runCommand([
      'add-assembly',
      dataDir('simple.fasta'),
      '--faiLocation',
      'https://example.com/simple.fasta.fai',
      '--load',
      'copy',
    ])
    expect(error).toBeUndefined()
    expect(readConf(ctx).assemblies[0].sequence.adapter.faiLocation.uri).toBe(
      'https://example.com/simple.fasta.fai',
    )
  })
})

test('a FASTA at a URL keeps the path of a local .fai', async () => {
  await runInTmpDir(async ctx => {
    await runCommand([
      'add-assembly',
      'https://example.com/simple.fasta',
      '--faiLocation',
      'indexes/simple.fasta.fai',
    ])
    expect(readConf(ctx).assemblies[0].sequence.adapter.faiLocation.uri).toBe(
      'indexes/simple.fasta.fai',
    )
  })
})

test('an inline custom adapter needs no --load', async () => {
  await runInTmpDir(async ctx => {
    const { error } = await runCommand([
      'add-assembly',
      '{"type":"CustomAdapter"}',
      '--name',
      'simple',
    ])
    expect(error).toBeUndefined()
    expect(readConf(ctx).assemblies[0].sequence.adapter).toEqual({
      type: 'CustomAdapter',
    })
  })
})

test('fails on an unrecognized --refNameAliasesType value', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand([
      'add-assembly',
      'https://example.com/simple.2bit',
      '--refNameAliases',
      '{"type":"CustomAdapter"}',
      '--refNameAliasesType',
      'Custom',
    ])
    expect(error?.message).toContain(
      '--refNameAliasesType must be one of: aliases, custom',
    )
  })
})
