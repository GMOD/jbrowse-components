/**
 * @jest-environment node
 */

import fs from 'node:fs'
import path from 'node:path'

import { ctxDir, readConf, runCommand, runInTmpDir } from '../testUtils.ts'

const { writeFile, copyFile, mkdir } = fs.promises

const exists = (p: string) => fs.existsSync(p)

const base = path.join(__dirname, '..', '..', 'test', 'data')
const simpleBam = path.join(base, 'simple.bam')
const simpleBai = path.join(base, 'simple.bai')
const simpleGff = path.join(base, 'volvox.sort.gff3')
const simpleBed = path.join(base, 'volvox.bed')
const simpleBedGz = path.join(base, 'volvox.bed.gz')
const simpleBedpe = path.join(base, 'volvox.bedpe')
const simplePaf = path.join(base, 'volvox_inv_indels.paf')
const simplePafGz = path.join(base, 'volvox_inv_indels.paf.gz')
const simpleDelta = path.join(base, 'volvox_inv_indels.delta')
const simpleOut = path.join(base, 'volvox_inv_indels.out')
const simpleChain = path.join(base, 'volvox_inv_indels.chain')
const simpleMcScan = path.join(base, 'volvox_inv_indels.anchors')
const simpleMcScanGrape = path.join(base, 'grape.bed')
const simpleMcScanPeach = path.join(base, 'peach.bed')
const simpleMcScanSimple = path.join(base, 'volvox_inv_indels.anchors.simple')
const simpleVcf = path.join(base, 'volvox.filtered.vcf')
const simpleGtf = path.join(base, 'volvox.sorted.gtf')
const simpleGffGz = path.join(base, 'volvox.sort.gff3.gz')
const simpleFasta = path.join(base, 'simple.fasta')
const simpleFastaGz = path.join(base, 'simple.fasta.gz')
const testConfig = path.join(base, 'test_config.json')

function initctx(ctx: { dir: string }) {
  return copyFile(testConfig, path.join(ctx.dir, 'config.json'))
}

test('fails if no track is specified', async () => {
  const { error } = await runCommand(['add-track'])
  expect(error?.message).toMatchSnapshot()
})

test('fails if load flag is not passed in for a localFile', async () => {
  const { error } = await runCommand(['add-track', simpleBam])
  expect(error?.message).toMatchSnapshot()
})

test('fails if URL with load flag is passed', async () => {
  const { error } = await runCommand([
    'add-track',
    'https://mysite.com/data/simple.bam',
    '--load',
    'inPlace',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('cannot add a track with the same track id', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', simpleBam, '--load', 'copy'])
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
    ])
    expect(error?.message).toMatchSnapshot()
  })
})

test('use force to overwrite a symlink', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand(['add-track', simpleBam, '--load', 'symlink'])
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'symlink',
      '--force',
    ])
    expect(error).toBe(undefined)
  })
})

test('use force to overwrite a copied file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand(['add-track', simpleBam, '--load', 'copy'])
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--force',
    ])
    expect(error).toBe(undefined)
  })
})

test('a GenBank file copied in as the assembly is copied in again as its track', async () => {
  await runInTmpDir(async ctx => {
    const gbk = path.join(base, 'two_records.gbk')
    await runCommand(['add-assembly', gbk, '--load', 'copy'])
    const { error } = await runCommand(['add-track', gbk, '--load', 'copy'])
    expect(error).toBe(undefined)
    expect(readConf(ctx).tracks?.[0]).toMatchObject({
      adapter: {
        type: 'GenbankAdapter',
        genbankLocation: { uri: 'two_records.gbk' },
      },
    })
  })
})

test('a different file of the same name is not overwritten without --force', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeFile(path.join(ctx.dir, 'simple.bam'), 'another file')
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
    ])
    expect(error?.message).toMatch(/EEXIST/)
  })
})

test('a same-size file of the same name with other bytes is not overwritten without --force', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { size } = await fs.promises.stat(simpleBed)
    await writeFile(path.join(ctx.dir, 'volvox.bed'), 'x'.repeat(size))
    const { error } = await runCommand([
      'add-track',
      simpleBed,
      '--load',
      'copy',
    ])
    expect(error?.message).toMatch(/EEXIST/)
  })
})

test('a symlink left by --load symlink is not taken as the copy --load copy asks for', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await fs.promises.symlink(simpleBed, path.join(ctx.dir, 'volvox.bed'))
    const { error } = await runCommand([
      'add-track',
      simpleBed,
      '--load',
      'copy',
    ])
    expect(error?.message).toMatch(/EEXIST/)
  })
})

async function writeMoveSource(ctx: { dir: string }) {
  await mkdir(ctxDir(ctx, 'incoming'))
  await writeFile(ctxDir(ctx, 'incoming/moved.bed'), 'ctgA\t0\t10\n')
}

