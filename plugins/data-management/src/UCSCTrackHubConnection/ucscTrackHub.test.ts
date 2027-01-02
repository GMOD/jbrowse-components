import { GenomesFile, TrackDbFile } from '@gmod/ucsc-hub'
import PluginManager from '@jbrowse/core/PluginManager'

import { generateAssembly } from './generateAssembly.ts'
import { generateTracks, subGroupMetadata } from './ucscTrackHub.ts'
import { hubBaseUrl, parseWithIncludes } from './util.ts'

import type { HubLocation } from './util.ts'

function local(localPath: string): HubLocation {
  return { localPath, locationType: 'LocalPathLocation' }
}
function uri(s: string): HubLocation {
  return { uri: s, locationType: 'UriLocation' }
}

const trackDb = new TrackDbFile(`track volvoxBam
type bam
shortLabel BAM
longLabel BAM alignments
bigDataUrl tiny.bam
`)

test('generateTracks resolves bigDataUrl + index against a local trackDb', () => {
  const tracks = generateTracks({
    trackDb,
    trackDbLoc: local('/home/u/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).toMatchObject({
    adapter: {
      type: 'BamAdapter',
      bamLocation: {
        localPath: '/home/u/volvox/tiny.bam',
        locationType: 'LocalPathLocation',
      },
      index: {
        location: {
          localPath: '/home/u/volvox/tiny.bam.bai',
          locationType: 'LocalPathLocation',
        },
      },
    },
  })
})

test('generateTracks names the index of a signed URL before its query', () => {
  const tracks = generateTracks({
    trackDb: new TrackDbFile(`track signedBam
type bam
shortLabel BAM
longLabel BAM alignments
bigDataUrl https://x.org/tiny.bam?sig=a
`),
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).toMatchObject({
    adapter: {
      index: { location: { uri: 'https://x.org/tiny.bam.bai?sig=a' } },
    },
  })
})

test('generateTracks loads a signed CRAM listed as type bam as a CRAM', () => {
  const tracks = generateTracks({
    trackDb: new TrackDbFile(`track signedCram
type bam
shortLabel CRAM
longLabel CRAM alignments
bigDataUrl https://x.org/r.cram?sig=abc
`),
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).toMatchObject({
    adapter: {
      type: 'CramAdapter',
      craiLocation: { uri: 'https://x.org/r.cram.crai?sig=abc' },
    },
  })
})

test('generateTracks derives category from ancestor container shortLabels', () => {
  // a superTrack container whose child sets no `group`: the folder name must
  // come from the parent shortLabel, not be dropped
  const compositeDb = new TrackDbFile(`track testgroup
superTrack on
shortLabel Test group
longLabel A grouping of alignment tracks

track volvoxBam
parent testgroup
type bam
shortLabel BAM
longLabel BAM alignments
bigDataUrl tiny.bam
`)
  const tracks = generateTracks({
    trackDb: compositeDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  // the container stanza itself is not emitted as a track
  expect(tracks).toHaveLength(1)
  expect(tracks[0]!.category).toEqual(['Test group'])
})

test('generateTracks inherits type from a composite parent named with a visibility suffix', () => {
  // a composite child commonly omits `type` and inherits it from the parent,
  // and `parent` carries a `on`/`off` visibility suffix. The parent lookup must
  // strip that suffix or the child falls through to an unknown track type.
  const compositeDb = new TrackDbFile(`track mycomposite
compositeTrack on
type bigBed
shortLabel Composite
longLabel A composite of bigBed subtracks

track child1
parent mycomposite on
shortLabel Child 1
longLabel A child bigBed
bigDataUrl child1.bb
`)
  const tracks = generateTracks({
    trackDb: compositeDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks).toHaveLength(1)
  expect(tracks[0]).toMatchObject({
    type: 'FeatureTrack',
    adapter: {
      type: 'BigBedAdapter',
      bigBedLocation: {
        uri: 'https://x.org/volvox/child1.bb',
        locationType: 'UriLocation',
      },
    },
  })
})

test('generateTracks inherits type across a composite -> view -> track chain', () => {
  // UCSC multiView composites nest a `view` stanza between the composite and
  // its leaves. The leaf's type lives two levels up on the composite, so
  // single-level parent lookup would miss it and fall through to unknown.
  const multiViewDb = new TrackDbFile(`track mycomposite
compositeTrack on
type bigWig
shortLabel Composite
longLabel A multiView composite

track mycomposite_signal
view Signal
parent mycomposite
shortLabel Signal view

track child1
parent mycomposite_signal on
shortLabel Child 1
longLabel A child bigWig
bigDataUrl child1.bw
`)
  const tracks = generateTracks({
    trackDb: multiViewDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks).toHaveLength(1)
  expect(tracks[0]).toMatchObject({
    type: 'QuantitativeTrack',
    adapter: { type: 'BigWigAdapter' },
    category: ['Composite', 'Signal view'],
  })
})

test('generateTracks keeps a data track that sets view, as ENCODE integrative hub tracks do', () => {
  const viewedDb = new TrackDbFile(`track ccres
compositeTrack on
shortLabel cCREs
longLabel cCREs by biosample
type bigBed 9+

track ccres_k562
parent ccres off
view ENCFF246FJL
shortLabel K562 cCREs
longLabel cCREs active in K562
type bigBed 9+
bigDataUrl k562.bigBed
`)
  const tracks = generateTracks({
    trackDb: viewedDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks).toHaveLength(1)
  expect(tracks[0]).toMatchObject({
    name: 'K562 cCREs',
    category: ['cCREs'],
    adapter: { type: 'BigBedAdapter' },
  })
})

test('generateTracks keeps remote locations remote', () => {
  const tracks = generateTracks({
    trackDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).toMatchObject({
    adapter: {
      bamLocation: {
        uri: 'https://x.org/volvox/tiny.bam',
        locationType: 'UriLocation',
      },
    },
  })
})

test('generateTracks aggregates bigGenePred transcripts on the UCSC label field', () => {
  // GenArk ncbiRefSeq autoSql makes geneName2 (BigBedAdapter's default
  // aggregateField) the transcript accession, so the adapter default gives one
  // isoform per gene. defaultLabelFields names the real gene column.
  const geneDb = new TrackDbFile(`track ncbiRefSeq
type bigGenePred
shortLabel RefSeq All
longLabel NCBI RefSeq genes
bigDataUrl refSeq.bb
labelFields name2,geneName,geneName2
defaultLabelFields name2
`)
  const tracks = generateTracks({
    trackDb: geneDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).toMatchObject({
    adapter: { type: 'BigBedAdapter', aggregateField: 'name2' },
  })
})

// GenArk's gene tracks ship both; searching them needs no index of our own
test('generateTracks searches a track by its searchIndex and searchTrix', () => {
  const geneDb = new TrackDbFile(`track ncbiRefSeq
type bigGenePred
shortLabel RefSeq All
longLabel NCBI RefSeq genes
bigDataUrl bbi/refSeq.bb
searchIndex name
searchTrix ixIxx/refSeq.ix
`)
  const [track] = generateTracks({
    trackDb: geneDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(track).toMatchObject({
    textSearch: {
      adapter: {
        type: 'BigBedTextSearchAdapter',
        bigBedLocation: uri('https://x.org/volvox/bbi/refSeq.bb'),
        ixLocation: uri('https://x.org/volvox/ixIxx/refSeq.ix'),
        ixxLocation: uri('https://x.org/volvox/ixIxx/refSeq.ixx'),
      },
    },
  })
})

// the id a session saved and a search hit names must agree, so it is the one
// the track had before the connection searched it
test('generateTracks keeps a searched track the id it had unsearched', () => {
  const [track] = generateTracks({
    trackDb: new TrackDbFile(`track ncbiRefSeq
type bigGenePred
shortLabel RefSeq All
longLabel NCBI RefSeq genes
bigDataUrl bbi/refSeq.bb
searchIndex name
searchTrix ixIxx/refSeq.ix
`),
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(track?.trackId).toBe('ucsc-trackhub--1902820995')
})

test('generateTracks searches a searchIndex without a searchTrix exactly', () => {
  const geneDb = new TrackDbFile(`track genes
type bigGenePred
shortLabel Genes
longLabel Genes
bigDataUrl genes.bb
searchIndex name
`)
  const [track] = generateTracks({
    trackDb: geneDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(track).toMatchObject({
    textSearch: {
      adapter: {
        type: 'BigBedTextSearchAdapter',
        bigBedLocation: uri('https://x.org/volvox/genes.bb'),
      },
    },
  })
  expect(track).not.toHaveProperty('textSearch.adapter.ixLocation')
})

// GenArk's GCF hubs declare searchIndex on the assembly's sequence names, a
// handful of RefSeq subsets and variant tracks alike
test('generateTracks searches only the first gene track declaring searchIndex', () => {
  const hubDb = new TrackDbFile(`track assembly
type bigBed 6
shortLabel Assembly
bigDataUrl bbi/assembly.bb
searchIndex name

track refSeqComposite
compositeTrack on
type bigGenePred
shortLabel RefSeq

track ncbiRefSeq
parent refSeqComposite
shortLabel RefSeq All
bigDataUrl bbi/ncbiRefSeq.bb
searchIndex name
searchTrix ixIxx/ncbiRefSeq.ix

track ncbiRefSeqCurated
parent refSeqComposite
shortLabel RefSeq Curated
bigDataUrl bbi/ncbiRefSeqCurated.bb
searchIndex name
searchTrix ixIxx/ncbiRefSeqCurated.ix

track evaSnp
type bigBed 9 +
shortLabel Variants
bigDataUrl bbi/evaSnp.bb
searchIndex name
`)
  const searched = generateTracks({
    trackDb: hubDb,
    trackDbLoc: uri('https://x.org/volvox/hub.txt'),
    assemblyName: 'volvox',
  })
    .filter(t => 'textSearch' in t)
    .map(t => t.name)
  expect(searched).toEqual(['RefSeq All'])
})

test('generateTracks leaves a track without searchIndex unsearched', () => {
  const [track] = generateTracks({
    trackDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(track).not.toHaveProperty('textSearch')
})

test('generateTracks falls back to the first labelFields entry', () => {
  const geneDb = new TrackDbFile(`track ncbiRefSeq
type bigGenePred
shortLabel RefSeq All
longLabel NCBI RefSeq genes
bigDataUrl refSeq.bb
labelFields geneName,name2
`)
  const tracks = generateTracks({
    trackDb: geneDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).toMatchObject({
    adapter: { aggregateField: 'geneName' },
  })
})

test('generateTracks leaves aggregateField unset for plain bigBed', () => {
  const bedDb = new TrackDbFile(`track someBed
type bigBed
shortLabel Some BED
longLabel Some BED features
bigDataUrl some.bb
labelFields name2
`)
  const tracks = generateTracks({
    trackDb: bedDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).not.toHaveProperty('adapter.aggregateField')
})

test('generateTracks disables the gene heuristic on non-gene BED12 tracks', () => {
  const dupsDb = new TrackDbFile(`track hgwdev_tandemDups
type bigBed
shortLabel Tandem Dups
longLabel Tandem duplications
bigDataUrl tandemDups.bb
`)
  const tracks = generateTracks({
    trackDb: dupsDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]).toMatchObject({
    adapter: { geneHeuristic: { enabled: false } },
  })
})

test('generateTracks resolves a track html page against the trackDb subdir', () => {
  // `html` is relative to the trackDb file, which in a multi-genome hub sits in
  // a subdirectory, not next to hub.txt
  const htmlDb = new TrackDbFile(`track volvoxBam
type bam
shortLabel BAM
longLabel BAM alignments
bigDataUrl tiny.bam
html doc/volvoxBam.html
`)
  const tracks = generateTracks({
    trackDb: htmlDb,
    trackDbLoc: uri('https://x.org/volvox/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks[0]!.metadata.ucsc.html).toContain(
    'https://x.org/volvox/doc/volvoxBam.html',
  )
})

const subGroupDb = new TrackDbFile(`track encTfbs
compositeTrack on
type bigWig
shortLabel TFBS
longLabel ENCODE TFBS
subGroup1 view Views Signal=Signal Peaks=Peaks
subGroup2 cell Cell_Line K562=K562 GM12878=GM12878
html encTfbs.html

track encTfbsK562Ctcf
parent encTfbs on
subGroups view=Signal cell=K562
shortLabel K562 CTCF
longLabel K562 CTCF signal
bigDataUrl k562ctcf.bw

track volvoxBam
type bam
shortLabel BAM
longLabel BAM alignments
bigDataUrl tiny.bam
html doc/volvoxBam.html
`)

function subGroupTracks() {
  return generateTracks({
    trackDb: subGroupDb,
    trackDbLoc: uri('https://x.org/hub/hg38/trackDb.txt'),
    assemblyName: 'hg38',
  })
}

test('generateTracks nests the stanza under ucsc and lifts its subgroups to metadata', () => {
  const [ctcf, bam] = subGroupTracks()
  expect(ctcf!.metadata).toEqual({
    Views: 'Signal',
    'Cell Line': 'K562',
    ucsc: {
      track: 'encTfbsK562Ctcf',
      parent: 'encTfbs on',
      subGroups: 'view=Signal cell=K562',
      shortLabel: 'K562 CTCF',
      longLabel: 'K562 CTCF signal',
      bigDataUrl: 'k562ctcf.bw',
      // its composite's page, as UCSC shows for it
      html: expect.stringContaining('encTfbs.html'),
    },
  })
  expect(Object.keys(bam!.metadata)).toEqual(['ucsc'])
})

// the ids earlier builds gave these tracks, when the stanza was spread across
// metadata: a saved session names a hub track by its id
test('generateTracks keeps the track ids saved sessions know', () => {
  expect(subGroupTracks().map(t => t.trackId)).toEqual([
    'ucsc-trackhub--478194101',
    'ucsc-trackhub-77087854',
  ])
})

test('subGroupMetadata labels a subgroup by its definition, or as written', () => {
  expect(
    subGroupMetadata({
      subGroup1: 'cell Cell_Line HeLa_S3=HeLa_S3',
      subGroup2: 'factor Factor',
      subGroups: 'cell=HeLa_S3 factor=CTCF unknown=x',
    }),
  ).toEqual({ 'Cell Line': 'HeLa S3', Factor: 'CTCF' })
  expect(subGroupMetadata({ subGroups: 'cell=K562' })).toEqual({})
  expect(subGroupMetadata({})).toEqual({})
})

const genome = new GenomesFile(`genome volvox
trackDb volvox/trackDb.txt
twoBitPath volvox/volvox.2bit
`).data.volvox!

test('generateAssembly resolves twoBit against a local genomes.txt', () => {
  const asm = generateAssembly(
    genome,
    genome.data.twoBitPath!,
    hubBaseUrl(local('/home/u/genomes.txt')),
  )
  expect(asm.sequence.adapter.twoBitLocation).toEqual({
    localPath: '/home/u/volvox/volvox.2bit',
    locationType: 'LocalPathLocation',
  })
})

test('generateAssembly reads a hub whose aliases are a text file', () => {
  const { data } = new GenomesFile(`genome ricCom1
trackDb ricCom1/trackDb.txt
twoBitPath ricCom1/ricCom1.2bit
chromAlias ricCom1/ricCom1.chromAlias.txt
`)
  expect(
    generateAssembly(
      data.ricCom1!,
      'ricCom1/ricCom1.2bit',
      'https://x.org/hub/genomes.txt',
    ).refNameAliases,
  ).toEqual({
    adapter: {
      type: 'RefNameAliasAdapter',
      location: {
        uri: 'https://x.org/hub/ricCom1/ricCom1.chromAlias.txt',
        locationType: 'UriLocation',
      },
    },
  })
})

// cut from the human GenArk hub, whose composites alone state a group
test('generateTracks gives a subtrack the group and page of its composite', () => {
  const tracks = generateTracks({
    trackDb: new TrackDbFile(`track refSeqComposite
compositeTrack on
shortLabel NCBI RefSeq
longLabel RefSeq gene predictions from NCBI
group genes
type bigBed
html html/GCF_000001405.40_GRCh38.p14.refSeqComposite

        track ncbiRefSeq
        parent refSeqComposite on
        shortLabel RefSeq All
        type bigGenePred
        bigDataUrl bbi/GCF_000001405.40_GRCh38.p14.ncbiRefSeq.bb

track augustus
shortLabel Augustus
group genes
type bigGenePred
bigDataUrl bbi/GCF_000001405.40_GRCh38.p14.augustus.bb
`),
    trackDbLoc: uri('https://x.org/hub.txt'),
    assemblyName: 'GCF_000001405.40',
  })
  expect(tracks.map(t => t.category)).toEqual([
    ['genes', 'NCBI RefSeq'],
    ['genes'],
  ])
  expect(tracks[0]!.metadata.ucsc.html).toContain('refSeqComposite.html')
  // a long label is the one setting UCSC does not inherit
  expect(tracks[0]!.description).toBeUndefined()
})

// the human GenArk hub's own stanza, and the id builds before the `.html` gave it
test('generateTracks fetches a GenArk page as .html and keeps the track id', () => {
  const [track] = generateTracks({
    trackDb: new TrackDbFile(`track gap
longLabel AGP gap
shortLabel Gap (AGP defined)
visibility hide
color 0,0,0
bigDataUrl bbi/GCF_000001405.40_GRCh38.p14.gap.bb
type bigBed 4
group map
html html/GCF_000001405.40_GRCh38.p14.gap
`),
    trackDbLoc: uri('https://x.org/hub/hub.txt'),
    assemblyName: 'GCF_000001405.40',
  })
  expect(track!.metadata.ucsc.html).toContain(
    'href="https://x.org/hub/html/GCF_000001405.40_GRCh38.p14.gap.html"',
  )
  expect(track!.trackId).toBe('ucsc-trackhub--546580791')
})

test('generateTracks aggregates on a label field the composite states', () => {
  const [track] = generateTracks({
    trackDb: new TrackDbFile(`track gencode
compositeTrack on
type bigGenePred
defaultLabelFields geneName

track gencodeBasic
parent gencode on
bigDataUrl basic.bb
`),
    trackDbLoc: uri('https://x.org/trackDb.txt'),
    assemblyName: 'hg38',
  })
  expect(track).toMatchObject({ adapter: { aggregateField: 'geneName' } })
})

test('generateTracks keeps an unsupported track in its folder', () => {
  const tracks = generateTracks({
    trackDb: new TrackDbFile(`track alignments
superTrack on
shortLabel Alignments

track cactus
parent alignments
type halSnake
shortLabel Cactus
bigDataUrl cactus.hal

track trio
parent alignments
type vcfPhasedTrio
shortLabel Trio
bigDataUrl trio.vcf.gz
`),
    trackDbLoc: uri('https://x.org/trackDb.txt'),
    assemblyName: 'hg38',
  })
  expect(tracks).toMatchObject([
    { name: 'Cactus (Unknown)', category: ['Alignments'] },
    {
      name: 'Trio',
      category: ['Alignments'],
      type: 'VariantTrack',
      adapter: { type: 'VcfTabixAdapter' },
    },
  ])
})

// as UCSC's refTSS and ENIGMA hubs name a supertrack
test('generateTracks keeps a track that names its parent with superTrack', () => {
  const tracks = generateTracks({
    trackDb: new TrackDbFile(
      'track folder\nsuperTrack on show\nshortLabel Folder\n\n' +
        'track kid\nsuperTrack folder dense\nshortLabel Kid\ntype bigBed 6\nbigDataUrl kid.bb\n',
    ),
    trackDbLoc: uri('https://x.org/trackDb.txt'),
    assemblyName: 'hg38',
  })
  expect(tracks).toMatchObject([{ name: 'Kid', category: ['Folder'] }])
})

// cut from T2T-CHM13's GenArk hub, with the first chain left to inherit its type
test('a hub that writes subTrack for parent keeps its containers', async () => {
  const { parsed } = await parseWithIncludes(
    `track t2tChainNet
compositeTrack on
shortLabel Human Chain/Net
subGroup1 view Views chain=Chains net=Nets
subGroup2 species Species s000=GCA_021950905.1 s001=GCA_021951015.1
group compGeno
type bigChain

    track t2tChainNetViewchain
    shortLabel  Chains
    view chain
    subTrack t2tChainNet

        track chainGCA_021950905.1
        subTrack t2tChainNetViewchain off
        subGroups view=chain species=s000
        shortLabel HG002 pat Chain
        bigDataUrl bbi/chainGCA_021950905.1.bb
`,
    uri('https://x.org/hub.txt'),
    new PluginManager(),
    text => new TrackDbFile(text),
  )
  const tracks = generateTracks({
    trackDb: parsed,
    trackDbLoc: uri('https://x.org/hub.txt'),
    assemblyName: 'GCA_009914755.4',
  })
  expect(tracks).toHaveLength(1)
  expect(tracks[0]).toMatchObject({
    name: 'HG002 pat Chain',
    category: ['compGeno', 'Human Chain/Net', 'Chains'],
    metadata: { Views: 'Chains', Species: 'GCA 021950905.1' },
    adapter: { type: 'BigBedAdapter' },
  })
})

// each child states its own type: @gmod/ucsc-hub 2.2.0 inherits nothing through
// a tab-separated parent
test('generateTracks reads parent and type settings that hold tabs', () => {
  const tracks = generateTracks({
    trackDb: new TrackDbFile(
      'track folder\nsuperTrack on\nshortLabel Folder\n\n' +
        'track genes\nparent folder\toff\nshortLabel Genes\n' +
        'type bigGenePred\t12\nsearchIndex name\ndefaultLabelFields name2\n' +
        'bigDataUrl genes.bb\n\n' +
        'track signal\nshortLabel Signal\ntype bigWig\t0 10\n' +
        'bigDataUrl signal.bw\n',
    ),
    trackDbLoc: uri('https://x.org/hub/trackDb.txt'),
    assemblyName: 'volvox',
  })
  expect(tracks).toMatchObject([
    {
      category: ['Folder'],
      textSearch: { adapter: {} },
      adapter: { type: 'BigBedAdapter', aggregateField: 'name2' },
    },
    { adapter: { type: 'BigWigAdapter' } },
  ])
})
