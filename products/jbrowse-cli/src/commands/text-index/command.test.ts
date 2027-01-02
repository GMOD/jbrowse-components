/**
 * @jest-environment node
 */

import { spawn } from 'node:child_process'
import { once } from 'node:events'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'

import {
  dataDir,
  mockGlobalFetch,
  openWebStream,
  runCommand,
  runInTmpDir,
} from '../../testUtils.ts'

afterEach(() => {
  jest.restoreAllMocks()
})

const configPath = dataDir('indexing_config.json')
const volvoxDir = path.join(
  __dirname,
  '..',
  '..',
  '..',
  '..',
  '..',
  'test_data',
  'volvox',
)

const ixLoc = (loc: string, b = 'volvox') => path.join(loc, 'trix', `${b}.ix`)
const ixxLoc = (loc: string, b = 'volvox') => path.join(loc, 'trix', `${b}.ixx`)

function readText(str: string) {
  return fs.readFileSync(str, 'utf8')
}

function readJSON(str: string) {
  return JSON.parse(readText(str))
}

function readTrix(d: string, s: string) {
  return readText(path.join(d, 'trix', s))
}
function readTrixJSON(d: string, s: string) {
  return JSON.parse(readTrix(d, s), (key, value) =>
    key === 'dateCreated' ? 'test' : value,
  )
}

function verifyIxxFiles(ctx: string, base = 'volvox') {
  const ixdata = readText(ixLoc(ctx, base))
  const ixxdata = readText(ixxLoc(ctx, base))
  expect(ixdata.slice(0, 1000)).toMatchSnapshot()
  expect(ixdata.slice(-1000)).toMatchSnapshot()
  expect(ixdata.length).toMatchSnapshot()
  expect(ixxdata).toMatchSnapshot()
}

test('fails if no track ids are provided with --tracks flag.', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand(['text-index', '--tracks'])
    expect(error?.message).toMatchSnapshot()
  })
})

test('indexes all supported tracks when --tracks flag is not provided', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    const config = {
      assemblies: [
        {
          name: 'volvox',
          sequence: {
            type: 'ReferenceSequenceTrack',
            trackId: 'volvox_refseq',
            adapter: {
              type: 'TwoBitAdapter',
              twoBitLocation: {
                uri: 'volvox.2bit',
                locationType: 'UriLocation',
              },
            },
          },
        },
      ],
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'gff3_track_1',
          assemblyNames: ['volvox'],
          name: 'GFF3 Track 1',
          adapter: {
            type: 'Gff3TabixAdapter',
            gffGzLocation: {
              uri: 'volvox.sort.gff3.gz',
              locationType: 'UriLocation',
            },
          },
        },
        {
          type: 'AlignmentsTrack',
          trackId: 'bam_track',
          assemblyNames: ['volvox'],
          name: 'BAM Track (should be skipped)',
          adapter: {
            type: 'BamAdapter',
            bamLocation: { uri: 'test.bam', locationType: 'UriLocation' },
          },
        },
      ],
    }
    fs.writeFileSync(path.join(ctx.dir, 'config.json'), JSON.stringify(config))

    await runCommand([
      'text-index',
      '--target=config.json',
      '--attributes',
      'Name,ID,Note',
      '--excludeTracks',
      'gff3_custom_tooltips,gff3_mouseover_attr',
    ])

    expect(fs.existsSync(ixLoc(ctx.dir))).toBe(true)
    expect(fs.existsSync(ixxLoc(ctx.dir))).toBe(true)

    const metaPath = path.join(ctx.dir, 'trix', 'volvox_meta.json')
    expect(fs.existsSync(metaPath)).toBe(true)
    const meta = readJSON(metaPath)
    expect(meta.tracks).toHaveLength(1)
    expect(meta.tracks[0].trackId).toBe('gff3_track_1')
  })
})

test('fails if there is an invalid flag', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand(['text-index', '--Command'])
    expect(error?.message).toMatchSnapshot()
  })
})

