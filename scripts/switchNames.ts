import type { JsonSchema } from './configJsonSchema.ts'

/**
 * `showHeader`, `hideHeader`, `drawCigar`, `labelsVisible`: whether a part
 * draws, spelled into its name
 */
export const isSwitchName = (key: string) =>
  /^(show|hide|draw|display|disable)[A-Z]|[a-z](Visible|Hidden)$/.test(key)

const OWNER = /^(?:Session|(\w+View)Keys|(\w+Display)(?:Slots|State))$/

// what these hold is another owner's to name, or config the rule leaves alone
const HOLDS_OTHERS = new Set([
  'tracks',
  'views',
  'sessionTracks',
  'sessionAssemblies',
  'temporaryAssemblies',
  'sessionConnections',
])

const isSchema = (value: unknown): value is JsonSchema =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Each current boolean a view, the session or a display takes whose name is a
 * switch, as `LinearGenomeView.showHeader` or, inside a part,
 * `LinearGenomeView.axis.showGrid`. A setting the schema gives no type, as a
 * launch key, counts, since nothing says it is not a boolean.
 */
export function switchNames(schema: JsonSchema) {
  const defs = isSchema(schema.$defs) ? schema.$defs : {}
  const found = new Set<string>()

  // every schema a value may be read against: through a `$ref`, a reset's
  // `else`, a union and a list's entries
  function branches(node: unknown, seen: ReadonlySet<unknown>): JsonSchema[] {
    if (!isSchema(node) || seen.has(node)) {
      return []
    }
    const next = new Set([...seen, node])
    const ref =
      typeof node.$ref === 'string'
        ? defs[node.$ref.replace('#/$defs/', '')]
        : undefined
    return [
      node,
      ...[
        ref,
        node.else,
        node.items,
        ...[node.anyOf, node.allOf].flatMap(list =>
          Array.isArray(list) ? list : [],
        ),
      ].flatMap(child => branches(child, next)),
    ]
  }

  function walk(node: unknown, path: string, seen: ReadonlySet<unknown>) {
    for (const branch of branches(node, seen)) {
      const inside = new Set([...seen, branch])
      for (const [key, value] of Object.entries(
        isSchema(branch.properties) ? branch.properties : {},
      )) {
        if (
          isSchema(value) &&
          value.deprecated !== true &&
          !HOLDS_OTHERS.has(key)
        ) {
          const types = branches(value, new Set()).flatMap(b =>
            Array.isArray(b.enum)
              ? b.enum.map(choice => typeof choice)
              : 'const' in b
                ? [typeof b.const]
                : (b.type ?? []),
          )
          if (
            isSwitchName(key) &&
            (types.length === 0 || types.includes('boolean'))
          ) {
            found.add(`${path}.${key}`)
          }
          walk(value, `${path}.${key}`, inside)
        }
      }
    }
  }

  for (const [name, def] of Object.entries(defs)) {
    const owner = OWNER.exec(name)
    if (owner) {
      walk(def, owner[1] ?? owner[2] ?? name, new Set())
    }
  }
  return [...found].sort()
}
