import fs from 'node:fs'

import {
  checkFlagValue,
  exportBooleanFlags,
  hasComparativeArgs,
  isDataFile,
  longFlag,
  parseArgv,
  standardizeArgv,
  viewSettings,
} from '@jbrowse/launch-args'

import { runList } from './list.ts'
import { syntenyTrackTypes, trackTypes } from './makeConfigs.ts'
import { subcommandMode, subcommandTokens } from './modes.ts'
import {
  DEFAULT_WIDTH,
  batchDroppedOptions,
  batchOptionNames,
  buildBatchHelp,
  buildHelp,
  getBoolean,
  getOptionalNumber,
  getPageWidth,
  getFormat,
  getNumber,
  getOptionalCount,
  getString,
  getThemeMode,
  getThemeName,
  getTrackLabels,
  knownOptions,
} from './options.ts'
import { STDIN_ARG, outFormat, writeRendered } from './util.ts'

import type { Entry } from '@jbrowse/launch-args'

// The render stack is imported lazily, since most commands never draw.

const scriptName = 'jb2export'

async function main() {
  const argv = process.argv.slice(2)
  const first = argv[0]
  const isSubcommand =
    first !== undefined && !first.startsWith('-') && !isDataFile(first)
  const mode = isSubcommand ? subcommandMode(first) : undefined
  const args = isSubcommand ? argv.slice(1) : argv

  if (isSubcommand && !mode && first !== 'list' && first !== 'batch') {
    console.error(
      `Unknown subcommand "${first}". Known subcommands: ${subcommandTokens.join(', ')}, list, batch`,
    )
    process.exit(1)
  } else if (
    argv.length === 0 ||
    args.includes('--help') ||
    args.includes('-h')
  ) {
    // ahead of `list`, which would look up a genome named "--help"
    console.log(
      first === 'batch'
        ? buildBatchHelp(scriptName)
        : buildHelp(scriptName, trackTypes, syntenyTrackTypes, mode),
    )
  } else if (args.includes('--version') || args.includes('-v')) {
    const { version } = JSON.parse(
      fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'),
    ) as { version: string }
    console.log(version)
  } else if (first === 'list') {
    console.log(await runList(argv.slice(1)))
  } else {
    const typed = parseArgv(args, { booleans: exportBooleanFlags })
    const parsed = typed.map(([key, values]): Entry => [longFlag(key), values])
    // a comparative view's --genome rows are read from the entries
    const { trackList, ...rest } = standardizeArgv(
      parsed,
      [...trackTypes, ...syntenyTrackTypes],
      {
        repeatable: [
          'track',
          'fasta',
          'chromSizes',
          ...(mode === 'breakpoint' ? ['loc'] : []),
          ...(hasComparativeArgs(parsed) ? ['genome'] : []),
        ],
      },
    )
    const showTracks = parsed.filter(([key]) => key === 'track')

    const unknown = Object.keys(rest).filter(key => !knownOptions.has(key))
    if (unknown.length) {
      throw new Error(
        `unknown option ${unknown.map(key => `--${key}`).join(', ')}; "${scriptName} --help" lists them`,
      )
    }
    for (const entry of typed) {
      checkFlagValue(entry, exportBooleanFlags)
    }

    const fromStdin = ['config', 'session', 'trackConfigs', 'spec'].filter(
      key => rest[key] === STDIN_ARG,
    )
    if (fromStdin.length > 1) {
      throw new Error(
        `${fromStdin.map(key => `--${key}`).join(' and ')} cannot both read stdin (-)`,
      )
    }

    if (first !== 'batch') {
      const batchOnly = batchOptionNames.filter(name => name in rest)
      if (batchOnly.length) {
        console.warn(
          `Warning: ${batchOnly.map(name => `--${name}`).join(', ')} ${batchOnly.length > 1 ? 'have' : 'has'} no effect without the batch subcommand`,
        )
      }
    }

    const width = getNumber(rest, 'width', DEFAULT_WIDTH)
    const renderOpts = {
      assembly: getString(rest, 'assembly'),
      genome: getString(rest, 'genome'),
      config: getString(rest, 'config'),
      session: getString(rest, 'session'),
      showTracks,
      loc: getString(rest, 'loc'),
      width,
      pageWidth: getPageWidth(rest),
      textSize: getOptionalNumber(rest, 'textSize'),
      noRasterize: getBoolean(rest, 'noRasterize'),
      defaultSession: getBoolean(rest, 'defaultSession'),
      trackConfigs: getString(rest, 'trackConfigs'),
      themeName: getThemeName(rest),
      themeMode: getThemeMode(rest),
      fontFamily: getString(rest, 'fontFamily'),
      showGridlines: getBoolean(rest, 'showGridlines'),
      trackLabels: getTrackLabels(rest),
      refseq: getBoolean(rest, 'refseq'),
      mode,
      argv: parsed,
      view: viewSettings(parsed.find(([key]) => key === 'view')?.[1] ?? []),
      spec: getString(rest, 'spec'),
      trackList,
    }

    if (first === 'batch') {
      // runBatch refuses --spec/--session itself, so library callers hear it too
      const dropped = batchDroppedOptions.filter(name => name in rest)
      if (dropped.length) {
        console.warn(
          `Warning: batch ignores ${dropped.map(n => `--${n}`).join(', ')}; --outDir names the directory and the junction file says where to look`,
        )
      }
      const { parseShard, runBatch } = await import('./runBatch.ts')
      const { failures } = await runBatch({
        ...renderOpts,
        sites: getString(rest, 'sites'),
        outDir: getString(rest, 'outDir') ?? 'jb2export-batch',
        flank: getOptionalCount(rest, 'flank'),
        limit: getOptionalCount(rest, 'limit'),
        format: getFormat(rest) ?? 'png',
        passOnly: getBoolean(rest, 'passOnly'),
        resume: getBoolean(rest, 'resume'),
        manifest: getBoolean(rest, 'manifest'),
        dryRun: getBoolean(rest, 'dryRun'),
        jobs: getOptionalCount(rest, 'jobs'),
        respawn: {
          command: process.execPath,
          args: [...process.execArgv, ...process.argv.slice(1)],
        },
        shard: parseShard(getString(rest, 'shard')),
      })
      if (failures.length) {
        process.exitCode = 1
      }
    } else {
      const out = getString(rest, 'out')
      if (out) {
        outFormat(out)
      }
      const { setupEnv } = await import('./setupEnv.ts')
      setupEnv()
      const { renderRegion } = await import('./renderRegion.ts')
      writeRendered(await renderRegion(renderOpts), out, width)
    }
  }
}

let finished = false

// beforeExit fires only when the event loop empties, so an unfinished run here
// is a promise that never settles; Node would otherwise exit 0 silently
process.on('beforeExit', () => {
  if (!finished) {
    console.error(
      `${scriptName}: the run did not finish; exiting without output`,
    )
    process.exitCode = 1
  }
})

main()
  .then(() => {
    finished = true
  })
  .catch((e: unknown) => {
    console.error(
      `${scriptName}: ${e instanceof Error ? (e.constructor === Error ? e.message : e.stack) : e}`,
    )
    process.exit(1)
  })