test('indexes a local non-gz gff3 file', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('au9_scaffold_subset_sync.gff3')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=au9_scaffold',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})
test('indexes a local gz gff3 file', async () => {
  await runInTmpDir(async ctx => {
    // Gzipped File
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=gff3tabix_genes',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})
test('indexes a remote gz gff3 file', async () => {
  await runInTmpDir(async ctx => {
    mockGlobalFetch(async () => ({
      body: openWebStream(dataDir('volvox.sort.gff3.gz')),
    }))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=online_gff3tabix_genes',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})

test('indexes a remote non-gz gff3 file', async () => {
  await runInTmpDir(async ctx => {
    mockGlobalFetch(async () => ({
      body: openWebStream(dataDir('au9_scaffold_subset_sync.gff3')),
    }))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=online_au9_scaffold',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})

test('indexes multiple local gff3 files', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('volvox.sort.gff3.gz')
    const gff3File2 = dataDir('au9_scaffold_subset_sync.gff3')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.copyFileSync(gff3File2, path.join(ctx.dir, path.basename(gff3File2)))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=gff3tabix_genes,au9_scaffold',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})

test('indexes multiple remote gff3 file', async () => {
  await runInTmpDir(async ctx => {
    mockGlobalFetch(async url => {
      if (url.includes('volvox.sort.gff3.gz')) {
        return { body: openWebStream(dataDir('volvox.sort.gff3.gz')) }
      }
      return {
        body: openWebStream(dataDir('au9_scaffold_subset_sync.gff3')),
      }
    })
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=online_gff3tabix_genes,online_au9_scaffold',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})

test('indexes a remote and a local file', async () => {
  await runInTmpDir(async ctx => {
    mockGlobalFetch(async () => ({
      body: openWebStream(dataDir('au9_scaffold_subset_sync.gff3')),
    }))
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=gff3tabix_genes,online_au9_scaffold',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})

test('indexes a track using only the attributes tag', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=noAttributes',
      '--target=config.json',
      '--attributes=ID',
    ])
    verifyIxxFiles(ctx.dir)
  })
})

// no attributes in track
test('indexes a track with no attributes in the config', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    await runCommand([
      'text-index',
      '--tracks=noAttributes',
      '--target=config.json',
    ])
    verifyIxxFiles(ctx.dir)
  })
})
test('indexes with multiple per-file args', async () => {
  await runInTmpDir(async ctx => {
    fs.cpSync(volvoxDir, ctx.dir, { recursive: true, force: true })
    await runCommand([
      'text-index',
      '--file',
      'volvox.sort.gff3.gz',
      '--file',
      'volvox.filtered.vcf.gz',
    ])
    verifyIxxFiles(ctx.dir, 'aggregate')
  })
})

test('--file of a format it cannot index names the formats it can', async () => {
  await runInTmpDir(async ctx => {
    fs.writeFileSync(path.join(ctx.dir, 'notes.txt'), 'hello\n')
    const { error } = await runCommand(['text-index', '--file', 'notes.txt'])
    expect(error?.message).toMatch(
      'only GFF3, GTF, VCF and GenBank files can be text-indexed',
    )
  })
})

test('indexes with  single per-file arg', async () => {
  await runInTmpDir(async ctx => {
    fs.cpSync(volvoxDir, ctx.dir, { recursive: true, force: true })
    await runCommand(['text-index', '--file', 'volvox.sort.gff3.gz'])
    verifyIxxFiles(ctx.dir, 'volvox.sort.gff3.gz')
  })
})

test('indexes single assembly volvox config', async () => {
  await runInTmpDir(async ctx => {
    fs.cpSync(volvoxDir, ctx.dir, { recursive: true, force: true })
    const volvoxConfig = readJSON(path.join(ctx.dir, 'config.json'))
    const assembly = volvoxConfig.assemblies[0]
    volvoxConfig.assemblies = undefined
    fs.writeFileSync(
      path.join(ctx.dir, 'config.json'),
      JSON.stringify({ ...volvoxConfig, assembly }),
    )

    const preVolvoxIx = readTrix(ctx.dir, 'volvox.ix')
    const preVolvoxIxx = readTrix(ctx.dir, 'volvox.ixx')
    const preVolvoxMeta = readTrixJSON(ctx.dir, 'volvox_meta.json')
    await runCommand([
      'text-index',
      '--target=config.json',
      '--force',
      '--attributes',
      'Name,ID,Note',
    ])
    // tracks excluded from indexing carry metadata.skipTextIndex in the volvox
    // config (gff3_custom_tooltips, gff3_mouseover_attr, volvox_variants_vcf,
    // gff3tabix_genes_jexl_color), so no --excludeTracks flag is needed.
    // to update (e.g. if volvox config is updated) run:
    // jbrowse text-index --out ../../test_data/volvox/ --attributes Name,ID,Note --force
    expect(readTrix(ctx.dir, 'volvox.ix')).toEqual(preVolvoxIx)
    expect(readTrix(ctx.dir, 'volvox.ixx')).toEqual(preVolvoxIxx)
    expect(readTrixJSON(ctx.dir, 'volvox_meta.json')).toEqual(preVolvoxMeta)
  })
})

test('indexes entire volvox config', async () => {
  await runInTmpDir(async ctx => {
    fs.cpSync(volvoxDir, ctx.dir, { recursive: true, force: true })

    const preVolvoxIx = readTrix(ctx.dir, 'volvox.ix')
    const preVolvoxIxx = readTrix(ctx.dir, 'volvox.ixx')
    const preVolvoxMeta = readTrixJSON(ctx.dir, 'volvox_meta.json')
    await runCommand([
      'text-index',
      '--target=config.json',
      '--force',
      '--attributes',
      'Name,ID,Note',
    ])
    // tracks excluded from indexing carry metadata.skipTextIndex in the volvox
    // config (gff3_custom_tooltips, gff3_mouseover_attr, volvox_variants_vcf,
    // gff3tabix_genes_jexl_color), so no --excludeTracks flag is needed.
    // to update (e.g. if volvox config is updated) run:
    // jbrowse text-index --out ../../test_data/volvox/ --attributes Name,ID,Note --force
    expect(readTrix(ctx.dir, 'volvox.ix')).toEqual(preVolvoxIx)
    expect(readTrix(ctx.dir, 'volvox.ixx')).toEqual(preVolvoxIxx)
    expect(readTrixJSON(ctx.dir, 'volvox_meta.json')).toEqual(preVolvoxMeta)
  })
})

// Integration test with real HTTP server - tests fix for remote gz file streaming
// This tests the ReadableStream.from() fix in @jbrowse/text-indexing-core
describe('real HTTP server integration', () => {
  let server: http.Server
  let serverPort: number

  beforeAll(done => {
    server = http.createServer((req, res) => {
      const gzFilePath = dataDir('volvox.sort.gff3.gz')
      if (req.url?.includes('volvox.sort.gff3.gz')) {
        const stat = fs.statSync(gzFilePath)
        res.writeHead(200, {
          'Content-Type': 'application/gzip',
          'Content-Length': stat.size,
        })
        fs.createReadStream(gzFilePath).pipe(res)
      } else if (req.url === '/stalls.gff3') {
        res.writeHead(200)
        res.write('ctgA\t')
      } else {
        res.writeHead(404)
        res.end('Not found')
      }
    })
    server.listen(0, () => {
      const addr = server.address()
      if (addr && typeof addr === 'object') {
        serverPort = addr.port
      }
      done()
    })
  })

  afterAll(done => {
    server.close(done)
  })

  // a real child process, since the signal has to end it
  test.each(['SIGINT', 'SIGTERM', 'SIGHUP'] as const)(
    '%s partway leaves the old index and no scratch files',
    async signal => {
      await runInTmpDir(async ctx => {
        const trix = path.join(ctx.dir, 'trix')
        const old = {
          'stalls.gff3.ix': 'ix',
          'stalls.gff3.ixx': 'ixx',
          'stalls.gff3_meta.json': '{}',
        }
        fs.mkdirSync(trix)
        for (const [name, text] of Object.entries(old)) {
          fs.writeFileSync(path.join(trix, name), text)
        }
        const requested = once(server, 'request')
        const child = spawn(
          process.execPath,
          [
            path.join(__dirname, '..', '..', 'bin.ts'),
            'text-index',
            '--file',
            `http://localhost:${serverPort}/stalls.gff3`,
            '--out',
            ctx.dir,
          ],
          { stdio: 'ignore' },
        )
        await requested
        child.kill(signal)
        await once(child, 'exit')
        expect(
          Object.fromEntries(
            fs.readdirSync(trix).map(name => [name, readTrix(ctx.dir, name)]),
          ),
        ).toEqual(old)
      })
    },
  )

  test.each([[], ['--perTrack']])(
    'Ctrl-C partway keeps the indexes that had finished: %j',
    async (...flags) => {
      await runInTmpDir(async ctx => {
        writeGenesConfig(ctx.dir, [
          { trackId: 'good' },
          { trackId: 'stalls', assembly: 'asm2' },
        ])
        const configPath = path.join(ctx.dir, 'config.json')
        const config = readJSON(configPath)
        config.tracks[1].adapter.uri = `http://localhost:${serverPort}/stalls.gff3`
        fs.writeFileSync(configPath, JSON.stringify(config))
        const requested = once(server, 'request')
        const child = spawn(
          process.execPath,
          [
            path.join(__dirname, '..', '..', 'bin.ts'),
            'text-index',
            ...flags,
            '--out',
            ctx.dir,
          ],
          { stdio: 'ignore' },
        )
        await requested
        child.kill('SIGINT')
        await once(child, 'exit')
        const { aggregateTextSearchAdapters, tracks } = readJSON(configPath)
        const written = flags.length
          ? tracks.flatMap((t: { textSearch?: { adapter: unknown } }) =>
              t.textSearch ? [t.textSearch.adapter] : [],
            )
          : aggregateTextSearchAdapters
        expect(written).toHaveLength(1)
        expect(fs.existsSync(path.join(ctx.dir, written[0].uri))).toBe(true)
      })
    },
  )

  test('indexes a remote gz gff3 file from real HTTP server', async () => {
    await runInTmpDir(async ctx => {
      const config = {
        assemblies: [
          {
            name: 'volvox',
            sequence: {
              type: 'ReferenceSequenceTrack',
              trackId: 'volvox_refseq',
              adapter: {
                type: 'TwoBitAdapter',
                twoBitLocation: {
                  uri: 'volvox.2bit',
                  locationType: 'UriLocation',
                },
              },
            },
          },
        ],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'remote_gff3_gz',
            assemblyNames: ['volvox'],
            name: 'Remote GFF3 GZ',
            adapter: {
              type: 'Gff3TabixAdapter',
              gffGzLocation: {
                uri: `http://localhost:${serverPort}/volvox.sort.gff3.gz`,
                locationType: 'UriLocation',
              },
            },
          },
        ],
      }
      fs.writeFileSync(
        path.join(ctx.dir, 'config.json'),
        JSON.stringify(config),
      )

      await runCommand([
        'text-index',
        '--tracks=remote_gff3_gz',
        '--target=config.json',
      ])

      // Verify index files were created
      expect(fs.existsSync(ixLoc(ctx.dir))).toBe(true)
      expect(fs.existsSync(ixxLoc(ctx.dir))).toBe(true)
      verifyIxxFiles(ctx.dir)
    })
  })
})

// a login page, a wrong --include and a file with none of the attributes all
// index as nothing, and the run used to say only that it had succeeded
test('names a track that adds nothing to the index, and indexes the rest', async () => {
  await runInTmpDir(async ctx => {
    fs.writeFileSync(path.join(ctx.dir, 'page.gff3'), '<html>log in</html>\n')
    fs.writeFileSync(
      path.join(ctx.dir, 'genes.gff3'),
      'ctgA\tsrc\tgene\t1\t9\t.\t+\t.\tID=brca1\n',
    )
    const track = (name: string) => ({
      type: 'FeatureTrack',
      trackId: name,
      name,
      assemblyNames: ['volvox'],
      adapter: { type: 'Gff3Adapter', uri: `${name}.gff3` },
    })
    fs.writeFileSync(
      path.join(ctx.dir, 'config.json'),
      JSON.stringify({
        assemblies: [{ name: 'volvox' }],
        tracks: [track('page'), track('genes')],
      }),
    )
    const { error, warnings } = await runCommand(['text-index', '--quiet'])
    expect(error).toBeUndefined()
    expect(warnings).toContain('found nothing to index in track page.')
    expect(warnings).not.toContain('track genes')
    expect(readTrix(ctx.dir, 'volvox.ix')).toContain('brca1')
  })
})

// --dryrun only prints what it would index, so it must not touch disk
test('dryrun does not create a trix directory', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(configPath, path.join(ctx.dir, 'config.json'))
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))

    const { stdout } = await runCommand(['text-index', '--dryrun'])
    expect(stdout).toContain('Gff3TabixAdapter')
    expect(fs.existsSync(path.join(ctx.dir, 'trix'))).toBe(false)
  })
})

// --out/--target take either the install dir or its config.json everywhere else;
// the --file path used to mkdir config.json/trix and die with ENOTDIR
test('indexes a file list when --out names the config.json', async () => {
  await runInTmpDir(async ctx => {
    fs.cpSync(volvoxDir, ctx.dir, { recursive: true, force: true })
    fs.rmSync(path.join(ctx.dir, 'trix'), { recursive: true, force: true })

    const { error } = await runCommand([
      'text-index',
      '--file',
      'volvox.sort.gff3.gz',
      '--out',
      path.join(ctx.dir, 'config.json'),
    ])
    expect(error).toBeUndefined()
    expect(fs.existsSync(ixLoc(ctx.dir, 'volvox.sort.gff3.gz'))).toBe(true)
  })
})

// a missing config.json is the most common mistake, so it must say which one it
// looked for rather than leaking a bare readFileSync ENOENT
test('reports the missing config when there is none to index', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand(['text-index'])
    expect(error?.message).toContain('No JBrowse config found at')
  })
})

// The .ix write used the raw name while generateMeta and createTrixAdapter both
// sanitized, so a trackId with a slash aimed the write at a trix/ subdirectory
// that does not exist. The other Windows-invalid characters were quieter: the
// file wrote, under a name no search would look for.
test('a trackId with a slash indexes to the path its adapter names', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.writeFileSync(
      path.join(ctx.dir, 'config.json'),
      JSON.stringify({
        assemblies: [
          {
            name: 'volvox',
            sequence: {
              type: 'ReferenceSequenceTrack',
              trackId: 'volvox_refseq',
              adapter: {
                type: 'TwoBitAdapter',
                twoBitLocation: {
                  uri: 'volvox.2bit',
                  locationType: 'UriLocation',
                },
              },
            },
          },
        ],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'test_a/b-1234',
            assemblyNames: ['volvox'],
            name: 'test A/B',
            adapter: {
              type: 'Gff3TabixAdapter',
              gffGzLocation: {
                uri: 'volvox.sort.gff3.gz',
                locationType: 'UriLocation',
              },
            },
          },
        ],
      }),
    )

    const { error } = await runCommand([
      'text-index',
      '--perTrack',
      '--target=config.json',
    ])
    expect(error).toBeUndefined()

    const conf = readJSON(path.join(ctx.dir, 'config.json'))
    const adapter = conf.tracks[0].textSearch.adapter
    expect(adapter.uri).toBe('trix/test_a_b-1234.ix')
    for (const uri of [adapter.uri, `${adapter.uri}x`]) {
      expect(fs.existsSync(path.join(ctx.dir, uri))).toBe(true)
    }
    // the `_meta.json` is written beside them under the same sanitized name,
    // and no config slot points at it
    expect(
      fs.existsSync(path.join(ctx.dir, 'trix', 'test_a_b-1234_meta.json')),
    ).toBe(true)
  })
})

