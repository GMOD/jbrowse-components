import path from 'node:path'

import { fileNameOf } from '@jbrowse/add-track-core'
import { configManifest } from '@jbrowse/config-validator/configManifest'
import { typeEntry } from '@jbrowse/config-validator/displayDefaultKeys'
import {
  guessTrack,
  guessTrackType,
  makeLocationProtocol,
} from '@jbrowse/launch-args'

import {
  configTargetOptions,
  parseCommand,
  readConfigFile,
  requirePositional,
  resolveConfigPath,
} from '../utils.ts'
import { loadFiles } from './add-track-utils/file-operations.ts'
import { buildMultiWiggle } from './add-track-utils/multiwig.ts'
import {
  addSyntenyAssemblyNames,
  buildTrackConfig,
  mapLocationForFiles,
  mergeDisplayDefaults,
} from './add-track-utils/track-config.ts'
import {
  loadModes,
  parseJsonFlag,
  validateAdapterType,
  validateAssemblies,
  validateLoad,
  warnAdapterWithoutFile,
  warnUnknownAssemblyNames,
} from './add-track-utils/validators.ts'
import { upsertConfigEntry } from './shared/config-operations.ts'

import type { Config } from '../base.ts'
import type { Adapter, Location } from '@jbrowse/launch-args'

const usage = 'jbrowse add-track <track> [options]'

const options = {
  trackType: {
    type: 'string',
    short: 't',
    description: 'Type of track, by default inferred from track file',
  },
  adapterType: {
    type: 'string',
    description: 'Adapter type, by default inferred from track file',
  },
  name: {
    type: 'string',
    short: 'n',
    description:
      'Name of the track. Will be defaulted to the trackId if none specified',
  },
  indexFile: {
    type: 'string',
    description: 'Optional index file for the track',
  },
  description: {
    type: 'string',
    short: 'd',
    description: 'Optional description of the track',
  },
  assemblyNames: {
    type: 'string',
    short: 'a',
    description:
      'Assembly name or names for track as comma separated string. For pairwise synteny tracks the order is query,target (reverse of minimap2/nucmer argument order); for a PAF or PIF with PanSN-prefixed sequence names aligning three or more assemblies, list every one, in any order',
  },
  category: {
    type: 'string',
    description:
      'Optional comma separated string of categories to group tracks',
  },
  config: {
    type: 'string',
    description:
      'Inline JSON of extra track settings. Nested objects merge into the generated track key by key, so {"adapter":{"geneHeuristic":{"enabled":false}}} keeps the adapter type and file locations; arrays and scalars replace',
  },
  color: {
    type: 'string',
    description:
      'Track color: a plain CSS color or a jexl callback. Merged into displayDefaults as encoding.color.value',
  },
  height: {
    type: 'string',
    description: 'Track display height in pixels. Merged into displayDefaults',
  },
  displayDefaults: {
    type: 'string',
    description:
      'Inline JSON merged into the track displayDefaults (labels, encoding, filter, etc.)',
  },
  multiwig: {
    type: 'string',
    description:
      'Build a MultiQuantitativeTrack from several BigWigs (in place of the positional track arg): a comma-separated list of BigWig files/URLs, or a .json file holding an array of BigWig locations or subadapter objects, each with its own name/color',
  },
  ...configTargetOptions,
  subDir: {
    type: 'string',
    description:
      'When using --load a file, output to a subdirectory of the target dir',
  },
  trackId: {
    type: 'string',
    description: 'trackId for the track, by default inferred from filename',
  },
  load: {
    type: 'string',
    short: 'l',
    description:
      'How to manage the track file relative to config.json. Required for local files, omit for URLs',
    choices: loadModes,
  },
  force: {
    type: 'boolean',
    short: 'f',
    description: 'Overwrite existing track and any existing files',
  },
  protocol: {
    type: 'string',
    description: 'Force protocol to a specific value',
  },
  bed1: {
    type: 'string',
    description: 'Used only for mcscan anchors/simpleAnchors types',
  },
  bed2: {
    type: 'string',
    description: 'Used only for mcscan anchors/simpleAnchors types',
  },
} as const

const description = 'Add a track to a JBrowse 2 configuration'

