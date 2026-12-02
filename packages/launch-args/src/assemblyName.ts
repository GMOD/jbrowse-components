// No `node:` imports here: JBrowse Desktop's renderer resolves --assembly with
// this module, through the `@jbrowse/launch-args/assemblyName` subpath.

interface NamedAssembly {
  name: string
  aliases?: readonly string[]
}

const namesOf = (assembly: NamedAssembly) => [
  assembly.name,
  ...(assembly.aliases ?? []),
]

/**
 * The assembly a typed name means: the one named or aliased so, else the one
 * named or aliased so ignoring case, so `--assembly HG38` opens `hg38`. Two
 * that match only ignoring case are an error rather than a guess.
 */
export function findAssembly<A extends NamedAssembly>(
  assemblies: readonly A[],
  input: string,
) {
  const exact =
    assemblies.find(a => a.name === input) ??
    assemblies.find(a => a.aliases?.includes(input))
  const target = input.toLowerCase()
  const folded = exact
    ? []
    : assemblies.filter(a =>
        namesOf(a).some(name => name.toLowerCase() === target),
      )
  if (folded.length > 1) {
    throw new Error(
      `assembly "${input}" matches ${folded.map(a => a.name).join(' and ')} ignoring case; give its exact name`,
    )
  }
  return exact ?? folded[0]
}

/** {@link findAssembly}, naming the assemblies `source` has when none matches. */
export function assemblyNamed<A extends NamedAssembly>(
  assemblies: readonly A[],
  input: string,
  source = 'the config',
) {
  const found = findAssembly(assemblies, input)
  if (!found) {
    throw new Error(
      `assembly "${input}" is not in ${source}, which has ${assemblies.map(a => a.name).join(', ') || 'none'}`,
    )
  }
  return found
}