test('--force points a track at the files it just wrote', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.writeFileSync(
      path.join(ctx.dir, 'config.json'),
      JSON.stringify({
        assemblies: [{ name: 'volvox' }],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'genes',
            assemblyNames: ['volvox'],
            adapter: {
              type: 'Gff3TabixAdapter',
              gffGzLocation: {
                uri: 'volvox.sort.gff3.gz',
                locationType: 'UriLocation',
              },
            },
            textSearch: {
              adapter: {
                type: 'TrixTextSearchAdapter',
                ixLocation: {
                  localPath: '/desktop/userData/genes-index.ix',
                  locationType: 'LocalPathLocation',
                },
                ixxLocation: {
                  localPath: '/desktop/userData/genes-index.ixx',
                  locationType: 'LocalPathLocation',
                },
                assemblyNames: ['volvox'],
              },
            },
          },
        ],
      }),
    )

    const { error } = await runCommand([
      'text-index',
      '--perTrack',
      '--force',
      '--target=config.json',
    ])
    expect(error).toBeUndefined()
    const conf = readJSON(path.join(ctx.dir, 'config.json'))
    expect(conf.tracks[0].textSearch.adapter.uri).toBe('trix/genes.ix')
  })
})

test('re-indexing a v4 track writes its textSearching back as textSearch', async () => {
  await runInTmpDir(async ctx => {
    const gff3File = dataDir('volvox.sort.gff3.gz')
    fs.copyFileSync(gff3File, path.join(ctx.dir, path.basename(gff3File)))
    fs.writeFileSync(
      path.join(ctx.dir, 'config.json'),
      JSON.stringify({
        assemblies: [{ name: 'volvox' }],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'genes',
            assemblyNames: ['volvox'],
            adapter: {
              type: 'Gff3TabixAdapter',
              gffGzLocation: {
                uri: 'volvox.sort.gff3.gz',
                locationType: 'UriLocation',
              },
            },
            textSearching: {
              indexingAttributes: ['Name'],
              textSearchAdapter: {
                type: 'TrixTextSearchAdapter',
                ixFilePath: { localPath: '/old/genes.ix' },
                ixxFilePath: { localPath: '/old/genes.ixx' },
              },
            },
          },
        ],
      }),
    )

    const { error } = await runCommand([
      'text-index',
      '--perTrack',
      '--force',
      '--target=config.json',
    ])
    expect(error).toBeUndefined()
    const [track] = readJSON(path.join(ctx.dir, 'config.json')).tracks
    expect(track).not.toHaveProperty('textSearching')
    expect(track.textSearch.attributes).toEqual(['Name'])
    expect(track.textSearch.adapter).toEqual({
      type: 'TrixTextSearchAdapter',
      textSearchAdapterId: 'genes-index',
      uri: 'trix/genes.ix',
      assemblyNames: ['volvox'],
    })
  })
})

