import fs from 'fs'

import { rewriteGroupedMarkerBlocks } from '../markerDocs.ts'

// The install fence under a tutorial's `## Prerequisites`, from one registry.
//
// A page names its tools in the marker, `<!-- BEGIN GENERATED TUTORIAL_INSTALL
// samtools,vg -->`, and this writes the commands that install them: apt for
// Debian/Ubuntu, conda (bioconda) for everything it carries, and one line each
// for the language package managers. `tutorialInstall.json` holds a tool's
// package name under each manager that has one, so a rename changes every page
// in one commit. A tool apt lacks but ships as a Linux x86_64 binary also gets
// a wget line; one with no packaged install stays a bullet with a link. A
// package released with JBrowse names its `npmPrerelease` dist-tag, which the
// npm line installs while JBrowse is on a prerelease, as the tutorials' beta
// notice tells readers to. A tool whose `condaEnv` names an environment stays
// out of the shared conda line and gets a `conda create` of its own, stacked on
// the reader's current environment, for a package conda cannot solve well
// beside the others. A tool whose `minVersion` names a release gets that floor
// as a comment over its install line, the one place a page states it. A page
// whose build script runs one release only names it `tool@version` in the
// marker (`gfa-to-tabix@5.3.0`), and the fence installs that release on a line
// of its own instead of stating the floor. A page that runs a subcommand newer
// than `minVersion` raises its own floor with a trailing plus
// (`gfa-to-tabix@6.2.0+`).
const MANAGERS = ['apt', 'conda', 'cargo', 'pip', 'npm'] as const

type Manager = (typeof MANAGERS)[number]

type Entry = Partial<Record<Manager, string>> & {
  condaEnv?: string
  download?: string[]
  npmPrerelease?: string
  minVersion?: string
  bins?: string[]
  modules?: string[]
  rlibs?: string[]
}

const PRERELEASE = (
  JSON.parse(
    fs.readFileSync(
      new URL('../../../products/jbrowse-web/package.json', import.meta.url),
      'utf8',
    ),
  ) as { version: string }
).version.includes('-')

function packageOf(entry: Entry, m: Manager) {
  const name = entry[m]
  return name && m === 'npm' && PRERELEASE && entry.npmPrerelease
    ? `${name}@${entry.npmPrerelease}`
    : name
}

const REGISTRY = JSON.parse(
  fs.readFileSync(new URL('./tutorialInstall.json', import.meta.url), 'utf8'),
) as Record<string, Entry>

const COMMANDS: Record<Manager, string> = {
  apt: 'sudo apt install',
  conda: 'conda install -c bioconda -c conda-forge',
  cargo: 'cargo install',
  pip: 'pip install',
  npm: 'npm install -g',
}

const WIDTH = 78

// `version` pins a package to one release under each manager that can
const PINNED: Record<
  Manager,
  ((name: string, version: string) => string[]) | undefined
> = {
  apt: undefined,
  conda: (name, version) => [`${name}=${version}`],
  cargo: (name, version) => [name, '--version', version],
  pip: (name, version) => [`${name}==${version}`],
  npm: (name, version) => [`${name}@${version}`],
}

// One command line, continued with a backslash at the fence's width; a width of
// 0 puts each argument on its own line, for URLs
function wrap(command: string, args: string[], width = WIDTH) {
  const lines: string[] = []
  let line = command
  for (const arg of args) {
    if (line.length + 1 + arg.length > width - 2 && line !== command) {
      lines.push(`${line} \\`)
      line = `  ${arg}`
    } else if (line === command && !width) {
      lines.push(`${line} \\`)
      line = `  ${arg}`
    } else {
      line += ` ${arg}`
    }
  }
  lines.push(line)
  return lines
}

function renderInstall(tools: string[], where: string) {
  const entries = tools.map(token => {
    const [tool = token, release] = token.split('@')
    const floor = release?.endsWith('+') ? release.slice(0, -1) : undefined
    const version = floor ? undefined : release
    const entry = REGISTRY[tool]
    if (!entry) {
      throw new Error(
        `${where}: TUTORIAL_INSTALL names "${tool}", which is not in tutorialInstall.json`,
      )
    }
    if (version && entry.apt) {
      throw new Error(
        `${where}: TUTORIAL_INSTALL pins "${tool}", which apt installs and cannot pin`,
      )
    }
    return { tool, entry, version, floor: floor ?? entry.minVersion }
  })
  const packages = (m: Manager) =>
    entries.flatMap(({ entry, version }) => {
      const name = packageOf(entry, m)
      if (!name || (m === 'conda' && entry.condaEnv)) {
        return []
      }
      if (m === 'conda' && version) {
        return PINNED.conda!(name, version)
      }
      return version ? [] : [name]
    })
  const ownEnvs = entries.flatMap(({ tool, entry }) =>
    entry.conda && entry.condaEnv
      ? [{ tool, spec: entry.conda, env: entry.condaEnv }]
      : [],
  )

  const lines: string[] = []
  const apt = packages('apt')
  const conda = packages('conda')
  if (apt.length) {
    lines.push('# Debian/Ubuntu', ...wrap(COMMANDS.apt, apt))
  }
  if (conda.length) {
    lines.push(
      apt.length ? '# or conda, which has every tool above' : '# conda',
      ...wrap(COMMANDS.conda, conda),
    )
  }
  for (const { tool, spec, env } of ownEnvs) {
    lines.push(
      `# ${tool} in a conda environment of its own`,
      ...wrap(`conda create -n ${env} -c bioconda -c conda-forge`, [spec]),
      `conda activate --stack ${env}`,
    )
  }
  const urls = entries.flatMap(({ entry }) =>
    entry.download && !entry.apt ? entry.download : [],
  )
  if (urls.length) {
    const names = urls.map(u => u.slice(u.lastIndexOf('/') + 1))
    lines.push(
      '# or Linux x86_64 binaries for the tools apt lacks',
      ...wrap('wget -P ~/.local/bin', urls, 0),
      `chmod +x ${names.map(n => `~/.local/bin/${n}`).join(' ')}`,
    )
  }
  const native = (['cargo', 'pip', 'npm'] as const).flatMap(m => {
    const p = packages(m)
    return p.length ? wrap(COMMANDS[m], p) : []
  })
  const pins = entries.flatMap(({ tool, entry, version }) =>
    version
      ? (['cargo', 'pip', 'npm'] as const).flatMap(m => {
          const name = packageOf(entry, m)
          return name
            ? [
                `# ${tool} ${version}, the one release the build script runs`,
                ...wrap(COMMANDS[m], PINNED[m]!(name, version)),
              ]
            : []
        })
      : [],
  )
  native.push(...pins)
  const floors = entries.flatMap(({ tool, version, floor }) =>
    floor && !version ? [`# ${tool} ${floor} or later`] : [],
  )
  if (native.length) {
    lines.push(
      ...(lines.length ? ['# any platform'] : []),
      ...floors,
      ...native,
    )
  }
  return `\`\`\`bash\n${lines.join('\n')}\n\`\`\``
}

export function writeTutorialInstallDocs() {
  return rewriteGroupedMarkerBlocks('TUTORIAL_INSTALL', (group, file) =>
    renderInstall(group.split(','), file),
  ).changed
}
