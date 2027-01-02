import {
  configJsonSchema,
  configManifest,
  coreSchemaValidator,
  createSchemaValidator,
  misnamedByTitle,
  pluginManifestOf,
  validateConfig,
  withPluginManifests,
  withPluginSchemas,
} from '@jbrowse/config-validator'

import {
  STDIN_ARG,
  parseCommand,
  readConfigFile,
  readJsonFile,
  resolveConfigPath,
} from '../../utils.ts'

import type { Problem } from '@jbrowse/config-validator'

const description =
  'Check a JBrowse configuration for errors, including the ones JBrowse itself accepts without an error'

const notes = `A config key JBrowse does not recognize does nothing: a track, an adapter or
a display logs it to the browser console and loads without it, and a session
snapshot drops it with no message. This command reports each one offline,
before anyone opens the config.

Two levels are reported:

  error    JBrowse does the wrong thing with no error, or refuses to load it — an
           unknown slot, a key a defaultSession view or display does not
           declare, a track naming an assembly the config never defines, a
           defaultSession naming a trackId that does not exist, a duplicate
           trackId, a track alias that is a trackId or that two tracks list.
           Exits 1.

  warning  JBrowse will complain by itself on load, or handles it — a type name
           the core plugins do not register (expected if one of your plugins
           registers it), or a legacy key a migration rewrites, such as a view
           nesting its settings under "init". Never fails the run.

A LinearMarkDisplay loads whenever its keys and value types are right and says
what it cannot draw in a corner notice rather than refusing the track.
This command runs the display's own rule list over every "marks" list in the
file: an error where a mark draws nothing, never draws or a step cannot run,
and a warning where a slot waits unread or the marks draw in an arrangement
the author may not have meant. With --json each finding has the stable
"rule" id of the rule that made it.

Types registered by plugins are not known to this command, so they come through
as warnings rather than errors. A plugin manifest (--plugin-manifest) lists the
types one plugin registers and their slots, and the top-level keys its
rootConfigurationSchema adds, and a config's use of those is then checked as
core's is. generateConfigManifest.ts, in a jbrowse-components checkout, writes
one from the plugin's built ESM bundle (--umd-plugin for a UMD one), a path or
the url a config's plugins entry names:

  node jbrowse-components/scripts/generateConfigManifest.ts \\
    --plugin dist/my-plugin.esm.js --out my-plugin.manifest.json

The same checks are published as a JSON Schema at
https://jbrowse.org/jb2/schema/v5/config.json: a "$schema" line naming it at
the top of a config.json gives an editor completion and validation for every
slot. This command runs that schema first, then the cross-references a schema
cannot express — a trackId a session names that no track defines, an assembly
a track names that none defines.`

const examples = [
  '# check the config.json in the current directory',
  '$ jbrowse validate',
  '',
  '# check an installation directory, a specific config or a saved session',
  '$ jbrowse validate /path/to/jb2/',
  '$ jbrowse validate /path/to/config.json',
  '$ jbrowse validate mysession.jbrowse',
  '',
  '# machine-readable output',
  '$ jbrowse validate config.json --json',
  '',
  "# check a plugin's tracks and displays too",
  '$ jbrowse validate config.json --plugin-manifest my-plugin.manifest.json',
]

const options = {
  json: {
    type: 'boolean',
    description: 'Output the findings as JSON instead of text',
  },
  'plugin-manifest': {
    type: 'string',
    multiple: true,
    description:
      'A plugin manifest listing the types a plugin registers, whose slots are then checked (repeatable)',
  },
  quiet: {
    type: 'boolean',
    short: 'q',
    description: 'Only print errors, suppressing warnings and notes',
  },
} as const

function format({ level, where, message }: Problem) {
  return where ? `${level}: ${where}: ${message}` : `${level}: ${message}`
}

export async function run(args?: string[]) {
  await parseCommand(args, {
    description,
    examples,
    notes,
    usage: 'jbrowse validate [config.json or its directory] [options]',
    options,
    run: async ({ flags, positional }) => {
      const file =
        positional === STDIN_ARG
          ? positional
          : await resolveConfigPath(positional)
      // readConfigFile, not readJsonFile: running from the wrong directory is the
      // most common way this fails, and it says which path it looked at.
      const config = await readConfigFile<unknown>(file)
      const pluginManifests = await Promise.all(
        (flags['plugin-manifest'] ?? []).map(async manifest =>
          pluginManifestOf(await readJsonFile<unknown>(manifest), manifest),
        ),
      )
      const manifest = withPluginManifests(configManifest, pluginManifests)
      const result = validateConfig(
        config,
        manifest,
        pluginManifests.length > 0
          ? createSchemaValidator(
              withPluginSchemas(configJsonSchema, pluginManifests),
              misnamedByTitle(manifest),
            )
          : coreSchemaValidator,
      )

      if (flags.json) {
        console.log(
          JSON.stringify(
            {
              file,
              ok: result.errorCount === 0,
              ...result,
              problems: result.problems.map(
                ({ level, where, message, rule }) => ({
                  level,
                  where,
                  message,
                  rule,
                }),
              ),
            },
            null,
            2,
          ),
        )
      } else {
        const shown = flags.quiet
          ? result.problems.filter(p => p.level === 'error')
          : result.problems
        if (!flags.quiet) {
          for (const note of result.notes) {
            console.log(`note: ${note}`)
          }
        }
        for (const problem of shown) {
          console.log(format(problem))
        }
        if (result.problems.length === 0) {
          console.log(`${file} looks good`)
        } else {
          console.log(
            `\n${result.errorCount} error(s), ${result.warningCount} warning(s) in ${file}`,
          )
        }
      }

      if (result.errorCount > 0) {
        // Non-zero so this can gate a deploy. Thrown rather than process.exit so it
        // goes through the same error path as every other command.
        throw new Error(
          `${result.errorCount} error(s) found in ${file}`,
          // no cause: the findings are already printed above
        )
      }
    },
  })
}