function writeAliasedConfig(dir: string, trackAssembly: string) {
  fs.copyFileSync(
    dataDir('volvox.sort.gff3.gz'),
    path.join(dir, 'volvox.sort.gff3.gz'),
  )
  fs.writeFileSync(
    path.join(dir, 'config.json'),
    JSON.stringify({
      assemblies: [{ name: 'volvox', aliases: ['vv'] }],
      tracks: [
        {
          type: 'FeatureTrack',
          trackId: 'genes',
          assemblyNames: [trackAssembly],
          adapter: {
            type: 'Gff3TabixAdapter',
            gffGzLocation: {
              uri: 'volvox.sort.gff3.gz',
              locationType: 'UriLocation',
            },
          },
        },
      ],
    }),
  )
}

test('-a names an assembly by its alias and the index is written under its name', async () => {
  await runInTmpDir(async ctx => {
    writeAliasedConfig(ctx.dir, 'volvox')
    const { error } = await runCommand([
      'text-index',
      '--target=config.json',
      '-a',
      'vv',
    ])
    expect(error).toBeUndefined()
    expect(fs.existsSync(ixLoc(ctx.dir))).toBe(true)
    expect(
      readJSON(path.join(ctx.dir, 'config.json')).aggregateTextSearchAdapters[0]
        .assemblyNames,
    ).toEqual(['volvox'])
  })
})