const notes =
  '--load controls how the data file is placed relative to config.json: ' +
  'copy, move, or symlink it into the install directory, or inPlace to ' +
  'reference a pre-staged local file where it already sits, by its path from ' +
  'config.json. Omit --load ' +
  'when every file is a URL. For a local file the matching index is whichever ' +
  'conventional spelling is actually beside it — <file>.bai/.crai/.tbi, a ' +
  '<file>.csi, or the reads.bai form Picard writes beside reads.bam. A URL ' +
  'cannot be checked, so it gets <file>.bai/.tbi; pass --indexFile for ' +
  'anything else.\n\n' +
  '--config takes inline JSON (not a file path) that is merged into the ' +
  'generated track config, so you can set fields the dedicated flags do not ' +
  'cover, e.g. --config \'{"metadata":{"skipTextIndex":true}}\' to exclude ' +
  'the track from jbrowse text-index. Nested objects merge key by key, so ' +
  '--config \'{"adapter":{"geneHeuristic":{"enabled":false}}}\' adds one key to ' +
  'the generated adapter; arrays and scalars replace.\n\n' +
  '--color and --height set the two most common appearance settings without ' +
  'writing JSON. Wrap the value in single quotes and use double quotes inside ' +
  'a jexl callback so nothing needs escaping, e.g. ' +
  '--color \'jexl:feature.strand==1?"blue":"red"\'. --displayDefaults takes ' +
  'inline JSON for any other appearance setting (labels, facet, ' +
  'filter).\n\n' +
  '--multiwig bundles several BigWigs into one MultiQuantitativeTrack, in ' +
  'place of the positional track argument: pass a comma-separated list of ' +
  'BigWig files/URLs, or a .json file with an array of BigWig locations or ' +
  'subadapter objects (each with its own name/color/group). With --load, ' +
  'local list entries are copied like any other track file.\n\n' +
  'For pairwise synteny files (PAF/PIF/Delta/Chain) --assemblyNames is ' +
  'query,target — the reverse of the minimap2/nucmer input order. For a ' +
  'PAF or PIF whose sequence names carry PanSN prefixes (sample#hap#contig) ' +
  'and that aligns three or more assemblies, it is instead every assembly the ' +
  'file covers, in any order.'

const examples = [
  '# copy /path/to/my.bam and /path/to/my.bam.bai to current directory and adds track to config.json',
  '$ jbrowse add-track /path/to/my.bam --load copy',
  '',
  '# copy my.bam and my.bam.bai to /path/to/jb2/bam and adds track entry to /path/to/jb2/config.json',
  '$ jbrowse add-track my.bam --load copy --out /path/to/jb2 --subDir bam',
  '',
  '# same as above, but specify path to bai file. needed for if the bai file does not have the extension .bam.bai',
  '$ jbrowse add-track my.bam --indexFile my.bai --load copy',
  '',
  '# creates symlink for /path/to/my.bam and adds track to config.json',
  '$ jbrowse add-track /path/to/my.bam --load symlink',
  '',
  '# add track from URL to config.json, no --load flag needed',
  '$ jbrowse add-track https://mywebsite.com/my.bam',
  '',
  '# --load inPlace adds a track without doing file operations',
  '$ jbrowse add-track /url/relative/path.bam --load inPlace',
  '',
  '# color a track by strand and set its height (no escaping: single-quote the value, double-quote inside the jexl)',
  `$ jbrowse add-track genes.gff3.gz --load copy --color 'jexl:feature.strand==1?"blue":"red"' --height 200`,
  '',
  '# bundle several BigWigs into one MultiQuantitativeTrack (no positional track arg)',
  '$ jbrowse add-track --multiwig a.bw,b.bw,c.bw --load copy --name "Coverage"',
  '',
  '# ...or from a sources.json with per-row name/color for each BigWig',
  '$ jbrowse add-track --multiwig sources.json --name "CATlas ATAC"',
]