test('--load move refuses to overwrite a file already in place', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeMoveSource(ctx)
    await writeFile(ctxDir(ctx, 'moved.bed'), 'already here')
    const { error } = await runCommand([
      'add-track',
      'incoming/moved.bed',
      '--load',
      'move',
    ])
    expect(error?.message).toMatch(/EEXIST/)
    expect(exists(ctxDir(ctx, 'incoming/moved.bed'))).toBe(true)
    expect(fs.readFileSync(ctxDir(ctx, 'moved.bed'), 'utf8')).toBe(
      'already here',
    )
  })
})

test('--load move of a relative link leaves one that still opens its file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await mkdir(ctxDir(ctx, 'incoming'))
    await mkdir(ctxDir(ctx, 'incoming/v1'))
    await writeFile(ctxDir(ctx, 'incoming/v1/data.bed'), 'ctgA\t0\t10\n')
    fs.symlinkSync('v1/data.bed', ctxDir(ctx, 'incoming/moved.bed'))
    const { error } = await runCommand([
      'add-track',
      'incoming/moved.bed',
      '--load',
      'move',
    ])
    expect(error).toBe(undefined)
    expect(fs.readFileSync(ctxDir(ctx, 'moved.bed'), 'utf8')).toBe(
      'ctgA\t0\t10\n',
    )
    expect(fs.readdirSync(ctxDir(ctx, 'incoming'))).toEqual(['v1'])
    expect(exists(ctxDir(ctx, 'incoming/v1/data.bed'))).toBe(true)
  })
})

test('--load move leaves the data file where it was when its index is taken', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await mkdir(ctxDir(ctx, 'incoming'))
    await writeFile(ctxDir(ctx, 'incoming/moved.bam'), 'bam')
    await writeFile(ctxDir(ctx, 'incoming/moved.bam.bai'), 'bai')
    await writeFile(ctxDir(ctx, 'moved.bam.bai'), 'already here')
    const args = ['add-track', 'incoming/moved.bam', '--load', 'move']
    const { error } = await runCommand(args)
    expect(error?.message).toMatch(/EEXIST/)
    expect(exists(ctxDir(ctx, 'incoming/moved.bam'))).toBe(true)
    expect(exists(ctxDir(ctx, 'moved.bam'))).toBe(false)
    const again = await runCommand([...args, '--force'])
    expect(again.error).toBe(undefined)
    expect(fs.readdirSync(ctxDir(ctx, 'incoming'))).toEqual([])
  })
})

test('--load move --force overwrites the file already in place', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeMoveSource(ctx)
    await writeFile(ctxDir(ctx, 'moved.bed'), 'already here')
    const { error } = await runCommand([
      'add-track',
      'incoming/moved.bed',
      '--load',
      'move',
      '--force',
    ])
    expect(error).toBeUndefined()
    expect(exists(ctxDir(ctx, 'incoming/moved.bed'))).toBe(false)
    expect(fs.readFileSync(ctxDir(ctx, 'moved.bed'), 'utf8')).toBe(
      'ctgA\t0\t10\n',
    )
  })
})

test('--load move across devices copies the file and removes the source', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeMoveSource(ctx)
    const crossDevice = Object.assign(new Error('EXDEV'), { code: 'EXDEV' })
    const rename = jest
      .spyOn(fs.promises, 'rename')
      .mockRejectedValueOnce(crossDevice)
    try {
      const { error } = await runCommand([
        'add-track',
        'incoming/moved.bed',
        '--load',
        'move',
      ])
      expect(error).toBeUndefined()
    } finally {
      rename.mockRestore()
    }
    expect(exists(ctxDir(ctx, 'incoming/moved.bed'))).toBe(false)
    expect(fs.readFileSync(ctxDir(ctx, 'moved.bed'), 'utf8')).toBe(
      'ctgA\t0\t10\n',
    )
  })
})
test('two sources with the same file name fail before any file is loaded', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await mkdir(ctxDir(ctx, 's1'))
    await mkdir(ctxDir(ctx, 's2'))
    await writeFile(ctxDir(ctx, 's1/cov.bw'), 'one')
    await writeFile(ctxDir(ctx, 's2/cov.bw'), 'two')
    const { error } = await runCommand([
      'add-track',
      '--multiwig',
      's1/cov.bw,s2/cov.bw',
      '--load',
      'copy',
      '--trackId',
      'multi',
    ])
    expect(error?.message).toMatch(/both be loaded to/)
    expect(exists(ctxDir(ctx, 'cov.bw'))).toBe(false)
    expect(
      readConf(ctx).tracks.some(
        (t: { trackId: string }) => t.trackId === 'multi',
      ),
    ).toBe(false)
  })
})

test('cannot add a track if there is no config file', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
    ])
    // not a snapshot: the message names the absolute config path, which is a
    // different tmp dir on every run
    expect(error?.message).toContain('No JBrowse config found at')
    expect(error?.message).toContain('jbrowse create <dir>')
  })
})
test('fails if it cannot assume the assemblyname', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeFile(path.join(ctx.dir, 'config.json'), '{"assemblies":[]}')
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
    ])

    expect(error?.message).toMatchSnapshot()
  })
})

