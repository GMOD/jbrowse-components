import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'

// The names a doc says to import, held to what the module exports. A path that
// resolves says nothing about the name beside it: the v5 upgrade guide sent
// plugin authors to a named export the module only has as its default.

export interface NamedImport {
  name: string
  specifier: string
  line: number
}

const FENCE_IMPORT =
  /^[ \t]*(?:import|export)\s+(?:type\s+)?(?:\w+\s*,\s*)?\{([^}]*)\}\s*from\s*['"](@jbrowse\/[^'"?]+)['"]/gm

// `Name` from `@jbrowse/pkg`, and "`A` and `B` from `@jbrowse/pkg`", in prose
// and in a table cell. "in" is left out: it also says where a thing lives.
const PROSE_IMPORT =
  /((?:`[A-Za-z_$][\w$]*`(?:\s*,\s*(?:and\s+)?|\s+(?:and|or)\s+)?)+)(?:\*\*)?,?\s+(?:is exported\s+|are exported\s+)?from\s+`(@jbrowse\/[^`\s]+)`/g

const lineAt = (text: string, index: number) =>
  text.slice(0, index).split('\n').length

function fenceNames(list: string) {
  return list
    .replaceAll(/\/\/.*$/gm, '')
    .split(',')
    .map(
      part =>
        part
          .trim()
          .replace(/^type\s+/, '')
          .split(/\s+as\s+/)[0]!,
    )
    .filter(name => /^[\w$]+$/.test(name))
}

export function namedImports(text: string): NamedImport[] {
  const from = (re: RegExp, names: (s: string) => string[]) =>
    [...text.matchAll(re)].flatMap(m =>
      names(m[1]!).map(name => ({
        name,
        specifier: m[2]!,
        line: lineAt(text, m.index),
      })),
    )
  return [
    ...from(FENCE_IMPORT, fenceNames),
    ...from(PROSE_IMPORT, s => [...s.matchAll(/`([^`]+)`/g)].map(m => m[1]!)),
  ]
}

const DECLARED =
  /^export\s+(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:const|let|var|function\*?|class|interface|type|enum|namespace)\s+([\w$]+)/gm
const LISTED = /^export\s+(?:type\s+)?\{([^}]*)\}/gm
const STAR = /^export\s+(?:type\s+)?\*\s+from\s+['"]([^'"]+)['"]/gm

function sourceFile(path: string) {
  return [
    path,
    `${path}.ts`,
    `${path}.tsx`,
    `${path}/index.ts`,
    `${path}/index.tsx`,
  ].find(p => existsSync(p) && statSync(p).isFile())
}

/**
 * Every name a source file exports, types included, following `export *` to the
 * files beside it. Undefined when it re-exports another package whole, whose
 * names are not here to read.
 */
export function exportedNames(
  file: string,
  seen = new Set<string>(),
): Set<string> | undefined {
  if (seen.has(file)) {
    return new Set()
  }
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  const names = new Set([...text.matchAll(DECLARED)].map(m => m[1]!))
  for (const [, list] of text.matchAll(LISTED)) {
    for (const part of list!.replaceAll(/\/\/.*$/gm, '').split(',')) {
      const name = part
        .trim()
        .replace(/^type\s+/, '')
        .split(/\s+as\s+/)
        .at(-1)!
      if (name) {
        names.add(name)
      }
    }
  }
  for (const [, list] of text.matchAll(/^export\s+const\s+\{([^}]*)\}\s*=/gm)) {
    for (const part of list!.split(',')) {
      names.add(part.split(':').at(-1)!.trim())
    }
  }
  if (/^export\s+default\b/m.test(text)) {
    names.add('default')
  }
  for (const [, target] of text.matchAll(STAR)) {
    const next = target!.startsWith('.')
      ? sourceFile(join(dirname(file), target!))
      : undefined
    const more = next && exportedNames(next, seen)
    if (!more) {
      return undefined
    }
    for (const name of more) {
      names.add(name)
    }
  }
  return names
}