test('-a with an assembly the config does not have fails instead of indexing nothing', async () => {
  await runInTmpDir(async ctx => {
    writeAliasedConfig(ctx.dir, 'volvox')
    const { error } = await runCommand([
      'text-index',
      '--target=config.json',
      '-a',
      'volvx',
    ])
    expect(error?.message).toMatch('Assembly "volvx" is not in the config')
    expect(fs.existsSync(path.join(ctx.dir, 'trix'))).toBe(false)
  })
})

test('--perTrack writes the assembly name where the track spelled it by an alias', async () => {
  await runInTmpDir(async ctx => {
    writeAliasedConfig(ctx.dir, 'vv')
    const { error } = await runCommand([
      'text-index',
      '--perTrack',
      '--target=config.json',
    ])
    expect(error).toBeUndefined()
    expect(
      readJSON(path.join(ctx.dir, 'config.json')).tracks[0].textSearch.adapter
        .assemblyNames,
    ).toEqual(['volvox'])
  })
})

test.each([[], ['--perTrack']])(
  'keeps a config edit made while it was indexing (%s)',
  async (...flags) => {
    await runInTmpDir(async ctx => {
      const configFile = path.join(ctx.dir, 'config.json')
      const config = {
        assemblies: [{ name: 'volvox', uri: 'volvox.2bit' }],
        tracks: [
          {
            type: 'FeatureTrack',
            trackId: 'genes',
            assemblyNames: ['volvox'],
            adapter: {
              type: 'Gff3Adapter',
              gffLocation: { uri: 'https://example.com/genes.gff3' },
            },
          },
        ],
      }
      const added = { trackId: 'added', assemblyNames: ['volvox'] }
      fs.writeFileSync(configFile, JSON.stringify(config))
      mockGlobalFetch(() => {
        fs.writeFileSync(
          configFile,
          JSON.stringify({ ...config, tracks: [...config.tracks, added] }),
        )
        return {
          body: openWebStream(dataDir('au9_scaffold_subset_sync.gff3')),
        }
      })

      const { error } = await runCommand(['text-index', '--quiet', ...flags])
      expect(error).toBeUndefined()
      const written = readJSON(configFile)
      expect(written.tracks[1]).toEqual(added)
      expect(
        flags.length > 0
          ? written.tracks[0].textSearch.adapter.uri
          : written.aggregateTextSearchAdapters[0].uri,
      ).toBe(flags.length > 0 ? 'trix/genes.ix' : 'trix/volvox.ix')
    })
  },
)