test('adds bam track with bai', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', simpleBam, '--load', 'copy'])
    expect(exists(path.join(ctx.dir, 'simple.bam'))).toBeTruthy()
    expect(exists(path.join(ctx.dir, 'simple.bam.bai'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam track with csi', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--indexFile',
      `${simpleBam}.csi`,
    ])
    expect(exists(path.join(ctx.dir, 'simple.bam'))).toBeTruthy()
    expect(exists(path.join(ctx.dir, 'simple.bam.csi'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam track with load inPlace', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      '/testing/in/place.bam',
      '--load',
      'inPlace',
    ])
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam+bai track with load inPlace', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      '/testing/in/place.bam',
      '--load',
      'inPlace',
      '--indexFile',
      '/something/else/random.bai',
    ])
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds cram track with load inPlace', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      '/testing/in/place.cram',
      '--load',
      'inPlace',
    ])
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds cram track with indexFile for crai', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      '/testing/in/place.cram',
      '--load',
      'inPlace',
      '--indexFile',
      '/something/else/random.crai',
    ])
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam track with indexFile for bai', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--indexFile',
      simpleBai,
    ])
    expect(exists(ctxDir(ctx, 'simple.bam'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'simple.bai'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam track with subDir', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--subDir',
      'bam',
    ])

    expect(exists(ctxDir(ctx, 'bam/simple.bam'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'bam/simple.bam.bai'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam track with subDir and localPath protocol', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--protocol',
      'localPath',
      '--subDir',
      'bam',
    ])

    expect(exists(ctxDir(ctx, 'bam/simple.bam'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'bam/simple.bam.bai'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam track with all the custom fields', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--name',
      'customName',
      '--trackId',
      'customTrackId',
      '--description',
      '"new description"',
      '--trackType',
      'CustomTrackType',
      '--category',
      'newcategory',
      '--assemblyNames',
      'customAssemblyName',
      '--config',
      '{"defaultRendering":"test"}',
    ])

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test.each(['"abc"', 'null', '[1]', '7'])(
  '--config %s is refused because it is not a JSON object',
  async value => {
    await runInTmpDir(async ctx => {
      await initctx(ctx)
      const { error } = await runCommand([
        'add-track',
        simpleBedGz,
        '--load',
        'copy',
        '--config',
        value,
      ])
      expect(error?.message).toContain('--config must be a JSON object')
      expect(exists(ctxDir(ctx, 'volvox.bed.gz'))).toBe(false)
    })
  },
)

test('--config merges a nested adapter key into the generated adapter', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleBedGz,
      '--load',
      'copy',
      '--config',
      '{"adapter":{"geneHeuristic":{"enabled":false}}}',
    ])

    const { adapter } = readConf(ctx).tracks[0]
    expect(adapter).toEqual({
      type: 'BedTabixAdapter',
      bedGzLocation: { uri: 'volvox.bed.gz', locationType: 'UriLocation' },
      index: {
        indexType: 'TBI',
        location: { uri: 'volvox.bed.gz.tbi', locationType: 'UriLocation' },
      },
      geneHeuristic: { enabled: false },
    })
  })
})

test('--config replaces an array and merges displayDefaults key by key', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleBedGz,
      '--load',
      'copy',
      '--assemblyNames',
      'a,b',
      '--config',
      '{"assemblyNames":["c"],"displayDefaults":{"encoding":{"color":{"field":"name"}},"height":50}}',
      '--displayDefaults',
      '{"tooltip":"jexl:feature.name"}',
      '--height',
      '200',
    ])

    const track = readConf(ctx).tracks[0]
    expect(track.assemblyNames).toEqual(['c'])
    expect(track.displayDefaults).toEqual({
      encoding: { color: { field: 'name' } },
      tooltip: 'jexl:feature.name',
      height: 200,
    })
  })
})

test('--color, --height, and --displayDefaults merge into displayDefaults', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleGff,
      '--load',
      'copy',
      '--color',
      'jexl:feature.strand==1?"blue":"red"',
      '--height',
      '200',
      '--displayDefaults',
      '{"tooltip":"jexl:feature.name","encoding":{"color":{"value":"green"}}}',
    ])

    // typed --color wins over the color in --displayDefaults, --height parses to
    // a number, and the unrelated tooltip is preserved
    expect(readConf(ctx).tracks[0].displayDefaults).toEqual({
      tooltip: 'jexl:feature.name',
      encoding: { color: { value: 'jexl:feature.strand==1?"blue":"red"' } },
      height: 200,
    })
  })
})

// An alignments display's `encoding.color.value` is the constant read fill, so
// --color means the same thing on a BAM as on a GFF.
test('--color on an alignments track paints every read', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--color',
      'red',
    ])

    expect(readConf(ctx).tracks[0].displayDefaults).toEqual({
      encoding: { color: { value: 'red' } },
    })
  })
})

