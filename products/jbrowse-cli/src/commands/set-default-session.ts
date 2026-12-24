import { isRecord } from '../isRecord.ts'
import {
  configTargetOptions,
  parseCommand,
  readConfigFile,
  readJsonFile,
  resolveConfigPath,
} from '../utils.ts'
import { updateConfigFile } from './shared/config-operations.ts'

import type { Config } from '../base.ts'

const description = 'Set a default session with views and tracks'

const examples = [
  '# set default session for the config.json in your current directory',
  '$ jbrowse set-default-session --session /path/to/default/session.json',
  '',
  '# make session.json the defaultSession on the specified target config.json file',
  '$ jbrowse set-default-session --target /path/to/jb2/installation/config.json --session session.json',
  '',
  '# override the name stored in the session file',
  '$ jbrowse set-default-session --session session.json --name "My default view"',
  '',
  '# pipe a session in from another program',
  `$ jq '.defaultSession' other/config.json | jbrowse set-default-session --session -`,
  '',
  '# print the current default session',
  '$ jbrowse set-default-session --currentSession',
  '',
  '# remove the existing default session',
  '$ jbrowse set-default-session --delete',
]
const options = {
  session: {
    type: 'string',
    short: 's',
    description:
      'set path to a file containing session in json format, or a config.json to take the defaultSession of, or "-" to read it from stdin (required, unless using delete/currentSession flags)',
  },
  name: {
    type: 'string',
    short: 'n',
    description:
      'Give a name for the default session (overrides any name in the session file; defaults to "New Default Session")',
  },
  currentSession: {
    type: 'boolean',
    short: 'c',
    description: 'List out the current default session',
  },
  ...configTargetOptions,
  delete: {
    type: 'boolean',
    description: 'Delete any existing default session.',
  },
} as const

export async function run(args: string[]) {
  await parseCommand(args, {
    description,
    examples,
    usage: 'jbrowse set-default-session [options]',
    options,
    noPositionals: true,
    run: async ({ flags: runFlags }) => {
      const {
        session,
        name,
        currentSession,
        delete: deleteDefaultSession,
      } = runFlags
      const target = await resolveConfigPath(runFlags.target, runFlags.out)
      const configContents: Config = await readConfigFile(target)

      if (deleteDefaultSession) {
        await updateConfigFile(target, config => ({
          ...config,
          defaultSession: undefined,
        }))
      } else if (currentSession) {
        console.log(
          `The current default session is ${JSON.stringify(
            configContents.defaultSession,
          )}`,
        )
      } else if (!session) {
        throw new Error('Please provide a --session file')
      } else {
        const fileSession = await readDefaultSessionFile(session)
        await updateConfigFile(target, config => ({
          ...config,
          // precedence: explicit --name > the session file's own name > fallback
          defaultSession: {
            name: 'New Default Session',
            ...fileSession,
            ...(name !== undefined ? { name } : {}),
          },
        }))
      }
    },
  })
}

async function readDefaultSessionFile(defaultSessionFile: string) {
  const contents = await readJsonFile<unknown>(defaultSessionFile)
  // "File -> Export session" wraps the session under "session", and a config
  // holds its own under "defaultSession"
  const wrapper = isRecord(contents)
    ? ['session', 'defaultSession'].find(key => key in contents)
    : undefined
  if (
    isRecord(contents) &&
    !wrapper &&
    ('assemblies' in contents || 'tracks' in contents)
  ) {
    throw new Error(
      `${defaultSessionFile} is a JBrowse config with no defaultSession`,
    )
  }
  const session = isRecord(contents) && wrapper ? contents[wrapper] : contents
  // spreading a string or an array here silently wrote a defaultSession of
  // numeric keys, so say what is wrong with the file instead
  if (!isRecord(session)) {
    throw new Error(
      `${defaultSessionFile} does not contain a session object${
        wrapper ? ` under its "${wrapper}" key` : ''
      }`,
    )
  }
  return session
}