test('indexes a track that gives a uri and no adapter, and leaves it as written', async () => {
  await runInTmpDir(async ctx => {
    fs.copyFileSync(
      dataDir('volvox.sort.gff3.gz'),
      path.join(ctx.dir, 'volvox.sort.gff3.gz'),
    )
    const tracks = [
      { trackId: 'genes', uri: 'volvox.sort.gff3.gz' },
      { trackId: 'reads', uri: 'volvox.bam' },
    ]
    fs.writeFileSync(
      'config.json',
      JSON.stringify({
        assemblies: [{ name: 'volvox', uri: 'volvox.fa' }],
        tracks,
      }),
    )
    const { error } = await runCommand(['text-index'])
    expect(error).toBeUndefined()
    expect(readText(ixLoc(ctx.dir))).toMatch(/^eden .*genes/m)
    const config = readJSON('config.json')
    expect(config.tracks).toEqual(tracks)
    expect(config.aggregateTextSearchAdapters).toHaveLength(1)

    await runCommand(['text-index', '--perTrack'])
    const [genes] = readJSON('config.json').tracks
    expect(genes).toMatchObject(tracks[0]!)
    expect(genes.adapter).toBeUndefined()
    expect(genes.textSearch.adapter.uri).toBe('trix/genes.ix')
  })
})