test('an unknown --displayDefaults key is refused', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    const { error } = await runCommand([
      'add-track',
      simpleGff,
      '--load',
      'copy',
      '--displayDefaults',
      '{"heigth":300}',
    ])

    expect(error?.message).toContain('did you mean "height"')
  })
})

// the manifest carries only the core plugins' types, so a plugin's track type
// has no accepted set to check against and everything passes
test('a plugin track type accepts any displayDefaults key', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleGff,
      '--load',
      'copy',
      '--trackType',
      'CustomTrackType',
      '--color',
      'red',
    ])

    expect(readConf(ctx).tracks[0].displayDefaults).toEqual({
      encoding: { color: { value: 'red' } },
    })
  })
})

test('--multiwig from a comma-separated list of URLs', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      '--multiwig',
      'https://example.com/a.bw,https://example.com/b.bw',
      '--name',
      'Coverage',
    ])

    const track = readConf(ctx).tracks[0]
    expect(track.type).toBe('MultiQuantitativeTrack')
    expect(track.trackId).toBe('multiwiggle')
    expect(track.name).toBe('Coverage')
    expect(track.adapter).toEqual({
      type: 'MultiWiggleAdapter',
      subadapters: [
        {
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/a.bw',
            locationType: 'UriLocation',
          },
        },
        {
          type: 'BigWigAdapter',
          bigWigLocation: {
            uri: 'https://example.com/b.bw',
            locationType: 'UriLocation',
          },
        },
      ],
    })
  })
})

test('--multiwig from a .json sources file passes subadapter objects through', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const sources = [
      {
        type: 'BigWigAdapter',
        name: 'sample1',
        color: '#f00',
        bigWigLocation: { uri: 'https://example.com/1.bw' },
      },
      {
        type: 'BigWigAdapter',
        name: 'sample2',
        color: '#00f',
        bigWigLocation: { uri: 'https://example.com/2.bw' },
      },
    ]
    await writeFile(ctxDir(ctx, 'sources.json'), JSON.stringify(sources))

    await runCommand(['add-track', '--multiwig', 'sources.json'])

    const track = readConf(ctx).tracks[0]
    expect(track.trackId).toBe('sources')
    expect(track.adapter).toEqual({
      type: 'MultiWiggleAdapter',
      subadapters: sources,
    })
  })
})

test('--multiwig copies local BigWigs and rewrites their locations', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeFile(ctxDir(ctx, 'a.bw'), 'a')
    await writeFile(ctxDir(ctx, 'b.bw'), 'b')

    await runCommand([
      'add-track',
      '--multiwig',
      'a.bw,b.bw',
      '--load',
      'copy',
      '--trackId',
      'multi',
      '--subDir',
      'bw',
    ])

    expect(exists(ctxDir(ctx, 'bw/a.bw'))).toBe(true)
    expect(exists(ctxDir(ctx, 'bw/b.bw'))).toBe(true)
    expect(readConf(ctx).tracks[0].adapter.subadapters).toEqual([
      {
        type: 'BigWigAdapter',
        bigWigLocation: { uri: 'bw/a.bw', locationType: 'UriLocation' },
      },
      {
        type: 'BigWigAdapter',
        bigWigLocation: { uri: 'bw/b.bw', locationType: 'UriLocation' },
      },
    ])
  })
})

test('--multiwig builds explicit bigWigLocation objects so relative local paths resolve', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    fs.mkdirSync(ctxDir(ctx, 'raw'))
    await writeFile(ctxDir(ctx, 'raw/a.bw'), 'a')
    await writeFile(ctxDir(ctx, 'sources.json'), JSON.stringify(['raw/a.bw']))

    await runCommand([
      'add-track',
      '--multiwig',
      'sources.json',
      '--load',
      'copy',
    ])

    // the relative source becomes a config-relative bigWigLocation object (not a
    // bare `bigWigs` string, which would not baseUri-resolve), and the file is
    // copied beside the config
    expect(exists(ctxDir(ctx, 'a.bw'))).toBe(true)
    expect(readConf(ctx).tracks[0].adapter.subadapters).toEqual([
      {
        type: 'BigWigAdapter',
        bigWigLocation: { uri: 'a.bw', locationType: 'UriLocation' },
      },
    ])
  })
})

test('--multiwig with local files but no --load fails', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeFile(ctxDir(ctx, 'a.bw'), 'a')
    const { error } = await runCommand(['add-track', '--multiwig', 'a.bw'])
    expect(error?.message).toContain('The --load flag should be used')
  })
})

test('--multiwig alongside a positional track fails', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--multiwig',
      'https://example.com/a.bw',
    ])
    expect(error?.message).toMatchInlineSnapshot(
      `"Error: Pass either a positional track file or --multiwig, not both"`,
    )
  })
})

