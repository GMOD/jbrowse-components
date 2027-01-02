// Validates a config against the generated JSON Schema and turns each failure
// into a Problem an author can act on: the path in the config's own spelling,
// the accepted keys with a did-you-mean, and for a union the errors of the
// branch the value was written for rather than of every branch.

import { Ajv2020 } from 'ajv/dist/2020.js'

import { configJsonSchema } from './configSchema.generated.ts'
import { isRecord } from './isRecord.ts'
import { misnamedByTitle } from './misnamed.ts'
import { briefGuess, didYouMeanKey, suggestKey } from './suggest.ts'

import type { Misnamed, Problem } from './types.ts'
import type { ErrorObject, ValidateFunction } from 'ajv/dist/2020.js'

type Schema = Record<string, unknown>

export const SEQUENCE_FROM_ASSEMBLY =
  'JBrowse takes the sequence from the assembly the track is displayed against'

/**
 * The checks over one config JSON Schema: core's, or core's with a plugin
 * manifest's types beside its own (`withPluginSchemas`). `misnamed` holds
 * each schema's `misnamed` words by the title of the object they sit on
 * (`misnamedByTitle`).
 */
export function createSchemaValidator(
  root: Schema,
  misnamed: ReadonlyMap<string, Misnamed> = misnamedByTitle(),
) {
  const defs = root.$defs as Record<string, Schema>
  const schemaId = root.$id as string

  // Every object inside the schema, keyed by identity, to its JSON pointer: ajv
  // reports `parentSchema` as the object and its `schemaPath` relative to the
  // nearest $ref target, and a union branch is re-validated by absolute pointer.
  const pointers = new Map<object, string>()
  function index(node: unknown, pointer: string) {
    if (typeof node !== 'object' || node === null) {
      return
    }
    pointers.set(node, pointer)
    for (const [key, value] of Object.entries(node)) {
      index(
        value,
        `${pointer}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`,
      )
    }
  }
  index(root, '')

  let ajv: Ajv2020 | undefined
  function validatorFor(pointer: string): ValidateFunction {
    // No meta-validation and no codegen optimization: the schema is generated
    // and its own test checks it against the draft, and a config is validated
    // once per process, so the compile is the cost that matters.
    ajv ??= new Ajv2020({
      allErrors: true,
      strict: false,
      verbose: true,
      validateSchema: false,
      code: { optimize: 0 },
    })
    const whole = ajv.getSchema(schemaId) ?? ajv.compile(root)
    if (pointer === '') {
      return whole
    }
    const fn = ajv.getSchema(`${schemaId}#${pointer}`)
    if (!fn) {
      throw new Error(`no schema at ${pointer}`)
    }
    return fn
  }

  function refName(schema: Schema | undefined) {
    return typeof schema?.$ref === 'string'
      ? schema.$ref.replace('#/$defs/', '')
      : undefined
  }

  function resolve(schema: Schema): Schema {
    const name = refName(schema)
    return name ? (defs[name] ?? schema) : schema
  }

  // The schema at a `$ref` pointer into a def, as a track's `displayDefaults`
  // names each display's slot
  function atPointer(ref: string): Schema | undefined {
    let node: unknown = root
    for (const segment of ref.replace(/^#\//, '').split('/')) {
      node = isRecord(node)
        ? node[segment.replaceAll('~1', '/').replaceAll('~0', '~')]
        : undefined
    }
    return isRecord(node) ? node : undefined
  }

  // What a union branch stands for: the def it names, and through a member's
  // reset (`if: null, else: …`) the schema it takes otherwise, so a union
  // nested beneath a reset is still known as this one's branch
  function branchTargets(branch: Schema): Schema[] {
    const named =
      typeof branch.$ref === 'string' ? atPointer(branch.$ref) : undefined
    const target = named ?? branch
    return [
      target,
      ...(isRecord(target.else) ? branchTargets(target.else) : []),
    ]
  }

  function currentKeys(properties: unknown) {
    return Object.entries(
      (properties as Record<string, Schema> | undefined) ?? {},
    )
      .filter(([, property]) => property.deprecated !== true)
      .map(([key]) => key)
  }

  // The keys an object schema accepts in their current spelling: its own
  // properties plus those of every slot table it intersects through allOf.
  function acceptedKeys(schema: Schema): string[] {
    const composed = ((schema.allOf as Schema[] | undefined) ?? []).flatMap(
      branch => currentKeys(resolve(branch).properties),
    )
    return [...new Set([...currentKeys(schema.properties), ...composed])]
  }

  // The object schemas a property may hold: through a `$ref`, a member's reset
  // (`if: null, else: …`) and a union, as a track's `displayDefaults` holds
  // each display's slot
  function holders(schema: Schema): Schema[] {
    const named =
      typeof schema.$ref === 'string' ? atPointer(schema.$ref) : undefined
    return named
      ? holders(named)
      : [
          schema,
          ...(isRecord(schema.else) ? holders(schema.else) : []),
          ...((schema.anyOf as Schema[] | undefined) ?? []).flatMap(holders),
        ]
  }

  function propertyOf(schema: Schema, key: string) {
    return [schema, ...((schema.allOf as Schema[] | undefined) ?? [])]
      .map(part => (resolve(part).properties ?? {}) as Record<string, Schema>)
      .find(properties => Object.hasOwn(properties, key))?.[key]
  }

  // Whether `members` walks the object's properties to a current one at each
  // step: `rows`, `step` on a display whose rows declare a step
  function declaresPath(schema: Schema, members: readonly string[]): boolean {
    const [head, ...rest] = members
    return holders(schema).some(holder => {
      const property = head === undefined ? undefined : propertyOf(holder, head)
      return (
        property !== undefined &&
        property.deprecated !== true &&
        (rest.length === 0 || declaresPath(property, rest))
      )
    })
  }

  function describe(schema: Schema): string {
    const name = refName(schema)
    if (name === 'FileLocation') {
      return 'a file location ({ "uri": ... } or { "localPath": ... })'
    }
    if (name === 'JexlString') {
      return 'a "jexl:" expression'
    }
    if (name === 'CssColor' || name === 'CssColorEntry') {
      return 'a CSS color (a name like "red", "#rrggbb", "rgb()" or "hsl()")'
    }
    if (name) {
      return `a ${name}`
    }
    if (Array.isArray(schema.enum)) {
      return `one of ${schema.enum.map(v => JSON.stringify(v)).join(', ')}`
    }
    if ('const' in schema) {
      return JSON.stringify(schema.const)
    }
    if (Array.isArray(schema.anyOf)) {
      return (schema.anyOf as Schema[]).map(describe).join(' or ')
    }
    switch (schema.type) {
      case 'array':
        return schema.items
          ? `an array of ${describe(schema.items as Schema)}`
          : 'an array'
      case 'object':
        return 'an object'
      case 'string':
        return 'a string'
      case 'number':
      case 'integer':
        return typeof schema.exclusiveMinimum === 'number'
          ? `a number above ${schema.exclusiveMinimum}`
          : 'a number'
      case 'boolean':
        return 'a boolean'
      default:
        return 'a value'
    }
  }

  function pathOf(instancePath: string) {
    return instancePath
      .split('/')
      .slice(1)
      .map(seg => seg.replaceAll('~1', '/').replaceAll('~0', '~'))
      .map(seg => (/^\d+$/.test(seg) ? `[${seg}]` : `.${seg}`))
      .join('')
      .replace(/^\./, '')
  }

  function join(where: string, key: string) {
    return where && key ? `${where}.${key}` : where || key
  }

  function jsonTypeOf(data: unknown) {
    return Array.isArray(data)
      ? 'array'
      : data === null
        ? 'null'
        : typeof data === 'object'
          ? 'object'
          : typeof data
  }

  function typeOf(data: unknown) {
    return isRecord(data) && typeof data.type === 'string'
      ? data.type
      : undefined
  }

  // Whether an object schema is for this `type`: a def names it as a const or an
  // alias enum, a dispatching union lists it in its hint, or a union holds such a
  // branch (a view's track entry, whose built snapshot branch names track types).
  function admitsType(schema: Schema, type: string, depth = 0): boolean {
    const prop = (schema.properties as Schema | undefined)?.type as
      | Schema
      | undefined
    const hint = (prop?.anyOf as Schema[] | undefined)?.[0]
    return (
      [prop, hint].some(
        p =>
          p &&
          (p.const === type ||
            (Array.isArray(p.enum) && p.enum.includes(type))),
      ) ||
      (depth < 2 &&
        ((schema.anyOf as Schema[] | undefined) ?? []).some(b =>
          admitsType(resolve(b), type, depth + 1),
        ))
    )
  }

  const viewNames = new Set(
    (((defs.View!.properties as Schema).type as Schema).anyOf as Schema[])[0]!
      .enum as string[],
  )

  // What the message says an unknown key is, by the kind of object it sits on.
  // A session node is instantiated by a state model rather than a config schema,
  // so a slot name written there is dropped just like a misspelling — and the
  // advice differs, because the key is real and there are two right places for
  // it.
  function listed(keys: readonly string[]) {
    return keys.length > 1
      ? `${keys.slice(0, -1).join(', ')} and ${keys.at(-1)}`
      : (keys[0] ?? 'nothing')
  }

  // Every branch of the union a schema is one of
  function siblingBranches(schema: Schema): Schema[] {
    const union = pointers.get(schema)?.match(/^(.*)\/anyOf\/\d+$/)?.[1]
    const branches = union ? atPointer(`#${union}`)?.anyOf : undefined
    return Array.isArray(branches) ? branches.filter(isRecord) : []
  }

  function titleOf(schema: Schema) {
    return typeof schema.title === 'string' ? schema.title : ''
  }

  function guessKey(key: string, schema: Schema, accepted: string[]) {
    return suggestKey(key, accepted, misnamed.get(titleOf(schema)), members =>
      declaresPath(schema, members),
    )
  }

  function unknownKeyBrief(key: string, schema: Schema, accepted: string[]) {
    const hit = guessKey(key, schema, accepted)
    return `unknown setting "${key}".${
      key === 'sequenceAdapter'
        ? ' Delete it: the sequence comes from the assembly'
        : hit
          ? briefGuess(hit)
          : ` It takes ${listed(accepted)}`
    }`
  }

  function unknownKeyMessage(
    key: string,
    schema: Schema,
    accepted: string[],
    untyped: boolean,
  ): string {
    const title = titleOf(schema)
    const hit = guessKey(key, schema, accepted)
    const guess = hit ? ` — did you mean ${hit}?` : ''
    if (key === 'sequenceAdapter' && !title.endsWith('Snapshot')) {
      return `${SEQUENCE_FROM_ASSEMBLY}, and this adapter declares no \`sequenceAdapter\` slot, so the one written here is never read — delete it`
    }
    if (title.endsWith('Snapshot')) {
      const properties =
        defs[`${title.replace(/Snapshot$/, '')}Slots`]?.properties
      return Object.keys((properties as Schema | undefined) ?? {}).includes(key)
        ? `"${key}" is a config slot, not a display property, so a session snapshot drops it and the setting silently does nothing — put it on the track's "displays" entry under "tracks", or in a "trackConfigDeltas" entry, instead`
        : `unknown display property "${key}"${didYouMeanKey(key, [...accepted, ...currentKeys(properties)])} — a session snapshot drops keys the display does not declare, so this setting silently does nothing`
    }
    if (viewNames.has(title)) {
      const elsewhere = [...viewNames].filter(
        name => name !== title && propertyOf(defs[name]!, key),
      )
      return elsewhere.length
        ? `"${key}" is a setting of ${elsewhere.join(', ')}, not of ${title}${guess} — a session snapshot drops keys the view does not declare, so this setting silently does nothing`
        : `unknown view key "${key}"${guess} — a session snapshot drops keys the view does not declare, so this setting silently does nothing`
    }
    if (title === 'Session') {
      return `unknown session key "${key}"${guess} — a session snapshot drops keys it does not declare, so this setting silently does nothing`
    }
    if (title.endsWith('DisplayDefaults')) {
      return key.includes('.') && declaresPath(schema, key.split('.'))
        ? `"${key}" is one key, not a path, so no display of this track reads it${guess}`
        : `no display of this track declares "${key}"${guess}`
    }
    if (title.endsWith('TrackEntry')) {
      const displays = untyped ? siblingBranches(schema) : []
      const keys = [...new Set(displays.flatMap(acceptedKeys))]
      if (displays.length && !keys.includes(key)) {
        return `no display declares "${key}"${guess || didYouMeanKey(key, keys)} — the entry's keys are folded onto the display the track opens with, which reports one it does not declare as an error and ignores it`
      }
      return `"${key}" is neither a config slot nor a property of ${title.replace(/TrackEntry$/, '')}${guess} — the entry's keys are folded onto that display, which reports one it does not declare as an error and ignores it`
    }
    if (schema['x-closed']) {
      return `unknown slot "${key}"${guess} — ${title} takes ${listed(accepted)}; JBrowse warns on the console and loads without it, so this setting does nothing`
    }
    return `unknown slot "${key}"${guess} — JBrowse ignores keys it does not declare, so this setting silently does nothing`
  }

  function isJexl(value: unknown): value is string {
    return typeof value === 'string' && value.startsWith('jexl:')
  }

  // The keywords a slot declaring no contextVariable fails a `jexl:` string on:
  // a plain string's `not`, a number's `type`, a color's `pattern`, an enum's
  // own, and a union of those
  const REFUSES_CALLBACK = new Set([
    'not',
    'type',
    'pattern',
    'enum',
    'const',
    'anyOf',
  ])

  function refusedCallback(value: string) {
    return `takes no "jexl:" callback, and ${JSON.stringify(value)} is one: a slot that takes a callback lists its callback args in the config docs`
  }

  function missingMessage(key: string, schema: Schema) {
    const property = (
      schema.properties as Record<string, Schema> | undefined
    )?.[key]
    return `missing "${key}"${property?.enum ? `, ${describe(property)}` : ''}`
  }

  // A channel read by its field name alone, given the object another channel
  // takes
  function bareFieldHint(data: unknown, schema: Schema) {
    return schema.type === 'string' &&
      isRecord(data) &&
      typeof data.field === 'string'
      ? `; write the field name alone, ${JSON.stringify(data.field)}`
      : ''
  }

  // `header: false`, the likeliest guess at turning a part off
  function partHint(data: unknown, schema: Schema) {
    return typeof data === 'boolean' && propertyOf(schema, 'show')
      ? `; write ${JSON.stringify({ show: data })}`
      : ''
  }

  function isScalar(schema: Schema) {
    const resolved = resolve(schema)
    return (
      resolved.properties === undefined &&
      resolved.items === undefined &&
      resolved.allOf === undefined &&
      resolved.type !== 'object' &&
      resolved.type !== 'array'
    )
  }

  function isJexlBranch(schema: Schema) {
    return refName(schema) === 'JexlString'
  }

  function branchesOf(error: ErrorObject) {
    return (error.parentSchema as Schema).anyOf as Schema[]
  }

  // Which branch of a union the value was written for: the one whose `type` it
  // names, else the one it comes closest to satisfying.
  function pickBranch(
    error: ErrorObject,
    data: unknown,
    errors: ErrorObject[],
  ): number {
    const branches = branchesOf(error)
    const type = typeOf(data)
    if (type !== undefined) {
      const byType = branches.findIndex(b => admitsType(resolve(b), type))
      if (byType >= 0) {
        return byType
      }
    }
    const jsonType = jsonTypeOf(data)
    const byJsonType = branches.flatMap((b, i) =>
      (b.type ?? resolve(b).type) === jsonType ? [i] : [],
    )
    if (byJsonType.length === 1) {
      return byJsonType[0]!
    }
    if (isRecord(data)) {
      const tagged = branches.findIndex(
        b =>
          'locationType' in data &&
          admitsLocation(resolve(b), data.locationType as string),
      )
      if (tagged >= 0) {
        return tagged
      }
      const untagged = branches.findIndex(b => 'not' in resolve(b))
      if (
        untagged >= 0 &&
        !('locationType' in data) &&
        branches.some(b => locationTypeOf(resolve(b)))
      ) {
        return untagged
      }
    }
    const candidates = byJsonType.length
      ? byJsonType
      : branches.map((_, i) => i)
    if (isRecord(data)) {
      return candidates
        .map(i => ({ i, ...ownErrors(error, i, data) }))
        .sort((a, b) => a.missing - b.missing || a.refused - b.refused)[0]!.i
    }
    const structural = candidates.map(i => {
      const prefix = `${error.schemaPath}/${i}/`
      const count = errors.filter(
        e =>
          e.schemaPath.startsWith(prefix) &&
          e.instancePath.startsWith(error.instancePath),
      ).length
      return count === 0 ? Infinity : count
    })
    return candidates[structural.indexOf(Math.min(...structural))]!
  }

  // What a branch says is wrong with an object itself, leaving out the values
  // its keys hold
  function ownErrors(error: ErrorObject, branch: number, data: unknown) {
    const pointer = pointers.get(error.parentSchema as Schema)
    if (pointer === undefined) {
      return { missing: 0, refused: 0 }
    }
    const validate = validatorFor(`${pointer}/anyOf/${branch}`)
    validate(data)
    const own = (validate.errors ?? []).filter(
      e => e.instancePath === '' && e.keyword !== 'if',
    )
    const missing = own.filter(e => e.keyword === 'required').length
    return { missing, refused: own.length - missing }
  }

  function locationTypeOf(schema: Schema) {
    return (schema.properties as Schema | undefined)?.locationType as
      | Schema
      | undefined
  }

  function admitsLocation(schema: Schema, locationType: string) {
    return locationTypeOf(schema)?.const === locationType
  }

  // A schema's `requires` entry, which the generator writes as an `if`/`then`
  // annotated with the entry's id, the slot path it requires and its message.
  // A requirement's message with each `{slot}` placeholder filled from the
  // object it judged, as core's `filledMessage` fills a refusal's
  function filledMessage(message: string, data: unknown) {
    return message.replaceAll(/\{(\w+)\}/g, (placeholder, slot: string) => {
      const value = isRecord(data) ? data[slot] : undefined
      return typeof value === 'string' ? value : placeholder
    })
  }

  function requirementOf(error: ErrorObject) {
    const parent: Schema = error.parentSchema ?? {}
    const stated = parent['x-requirement']
    return error.keyword === 'if' && isRecord(stated)
      ? {
          id: String(stated.id),
          slot: String(stated.slot),
          message: filledMessage(String(parent.errorMessage), error.data),
          branch: `${error.schemaPath.replace(/\/if$/, '')}/then/`,
        }
      : undefined
  }

  // Whether a failure is one requirement's: the `if` itself, or an error under
  // its `then` at or beneath the object the `if` judged.
  function statesRequirement(error: ErrorObject, errors: ErrorObject[]) {
    return errors.some(other => {
      const requirement = requirementOf(other)
      return (
        requirement !== undefined &&
        (other === error ||
          (error.schemaPath.startsWith(requirement.branch) &&
            error.instancePath.startsWith(other.instancePath)))
      )
    })
  }

  function requiredOnly(branches: Schema[]) {
    return branches.every(
      b => Object.keys(b).length === 1 && Array.isArray(b.required),
    )
  }

  // What the slot or sub-schema a refused shape sits under means: the nearest
  // meaning from `schema` up to its property or def, a sub-schema's
  // `x-meaning` or, where `slots` says, a slot's description (a shorthand's
  // excepted). A same-word sibling's meaning names the other, so a member
  // written in its sibling's place points at it.
  function meaningOf(schema: Schema, slots: boolean) {
    const pointer = pointers.get(schema)
    const segments = pointer ? pointer.split('/').slice(1) : []
    const nodeAt = (n: number) =>
      segments
        .slice(0, n)
        .map(segment => segment.replaceAll('~1', '/').replaceAll('~0', '~'))
        .reduce<unknown>(
          (at, key) =>
            Array.isArray(at)
              ? at[Number(key)]
              : isRecord(at)
                ? at[key]
                : undefined,
          root,
        )
    for (let n = segments.length; n > 0; n--) {
      const node = nodeAt(n)
      const meaning = isRecord(node) ? node['x-meaning'] : undefined
      const description = isRecord(node) ? node.description : undefined
      if (typeof meaning === 'string') {
        return meaning
      }
      if (
        slots &&
        segments[n - 2] === 'properties' &&
        typeof description === 'string' &&
        !description.startsWith('Shorthand for')
      ) {
        return description
      }
      const owner = segments[n - 2]
      if (owner === 'properties' || owner === '$defs') {
        return undefined
      }
    }
    return undefined
  }

  function withMeaning(message: string, schema: Schema, slots = true) {
    const meaning = meaningOf(schema, slots)
    return meaning && !message.includes(meaning)
      ? `${message} — ${meaning}`
      : message
  }

  // Converts ajv's errors at one validation into Problems, recursing into the
  // chosen branch of each failed union so the author sees one diagnosis rather
  // than one per alternative.
  function explain(
    data: unknown,
    errors: ErrorObject[],
    problems: Problem[],
    depth: number,
  ) {
    const covered = new Set<string>()
    const emit = (
      where: string,
      message: string,
      extra: Pick<Problem, 'rule' | 'brief' | 'unknownSetting'> = {},
    ) => {
      const key = `${where}\0${message}`
      if (!covered.has(key)) {
        covered.add(key)
        problems.push({
          level: 'error',
          where,
          message,
          ...extra,
        })
      }
    }
    // A union failure explains everything beneath it; the branch is re-validated
    // on its own so the sub-errors reported for the other branches drop out.
    // A union nested as another's branch at the same path (`number | "auto"`
    // inside a slot's `value | jexl:`) is the outer one's to explain, and never
    // the other way round, or neither is reported.
    const unions = errors.filter(e => e.keyword === 'anyOf')
    const isBranchOf = (u: ErrorObject, e: ErrorObject) =>
      branchesOf(u).some(b => {
        const targets: unknown[] = branchTargets(b)
        return targets.includes(e.parentSchema)
      })
    const shadowed = (e: ErrorObject) =>
      unions.some(
        u =>
          u !== e &&
          (e.instancePath.startsWith(`${u.instancePath}/`) ||
            (e.instancePath === u.instancePath &&
              !(e.keyword === 'anyOf' && isBranchOf(e, u)))),
      )
    for (const error of errors) {
      if (shadowed(error)) {
        continue
      }
      const where = pathOf(error.instancePath)
      const requirement = requirementOf(error)
      if (requirement) {
        emit(join(where, requirement.slot), requirement.message, {
          rule: requirement.id,
        })
      }
      if (error.keyword === 'if' || statesRequirement(error, errors)) {
        continue
      }
      const parent = error.parentSchema as Schema
      if (
        isJexl(error.data) &&
        parent.type !== 'array' &&
        REFUSES_CALLBACK.has(error.keyword) &&
        !(error.keyword === 'anyOf' && branchesOf(error).some(isJexlBranch))
      ) {
        emit(where, refusedCallback(error.data))
        continue
      }
      switch (error.keyword) {
        case 'additionalProperties':
        case 'unevaluatedProperties': {
          const key = String(
            error.params.additionalProperty ?? error.params.unevaluatedProperty,
          )
          const accepted = acceptedKeys(parent)
          emit(
            join(where, key),
            withMeaning(
              unknownKeyMessage(
                key,
                parent,
                accepted,
                typeOf(error.data) === undefined,
              ),
              parent,
              false,
            ),
            {
              brief: unknownKeyBrief(key, parent, accepted),
              unknownSetting: true,
            },
          )
          break
        }
        case 'required':
          emit(
            where,
            missingMessage(String(error.params.missingProperty), parent),
          )
          break
        case 'anyOf': {
          const branches = branchesOf(error)
          const value = error.data
          if (requiredOnly(branches)) {
            emit(
              where,
              `needs one of ${branches.map(b => `"${(b.required as string[])[0]}"`).join(', ')}`,
            )
            break
          }
          const jexlBranch = branches.findIndex(isJexlBranch)
          if (jexlBranch >= 0 && !isJexl(value)) {
            const others = branches.filter((_, i) => i !== jexlBranch)
            emit(
              where,
              `expected ${others.map(describe).join(' or ')} or a "jexl:" expression, got ${JSON.stringify(value)}`,
            )
            break
          }
          if (
            !isRecord(value) &&
            !Array.isArray(value) &&
            branches.every(isScalar)
          ) {
            const brief = `expected ${branches.map(describe).join(' or ')}, got ${JSON.stringify(value)}`
            emit(where, withMeaning(brief, parent), { brief })
            break
          }
          if (depth > 8) {
            emit(where, `does not match any accepted form`)
            break
          }
          const pointer = pointers.get(parent)
          const branch = pickBranch(error, value, errors)
          if (pointer === undefined || branch < 0) {
            emit(where, 'does not match any accepted form')
            break
          }
          const fn = validatorFor(`${pointer}/anyOf/${branch}`)
          if (!fn(value) && fn.errors?.length) {
            const nested: Problem[] = []
            explain(value, fn.errors, nested, depth + 1)
            for (const { where: at, message, ...p } of nested) {
              emit(
                join(where, at).replaceAll('.[', '['),
                at === '' ? withMeaning(message, parent) : message,
                {
                  brief: p.brief ?? (at === '' ? message : undefined),
                  unknownSetting: p.unknownSetting,
                },
              )
            }
          } else {
            emit(where, 'does not match any accepted form')
          }
          break
        }
        case 'pattern':
          emit(
            where,
            /\/CssColor(?:Entry)?\/pattern$/.test(error.schemaPath)
              ? `expected ${describe({ $ref: '#/$defs/CssColor' })}, got ${JSON.stringify(error.data)}`
              : `expected a string matching /${String(parent.pattern)}/, got ${JSON.stringify(error.data)}`,
          )
          break
        case 'type':
        case 'enum':
        case 'const':
        case 'exclusiveMinimum': {
          const brief = `expected ${describe(parent)}, got ${JSON.stringify(error.data)}${bareFieldHint(error.data, parent)}${partHint(error.data, parent)}`
          emit(where, withMeaning(brief, parent), { brief })
          break
        }
        case 'not':
          emit(
            where,
            typeof parent.errorMessage === 'string'
              ? `${JSON.stringify(error.data)} ${parent.errorMessage}`
              : `must not ${describe(parent.not as Schema)}`,
          )
          break
        default:
          emit(where, error.message ?? error.keyword)
      }
    }
  }

  // The problems in `data` against the whole schema, or against one of its
  // definitions by pointer (`/$defs/View` for a session spec's view).
  function schemaProblems(data: unknown, pointer = ''): Problem[] {
    const validate = validatorFor(pointer)
    if (validate(data)) {
      return []
    }
    const problems: Problem[] = []
    explain(data, validate.errors ?? [], problems, 0)
    return problems
  }

  /**
   * Whether `data` has the keys and value types the definition at `pointer`
   * declares, whatever its `requires` entries say of it: the contract a rule
   * list reads a config under, since a load refuses a key or a type and no
   * combination of slots.
   */
  function hasDeclaredShape(data: unknown, pointer: string) {
    const validate = validatorFor(pointer)
    const errors = validate(data) ? [] : (validate.errors ?? [])
    return errors.every(error => statesRequirement(error, errors))
  }

  /**
   * The keys core declares directly under `configuration`. A plugin adds its own
   * beside them, the way `LinearGenomeViewPlugin` is core's.
   */
  const rootConfigurationSlots = new Set(
    Object.keys(defs.RootConfiguration!.properties as Schema),
  )

  /**
   * The keys core declares at the top of a config.json. A plugin's
   * `rootConfigurationSchema` adds its own beside them, the way MsaView's `msa`
   * holds its datasets.
   */
  const configKeys = new Set(Object.keys(root.properties as Schema))
  const configKeyPatterns = Object.keys(
    (root.patternProperties ?? {}) as Schema,
  ).map(pattern => new RegExp(pattern))

  function declaresConfigKey(key: string) {
    return configKeys.has(key) || configKeyPatterns.some(re => re.test(key))
  }

  function hasSchemaDefinition(name: string) {
    return Object.hasOwn(defs, name)
  }

  return {
    schemaProblems,
    hasDeclaredShape,
    rootConfigurationSlots,
    configKeys,
    declaresConfigKey,
    hasSchemaDefinition,
    configSchemaUrl: schemaId,
  }
}

export type SchemaValidator = ReturnType<typeof createSchemaValidator>

export const coreSchemaValidator = createSchemaValidator(configJsonSchema)

export const {
  schemaProblems,
  rootConfigurationSlots,
  configKeys,
  declaresConfigKey,
  hasSchemaDefinition,
  configSchemaUrl,
} = coreSchemaValidator