function writeGenesConfig(
  dir: string,
  tracks: { trackId: string; assembly?: string; missing?: boolean }[],
) {
  for (const { trackId, missing } of tracks) {
    if (!missing) {
      fs.writeFileSync(
        path.join(dir, `${trackId}.gff3`),
        `ctgA\tsrc\tgene\t1\t9\t.\t+\t.\tID=${trackId}gene\n`,
      )
    }
  }
  fs.writeFileSync(
    path.join(dir, 'config.json'),
    JSON.stringify({
      assemblies: [{ name: 'asm1' }, { name: 'asm2' }],
      tracks: tracks.map(({ trackId, assembly = 'asm1' }) => ({
        type: 'FeatureTrack',
        trackId,
        assemblyNames: [assembly],
        adapter: { type: 'Gff3Adapter', uri: `${trackId}.gff3` },
      })),
    }),
  )
}

test.each(['trix/HG002#1.ix', 'trix/HG002%231.ix'])(
  'an index written as %s is kept, and replaced under --force by one a URL can name',
  async uri => {
    await runInTmpDir(async ctx => {
      writeGenesConfig(ctx.dir, [{ trackId: 'genes', assembly: 'HG002#1' }])
      const configPath = path.join(ctx.dir, 'config.json')
      const old = {
        type: 'TrixTextSearchAdapter',
        uri,
        assemblyNames: ['HG002#1'],
      }
      const adapters = () => readJSON(configPath).aggregateTextSearchAdapters
      fs.writeFileSync(
        configPath,
        JSON.stringify({
          ...readJSON(configPath),
          assemblies: [{ name: 'HG002#1' }],
          aggregateTextSearchAdapters: [old],
        }),
      )
      const { stdout } = await runCommand(['text-index', '--quiet'])
      expect(stdout).toContain('already been indexed')
      expect(adapters()).toEqual([old])

      await runCommand(['text-index', '--quiet', '--force'])
      expect(adapters().map((a: { uri: string }) => a.uri)).toEqual([
        'trix/HG002~1.ix',
      ])
      expect(fs.existsSync(path.join(ctx.dir, 'trix/HG002~1.ix'))).toBe(true)
    })
  },
)