test('adds bam track from a url', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand(['add-track', 'https://mysite.com/data/simple.bam'])

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('fails multiple assemblies exist but no assemblyNames passed', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-assembly',
      path.join(base, 'simple.2bit'),
      '--load',
      'copy',
    ])
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
    ])

    expect(error?.message).toMatchSnapshot()
  })
})

test('adds track to a config with multiple assemblies', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-assembly',
      path.join(base, 'simple.2bit'),
      '--load',
      'copy',
    ])
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--assemblyNames',
      'testAssembly',
    ])

    expect(error).toBe(undefined)
  })
})

test('adds plaintext gff', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand(['add-track', simpleGff, '--load', 'copy'])
    expect(exists(ctxDir(ctx, 'volvox.sort.gff3'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds plaintext vcf', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand(['add-track', simpleVcf, '--load', 'copy'])
    expect(exists(ctxDir(ctx, 'volvox.filtered.vcf'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds plaintext gtf', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', simpleGtf, '--load', 'copy'])
    expect(exists(ctxDir(ctx, 'volvox.sorted.gtf'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds plaintext bed', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', simpleBed, '--load', 'copy'])

    expect(exists(ctxDir(ctx, 'volvox.bed'))).toBeTruthy()

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds plaintext bedpe', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', simpleBedpe, '--load', 'copy'])

    expect(exists(ctxDir(ctx, 'volvox.bedpe'))).toBeTruthy()

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds tabix gff with tbi', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand(['add-track', simpleGffGz, '--load', 'copy'])

    expect(exists(ctxDir(ctx, 'volvox.sort.gff3.gz'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'volvox.sort.gff3.gz.tbi'))).toBeTruthy()

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds tabix gff with csi', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleGffGz,
      '--load',
      'copy',
      '--indexFile',
      `${simpleGffGz}.csi`,
    ])

    expect(exists(ctxDir(ctx, 'volvox.sort.gff3.gz'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'volvox.sort.gff3.gz.csi'))).toBeTruthy()

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds paf.gz file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simplePafGz,
      '--assemblyNames',
      'volvox_random_inv,volvox',
      '--load',
      'copy',
    ])
    expect(exists(ctxDir(ctx, 'volvox_inv_indels.paf.gz'))).toBeTruthy()

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds paf file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simplePaf,
      '--assemblyNames',
      'volvox_random_inv,volvox',
      '--load',
      'copy',
    ])

    expect(exists(ctxDir(ctx, 'volvox_inv_indels.paf'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds delta file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      simpleDelta,
      '--assemblyNames',
      'volvox_random_inv,volvox',
      '--load',
      'copy',
    ])

    expect(exists(ctxDir(ctx, 'volvox_inv_indels.delta'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds mashmap file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      simpleOut,
      '--assemblyNames',
      'volvox_random_inv,volvox',
      '--load',
      'copy',
    ])

    expect(exists(ctxDir(ctx, 'volvox_inv_indels.out'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds mcscan simple anchors file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleMcScanSimple,
      '--assemblyNames',
      'volvox_random_inv,volvox',
      '--bed1',
      simpleMcScanGrape,
      '--bed2',
      simpleMcScanPeach,
      '--load',
      'copy',
    ])
    expect(exists(ctxDir(ctx, 'volvox_inv_indels.anchors.simple'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'grape.bed'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'peach.bed'))).toBeTruthy()

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds mcscan anchors file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleMcScan,
      '--assemblyNames',
      'volvox_random_inv,volvox',
      '--bed1',
      simpleMcScanGrape,
      '--bed2',
      simpleMcScanPeach,
      '--load',
      'copy',
    ])
    expect(exists(ctxDir(ctx, 'volvox_inv_indels.anchors'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'grape.bed'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'peach.bed'))).toBeTruthy()

    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds chain file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)

    await runCommand([
      'add-track',
      simpleChain,
      '--assemblyNames',
      'volvox_random_inv,volvox',
      '--load',
      'copy',
    ])
    expect(exists(ctxDir(ctx, 'volvox_inv_indels.chain'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('fails with invalid --load value', async () => {
  const { error } = await runCommand([
    'add-track',
    simpleBam,
    '--load',
    'badvalue',
  ])
  expect(error?.message).toMatchSnapshot()
})

test('adds bam track with --force flag (overwrite)', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', '/path/to/simple.bam', '--load', 'inPlace'])
    const { error } = await runCommand([
      'add-track',
      '/path/to/simple.bam',
      '--load',
      'inPlace',
      '--force',
    ])
    expect(error).toBe(undefined)
    // config should have exactly one track (overwritten, not duplicated)
    expect(readConf(ctx).tracks.length).toBe(1)
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bam track with --load move', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const srcDir = ctxDir(ctx, 'source')
    fs.mkdirSync(srcDir)
    await copyFile(simpleBam, path.join(srcDir, 'simple.bam'))
    await copyFile(simpleBai, path.join(srcDir, 'simple.bam.bai'))
    await runCommand([
      'add-track',
      path.join(srcDir, 'simple.bam'),
      '--load',
      'move',
    ])
    expect(exists(ctxDir(ctx, 'simple.bam'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'simple.bam.bai'))).toBeTruthy()
    expect(exists(path.join(srcDir, 'simple.bam'))).toBeFalsy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds indexed fasta track', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', simpleFasta, '--load', 'copy'])
    expect(exists(ctxDir(ctx, 'simple.fasta'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'simple.fasta.fai'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('adds bgzip fasta track', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', simpleFastaGz, '--load', 'copy'])
    expect(exists(ctxDir(ctx, 'simple.fasta.gz'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'simple.fasta.gz.fai'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'simple.fasta.gz.gzi'))).toBeTruthy()
    expect(readConf(ctx).tracks).toMatchSnapshot()
  })
})

test('uses default BedTabixAdapter for bed.gz file', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      simpleBedGz,
      '--load',
      'copy',
    ])
    if (error) {
      throw error
    }
    const conf = readConf(ctx)
    const track = conf.tracks?.[0]
    expect(track?.adapter?.type).toBe('BedTabixAdapter')
  })
})

