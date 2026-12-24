import fs from 'node:fs'

export const STDIN_ARG = '-'

let stdinRead = false

/**
 * stdin's text. A command reads it once, since a second read of fd 0 yields
 * nothing, which would surface as a baffling JSON error.
 */
export function readStdin() {
  if (stdinRead) {
    throw new Error('stdin ("-") can only be read once per command')
  }
  stdinRead = true
  return fs.readFileSync(0, 'utf8')
}

// inline JSON can be too long to be a path, which stat throws on
function statOf(value: string) {
  try {
    return fs.statSync(value, { throwIfNoEntry: false })
  } catch {
    return undefined
  }
}

const isFile = (value: string) => statOf(value)?.isFile() === true

const looksLikeJson = (value: string) => /^\s*[[{]/.test(value)

/**
 * The JSON text a flag's value names: stdin for `-`, a file's contents, or
 * the value itself when it opens with a brace or a bracket. Anything else is a
 * path that is not there, or a directory. `file` is the path the text came
 * from, against which the paths inside it resolve.
 */
export function jsonInput(flag: string, value: string) {
  return looksLikeJson(value) && !isFile(value)
    ? { text: value, file: undefined }
    : readable(flag, value, 'a path to a .json, the JSON itself, or "-"')
}

/** {@link jsonInput} for a flag whose value names a file or stdin, never JSON. */
export function jsonFile(flag: string, value: string) {
  return readable(flag, value, 'a path to a .json, or "-"')
}

function readable(flag: string, value: string, accepted: string) {
  return value === STDIN_ARG
    ? { text: readStdin(), file: undefined }
    : isFile(value)
      ? {
          text: fs.readFileSync(value, 'utf8').replace(/^\uFEFF/, ''),
          file: value,
        }
      : unreadable(flag, value, accepted)
}

function unreadable(flag: string, value: string, accepted: string): never {
  const problem = statOf(value)?.isDirectory()
    ? ' is a directory'
    : ': no such file'
  throw new Error(
    `${flag} "${value}"${problem}. Pass ${accepted} to read it from stdin`,
  )
}

/**
 * Throws when more than one of `readers`, each a label and the value it was
 * given, reads stdin, which only one can.
 */
export function checkOneStdinReader(
  readers: readonly (readonly [string, unknown])[],
) {
  const fromStdin = readers
    .filter(([, value]) => value === STDIN_ARG)
    .map(([label]) => label)
  if (fromStdin.length > 1) {
    throw new Error(`${fromStdin.join(' and ')} cannot both read stdin (-)`)
  }
}