test('assemblies named HG002#1 and HG002_1 keep an index each', async () => {
  await runInTmpDir(async ctx => {
    const names = ['HG002#1', 'HG002_1']
    writeGenesConfig(ctx.dir, [
      { trackId: 'a', assembly: names[0] },
      { trackId: 'b', assembly: names[1] },
    ])
    const configPath = path.join(ctx.dir, 'config.json')
    fs.writeFileSync(
      configPath,
      JSON.stringify({
        ...readJSON(configPath),
        assemblies: names.map(name => ({ name })),
      }),
    )
    await runCommand(['text-index', '--quiet'])
    await runCommand(['text-index', '--quiet', '--force', '-a', 'HG002_1'])
    const adapters: { uri: string; assemblyNames: string[] }[] =
      readJSON(configPath).aggregateTextSearchAdapters
    expect(adapters.map(a => a.assemblyNames)).toEqual(names.map(n => [n]))
    expect(
      adapters.map(a => /^\w+/.exec(readText(path.join(ctx.dir, a.uri)))?.[0]),
    ).toEqual(['agene', 'bgene'])
  })
})

test('--tracks on an indexed assembly says --force would drop the other tracks', async () => {
  await runInTmpDir(async ctx => {
    writeGenesConfig(ctx.dir, [{ trackId: 'a' }, { trackId: 'b' }])
    await runCommand(['text-index', '-a', 'asm1', '--quiet'])
    const { stdout } = await runCommand([
      'text-index',
      '-a',
      'asm1',
      '--tracks',
      'b',
    ])
    expect(stdout).toContain('--force without --tracks')
    expect(stdout).toContain('replaces the whole index with just those tracks')
    const all = await runCommand(['text-index', '-a', 'asm1'])
    expect(all.stdout).toContain('use --force to overwrite this assembly')
  })
})

test('--perTrack keeps the finished indexes when a later track fails, and names it', async () => {
  await runInTmpDir(async ctx => {
    writeGenesConfig(ctx.dir, [
      { trackId: 'good' },
      { trackId: 'bad', missing: true },
    ])
    const { error } = await runCommand(['text-index', '--perTrack', '--quiet'])
    expect(error?.message).toMatch(/Failed to index bad: .*ENOENT/)
    const { tracks } = readJSON(path.join(ctx.dir, 'config.json'))
    expect(tracks[0].textSearch.adapter.uri).toBe('trix/good.ix')
    expect(tracks[1].textSearch).toBeUndefined()
  })
})

test('an assembly that fails to index keeps the ones finished before it', async () => {
  await runInTmpDir(async ctx => {
    writeGenesConfig(ctx.dir, [
      { trackId: 'good' },
      { trackId: 'bad', assembly: 'asm2', missing: true },
    ])
    const { error } = await runCommand(['text-index', '--quiet'])
    expect(error?.message).toMatch(/Failed to index asm2: .*ENOENT/)
    const conf = readJSON(path.join(ctx.dir, 'config.json'))
    expect(
      conf.aggregateTextSearchAdapters.map((a: { uri: string }) => a.uri),
    ).toEqual(['trix/asm1.ix'])
  })
})