test('can override adapter type with --adapterType BedAdapter', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      simpleBedGz,
      '--load',
      'copy',
      '--adapterType',
      'BedAdapter',
    ])
    if (error) {
      throw error
    }
    const track = readConf(ctx).tracks[0]
    expect(track.adapter.type).toBe('BedAdapter')
    expect(track.adapter.bedLocation).toBeDefined()
    // BedAdapter is a single-file adapter, so the .tbi that the .bed.gz
    // extension would normally imply must not be copied (would be an orphan,
    // and a hard error if it did not exist alongside the data file)
    expect(exists(ctxDir(ctx, 'volvox.bed.gz'))).toBeTruthy()
    expect(exists(ctxDir(ctx, 'volvox.bed.gz.tbi'))).toBeFalsy()
  })
})

test("a plugin's adapter on an unknown extension copies the file and says it is unnamed", async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    fs.writeFileSync(ctxDir(ctx, 'thing.foo'), 'x')
    fs.mkdirSync(ctxDir(ctx, 'out'))
    fs.copyFileSync(ctxDir(ctx, 'config.json'), ctxDir(ctx, 'out/config.json'))
    const add = (...args: string[]) =>
      runCommand([
        'add-track',
        'thing.foo',
        '--load',
        'copy',
        '--adapterType',
        'MyAdapter',
        '--out',
        'out',
        ...args,
      ])
    const { error, warnings } = await add()
    expect(error).toBeUndefined()
    expect(warnings).toContain('MyAdapter is written with no file')
    expect(exists(ctxDir(ctx, 'out/thing.foo'))).toBeTruthy()
    const named = await add(
      '--force',
      '--config',
      '{"adapter":{"fooLocation":{"uri":"thing.foo"}}}',
    )
    expect(named.error).toBeUndefined()
    expect(named.warnings).not.toContain('written with no file')
  })
})

test('refuses an --indexFile the adapter does not read', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      'https://example.com/calls.vcf',
      '--indexFile',
      'https://example.com/calls.vcf.tbi',
    ])
    expect(error?.message).toContain('applies to nothing')
  })
})

test('a multi-genome PAF takes its assembly list onto PAFAdapter', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      simplePaf,
      '--load',
      'copy',
      '--assemblyNames',
      'grape,peach,cacao',
    ])
    if (error) {
      throw error
    }
    const track = readConf(ctx).tracks[0]
    expect(track.type).toBe('SyntenyTrack')
    expect(track.adapter.type).toBe('PAFAdapter')
    expect(track.adapter.assemblyNames).toEqual(['grape', 'peach', 'cacao'])
    expect(track.adapter.pafLocation).toBeDefined()
  })
})

// v4 named the indexed PAF adapter PairwiseIndexedPAFAdapter, and its
// tutorials pass that name
test('an --adapterType alias is written as the adapter it names', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      'https://example.com/aln.pif.gz',
      '--adapterType',
      'PairwiseIndexedPAFAdapter',
      '--assemblyNames',
      'grape,peach',
    ])
    if (error) {
      throw error
    }
    const track = readConf(ctx).tracks[0]
    expect(track.type).toBe('SyntenyTrack')
    expect(track.adapter).toMatchObject({
      type: 'PIFAdapter',
      pifGzLocation: { uri: 'https://example.com/aln.pif.gz' },
      assemblyNames: ['grape', 'peach'],
    })
  })
})

test('warns (does not throw) when an assemblyName is not in the config', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error, warnings } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--assemblyNames',
      'notARealAssembly',
    ])
    expect(error).toBeUndefined()
    expect(readConf(ctx).tracks).toHaveLength(1)
    expect(warnings).toContain('notARealAssembly')
  })
})