export async function run(args?: string[]) {
  await parseCommand(args, {
    description,
    examples,
    notes,
    usage,
    options,
    run: async ({ flags, positional: location }) => {
      const {
        config,
        force,
        category,
        description: trackDescription,
        load,
        subDir = '',
        target,
        protocol = 'uri',
        out,
        indexFile: index,
        bed1,
        bed2,
        adapterType,
        multiwig,
      } = flags

      if (multiwig && location) {
        throw new Error(
          'Pass either a positional track file or --multiwig, not both',
        )
      }

      const targetConfigPath = await resolveConfigPath(target, out)
      const configDir = path.dirname(targetConfigPath)
      const wrap = makeLocationProtocol(protocol)
      const mapLocation = (p: string) =>
        wrap(
          mapLocationForFiles({
            p,
            load,
            subDir,
            configDir,
            dataFile: location,
          }),
        )

      // build the adapter (and the set of files to load) up front, so the track-arg
      // and load validation runs before we touch the config on disk
      const { adapter, files, trackType, trackId } = multiwig
        ? buildMultiWiggleTrack({
            sources: multiwig,
            mapLocation,
            load,
            trackType: flags.trackType,
            trackId: flags.trackId,
          })
        : buildFileTrack({
            location,
            index,
            bed1,
            bed2,
            adapterType,
            assemblyNames: flags.assemblyNames,
            mapLocation,
            load,
            trackType: flags.trackType,
            trackId: flags.trackId,
          })

      const baseConfigObj = config
        ? parseJsonFlag(config, '--config')
        : undefined
      const displayDefaults = mergeDisplayDefaults({
        configObj: baseConfigObj,
        color: flags.color,
        height: flags.height,
        displayDefaults: flags.displayDefaults,
        trackType,
      })
      const configObj = displayDefaults
        ? { ...baseConfigObj, displayDefaults }
        : baseConfigObj

      const configContents: Config = await readConfigFile(targetConfigPath)
      validateAssemblies(configContents, flags.assemblyNames)

      const name = flags.name || trackId
      const assemblyNames =
        flags.assemblyNames || configContents.assemblies?.[0]?.name || ''
      warnUnknownAssemblyNames(configContents, assemblyNames)

      const trackConfig = buildTrackConfig({
        trackType,
        trackId,
        name,
        assemblyNames,
        category,
        description: trackDescription,
        configObj,
        adapter,
      })
      warnAdapterWithoutFile(trackConfig)

      await upsertConfigEntry({
        config: configContents,
        target: targetConfigPath,
        collection: 'tracks',
        itemsOf: c => c.tracks,
        entry: trackConfig,
        idField: 'trackId',
        itemType: 'track',
        itemName: name,
        force,
        duplicateAdvice:
          'Pass --trackId <id> to add this one under another id, or --force to replace the existing track',
        withFiles: save =>
          loadFiles({
            files,
            destDir: configDir,
            mode: load,
            subDir,
            force,
            save,
          }),
      })
    },
  })
}

// what both track-building paths resolve to: the adapter, the local files to
// load beside the config, and the track's type/id (either derived or overridden)
interface BuiltTrack {
  adapter: Adapter
  files: (string | undefined)[]
  trackType: string
  trackId: string
}

// --multiwig: bundle several BigWigs into one MultiQuantitativeTrack
function buildMultiWiggleTrack({
  sources,
  mapLocation,
  load,
  trackType,
  trackId,
}: {
  sources: string
  mapLocation: (l: string) => Location
  load?: string
  trackType?: string
  trackId?: string
}): BuiltTrack {
  const { adapter, files } = buildMultiWiggle({ sources, mapLocation })
  validateLoad({ load, sources: files })
  return {
    adapter,
    files,
    trackType: trackType || 'MultiQuantitativeTrack',
    trackId: trackId || multiWiggleTrackId(sources),
  }
}

// the usual path: one positional data file, adapter guessed from its extension
function buildFileTrack({
  location,
  index,
  bed1,
  bed2,
  adapterType,
  assemblyNames,
  mapLocation,
  load,
  trackType,
  trackId,
}: {
  location?: string
  index?: string
  bed1?: string
  bed2?: string
  adapterType?: string
  assemblyNames?: string
  mapLocation: (l: string) => Location
  load?: string
  trackType?: string
  trackId?: string
}): BuiltTrack {
  requirePositional(location, 'track', usage)
  const { adapter: guessedAdapter, files } = guessTrack({
    location,
    index,
    bed1,
    bed2,
    // an old name an adapter still answers to is written as its current one
    adapterType:
      adapterType === undefined
        ? undefined
        : (typeEntry(configManifest.adapters, adapterType)?.[0] ?? adapterType),
    mapLocation,
  })
  validateLoad({ load, sources: [location], sidecars: files })
  const adapter = addSyntenyAssemblyNames(guessedAdapter, assemblyNames)
  validateAdapterType(adapter.type)
  if (index && !files.includes(index)) {
    throw new Error(
      `jbrowse knows no index setting of ${adapter.type}, so --indexFile ${index} applies to nothing`,
    )
  }
  const fileName = fileNameOf(location)
  return {
    adapter,
    files,
    trackType: trackType || guessTrackType(adapter.type, location),
    trackId: trackId || path.basename(fileName, path.extname(fileName)),
  }
}

// a .json sources file names the track after itself (sources.json -> sources); a
// bare comma list has no filename to borrow, so it falls back to 'multiwiggle'
function multiWiggleTrackId(sources: string): string {
  return sources.toLowerCase().endsWith('.json')
    ? path.basename(sources, path.extname(sources))
    : 'multiwiggle'
}