// --load copy on a file that already sits beside config.json used to unlink the
// destination first, which is the same file as the source, so the data file was
// deleted and the copy then failed with ENOENT
test('--load copy --force keeps a data file already in the config dir', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeFile(ctxDir(ctx, 'simple.bam'), 'bamcontents')
    await writeFile(ctxDir(ctx, 'simple.bam.bai'), 'baicontents')

    const { error } = await runCommand([
      'add-track',
      'simple.bam',
      '--load',
      'copy',
      '--force',
    ])

    expect(error).toBeUndefined()
    expect(fs.readFileSync(ctxDir(ctx, 'simple.bam'), 'utf8')).toBe(
      'bamcontents',
    )
    expect(fs.readFileSync(ctxDir(ctx, 'simple.bam.bai'), 'utf8')).toBe(
      'baicontents',
    )
    expect(readConf(ctx).tracks).toHaveLength(1)
  })
})

test('--load copy still fails when the source file does not exist', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      'notThere.bam',
      '--load',
      'copy',
    ])
    expect(error?.message).toBe('Error: Missing notThere.bam')
    expect(readConf(ctx).tracks).toHaveLength(0)
  })
})

test('--load copy names the tool for a missing index, before copying', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await mkdir(ctxDir(ctx, 'src'))
    await writeFile(ctxDir(ctx, 'src/reads.bam'), 'bamcontents')
    const { error } = await runCommand([
      'add-track',
      path.join('src', 'reads.bam'),
      '--load',
      'copy',
    ])
    expect(error?.message).toBe(
      `Error: Missing ${path.join('src', 'reads.bam.bai')} (samtools index writes it)`,
    )
    expect(fs.existsSync(ctxDir(ctx, 'reads.bam'))).toBe(false)
    expect(readConf(ctx).tracks).toHaveLength(0)
  })
})

test('--load inPlace names the files by their path from another --out folder', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    fs.mkdirSync('jb')
    fs.mkdirSync('data')
    fs.renameSync('config.json', path.join('jb', 'config.json'))
    fs.copyFileSync(simpleBam, path.join('data', 'simple.bam'))
    const { error } = await runCommand([
      'add-track',
      path.join('data', 'simple.bam'),
      '--load',
      'inPlace',
      '--out',
      'jb',
    ])
    expect(error).toBeUndefined()
    const { adapter } = readConf(ctx, 'jb').tracks[0]
    expect(adapter.bamLocation.uri).toBe('../data/simple.bam')
    expect(adapter.index.location.uri).toBe('../data/simple.bam.bai')
  })
})

test('--load inPlace keeps a path that already resolves from --out', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    fs.mkdirSync('jb')
    fs.renameSync('config.json', path.join('jb', 'config.json'))
    fs.copyFileSync(simpleBam, path.join('jb', 'simple.bam'))
    await runCommand([
      'add-track',
      'simple.bam',
      '--load',
      'inPlace',
      '--out',
      'jb',
    ])
    expect(readConf(ctx, 'jb').tracks[0].adapter.bamLocation.uri).toBe(
      'simple.bam',
    )
  })
})

test('--load inPlace accepts a missing index', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      'notYetStaged.vcf.gz',
      '--load',
      'inPlace',
    ])
    expect(error).toBeUndefined()
    expect(readConf(ctx).tracks[0].adapter.index.location.uri).toBe(
      'notYetStaged.vcf.gz.tbi',
    )
  })
})

test('does not warn when the assemblyName matches the config', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { warnings } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--assemblyNames',
      'testAssembly',
    ])
    expect(warnings).toBe('')
  })
})

// resolveConfigPath used to stat the --out path and let a bare ENOENT escape,
// which hid the message that says which config.json was looked for
test('reports the missing config when --out names a nonexistent directory', async () => {
  await runInTmpDir(async () => {
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--load',
      'copy',
      '--out',
      'not/a/real/dir',
    ])
    expect(error?.message).toContain('No JBrowse config found at')
    expect(error?.message).toContain(path.join('not', 'a', 'real', 'dir'))
  })
})

test('--force keeps the only copy when the install dir is reached through a symlink', async () => {
  await runInTmpDir(async ctx => {
    await mkdir(ctxDir(ctx, 'jb2'))
    await copyFile(testConfig, ctxDir(ctx, 'jb2/config.json'))
    await writeFile(ctxDir(ctx, 'jb2/simple.bam'), 'bamcontents')
    await writeFile(ctxDir(ctx, 'jb2/simple.bam.bai'), 'baicontents')
    fs.symlinkSync(ctxDir(ctx, 'jb2'), ctxDir(ctx, 'link'))

    const { error } = await runCommand([
      'add-track',
      'jb2/simple.bam',
      '--load',
      'copy',
      '--force',
      '--out',
      'link',
    ])

    expect(error).toBeUndefined()
    expect(fs.readFileSync(ctxDir(ctx, 'jb2/simple.bam'), 'utf8')).toBe(
      'bamcontents',
    )
  })
})

test('--force keeps the only copy when the source is a symlink to it', async () => {
  await runInTmpDir(async ctx => {
    await mkdir(ctxDir(ctx, 'jb2'))
    await copyFile(testConfig, ctxDir(ctx, 'jb2/config.json'))
    for (const name of ['simple.bam', 'simple.bam.bai']) {
      await writeFile(ctxDir(ctx, `jb2/${name}`), 'contents')
      fs.symlinkSync(ctxDir(ctx, `jb2/${name}`), ctxDir(ctx, name))
    }

    const { error } = await runCommand([
      'add-track',
      'simple.bam',
      '--load',
      'copy',
      '--force',
      '--out',
      'jb2',
    ])

    expect(error).toBeUndefined()
    expect(fs.readFileSync(ctxDir(ctx, 'jb2/simple.bam'), 'utf8')).toBe(
      'contents',
    )
  })
})

test('a second track file is an error rather than left out', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      simpleGff,
      '--load',
      'copy',
    ])
    expect(error?.message).toContain(
      `Unexpected extra argument(s): ${simpleGff}`,
    )
    expect(readConf(ctx).tracks).toHaveLength(0)
  })
})

test('a local file takes an index at a URL', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      simpleBam,
      '--indexFile',
      'https://example.com/simple.bam.bai',
      '--load',
      'copy',
    ])
    expect(error).toBeUndefined()
    expect(exists(ctxDir(ctx, 'simple.bam'))).toBe(true)
    expect(readConf(ctx).tracks[0].adapter.index.location.uri).toBe(
      'https://example.com/simple.bam.bai',
    )
  })
})

test('a URL track keeps the path of a local index', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand([
      'add-track',
      'https://example.com/simple.bam',
      '--indexFile',
      'indexes/simple.bam.bai',
    ])
    expect(readConf(ctx).tracks[0].adapter.index.location.uri).toBe(
      'indexes/simple.bam.bai',
    )
  })
})

test('--load copies a local index beside a URL track', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    const { error } = await runCommand([
      'add-track',
      'https://example.com/simple.bam',
      '--indexFile',
      simpleBai,
      '--load',
      'copy',
    ])
    expect(error).toBeUndefined()
    const { adapter } = readConf(ctx).tracks[0]
    expect(adapter.bamLocation.uri).toBe('https://example.com/simple.bam')
    expect(adapter.index.location.uri).toBe('simple.bai')
    expect(exists(ctxDir(ctx, 'simple.bai'))).toBe(true)
  })
})

test('a URL query names neither the track nor its index', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await runCommand(['add-track', 'https://example.com/simple.bam?t=a.b/c'])
    const [track] = readConf(ctx).tracks
    expect(track.trackId).toBe('simple')
    expect(track.adapter.bamLocation.uri).toBe(
      'https://example.com/simple.bam?t=a.b/c',
    )
    expect(track.adapter.index.location.uri).toBe(
      'https://example.com/simple.bam.bai?t=a.b/c',
    )
  })
})

test.each(['tall', '', '0', '-5', 'Infinity'])(
  '--height %j is refused',
  async height => {
    await runInTmpDir(async ctx => {
      await initctx(ctx)
      const { error } = await runCommand([
        'add-track',
        simpleBam,
        '--load',
        'copy',
        `--height=${height}`,
      ])
      expect(error?.message).toContain('--height must be a number of pixels')
    })
  },
)

test.each(['copy', 'symlink', 'move'])(
  '--load %s --force keeps the data behind a chain of links through the install dir',
  async mode => {
    await runInTmpDir(async ctx => {
      await initctx(ctx)
      await mkdir(ctxDir(ctx, 'data'))
      await mkdir(ctxDir(ctx, 'other'))
      await writeFile(ctxDir(ctx, 'data/x.bw'), 'contents')
      fs.symlinkSync(ctxDir(ctx, 'data/x.bw'), ctxDir(ctx, 'x.bw'))
      fs.symlinkSync(ctxDir(ctx, 'x.bw'), ctxDir(ctx, 'other/x.bw'))
      const { error } = await runCommand([
        'add-track',
        'other/x.bw',
        '--load',
        mode,
        '--force',
      ])
      expect(error).toBeUndefined()
      expect(fs.readFileSync(ctxDir(ctx, 'x.bw'), 'utf8')).toBe('contents')
    })
  },
)

test('a --force copy that fails leaves the file already in place', async () => {
  await runInTmpDir(async ctx => {
    await initctx(ctx)
    await writeFile(ctxDir(ctx, 'x.bw'), 'old')
    // a directory exists and cannot be copied as a file
    await mkdir(ctxDir(ctx, 'data/x.bw'), { recursive: true })
    const { error } = await runCommand([
      'add-track',
      'data/x.bw',
      '--load',
      'copy',
      '--force',
    ])
    expect(error).toBeDefined()
    expect(fs.readFileSync(ctxDir(ctx, 'x.bw'), 'utf8')).toBe('old')
    expect(exists(ctxDir(ctx, 'x.bw.part'))).toBe(false)
  })
})
