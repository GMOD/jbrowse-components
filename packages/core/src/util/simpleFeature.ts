/**
 * Abstract feature object
 */
export interface Feature {
  /**
   * Get a piece of data about the feature.  All features must have
   * 'start' and 'end', but everything else is optional.
   */
  get(name: 'refName'): string
  get(name: 'name' | 'type' | 'id' | 'source'): string | undefined
  get(name: 'start' | 'end'): number
  get(name: 'phase'): 0 | 1 | 2 | undefined
  get(name: 'strand'): -1 | 0 | 1 | undefined
  get(name: 'score'): number | undefined
  get(name: 'subfeatures'): Feature[] | undefined

  get(name: string): unknown
  /**
   * Get the unique ID of this feature.
   */
  id(): string

  /**
   * Get this feature's parent feature, or undefined if none.
   */
  parent?: () => Feature | undefined

  /**
   * Get an array of child features, or undefined if none.
   */
  children?: () => Feature[] | undefined

  /**
   * Convert to JSON
   */
  toJSON(): SimpleFeatureSerialized
}

// brand carried by jexlFeatureProxy so the real feature can be recovered from a
// proxy whose properties all resolve to data values
const featureTarget = Symbol('featureTarget')

interface MaybeProxiedFeature {
  [featureTarget]?: Feature
}

export function isFeature(thing: unknown): thing is Feature {
  return (
    typeof thing === 'object' &&
    thing !== null &&
    typeof (thing as Feature).get === 'function' &&
    (typeof (thing as Feature).id === 'function' || featureTarget in thing)
  )
}

/**
 * Recover the underlying feature from a jexlFeatureProxy, or return a raw
 * feature untouched. Needed by callers that want the feature's methods
 * (`id()`, `parent()`) rather than the data value the proxy resolves a
 * property to.
 */
export function unwrapFeature(feature: Feature & MaybeProxiedFeature): Feature {
  return feature[featureTarget] ?? feature
}

/** The properties `jexlFeatureProxy` answers itself, rather than as fields. */
export const PROXY_NAMES: ReadonlySet<string> = new Set([
  'parent',
  'uniqueId',
  'get',
  'toJSON',
])

// one handler for every proxy, since a proxy is built per feature drawn
const proxyHandler: ProxyHandler<Feature> = {
  has(target, prop) {
    return prop === featureTarget || Reflect.has(target, prop)
  },
  get(target, prop) {
    switch (prop) {
      case featureTarget: {
        return target
      }
      case 'get': {
        return target.get.bind(target)
      }
      case 'toJSON': {
        return target.toJSON.bind(target)
      }
      case 'uniqueId': {
        return target.id()
      }
      // a feature with no `toString` field, a GFF3's, could not be compared
      // with text
      case Symbol.toPrimitive: {
        return () => '[object Object]'
      }
      case 'parent': {
        const p = target.parent?.()
        return p ? jexlFeatureProxy(p) : undefined
      }
      default: {
        return typeof prop === 'string'
          ? jexlFieldValue(target, prop)
          : Reflect.get(target, prop)
      }
    }
  },
}

/**
 * Wrap a feature so jexl callbacks can read attributes as plain properties
 * (`feature.score`) instead of `get(feature,'score')`. jexl never calls a
 * feature's methods: `feature.id()` calls the registered function `id`, and
 * reading a method gives undefined. So attributes resolve to values: any
 * property (including `id`, i.e. a data field such as a GFF3 `ID=`) is
 * forwarded to `feature.get(name)` where a SimpleFeature keeps its data.
 * Exceptions:
 * `parent` resolves to the parent feature and `subfeatures` to the children
 * (each re-wrapped so `feature.parent.type` and
 * `any(feature.subfeatures, c => c.type == 'CDS')` work), `uniqueId` to the
 * feature's identity (`id()`) so it reads the same whether or not the feature
 * happens to keep a uniqueId in its data, and `get`/`toJSON` stay callable
 * methods so the legacy `get(feature,'x')`/`getTag(feature,'x')` forms and
 * serialization still work. JavaScript calling the proxy's `get` gets raw
 * children. The `parent`/`id` jexl functions unwrap the proxy (see jexl.ts).
 */
export function jexlFeatureProxy(
  feature: Feature & MaybeProxiedFeature,
): Feature {
  return feature[featureTarget] ? feature : new Proxy(feature, proxyHandler)
}

// Keyed by the array a feature hands back, so an expression that scans a gene's
// children once per exon wraps them once.
const wrappedChildren = new WeakMap<readonly unknown[], unknown[]>()

/**
 * A field as a jexl expression reads it: `feature.get(name)`, with the child
 * features of `subfeatures` wrapped in `jexlFeatureProxy`.
 */
export function jexlFieldValue(feature: Feature, name: string): unknown {
  const value: unknown = feature.get(name)
  if (name !== 'subfeatures' || !Array.isArray(value)) {
    return value
  }
  let wrapped = wrappedChildren.get(value)
  if (!wrapped) {
    wrapped = value.map((child: unknown) =>
      isFeature(child) ? jexlFeatureProxy(child) : child,
    )
    wrappedChildren.set(value, wrapped)
  }
  return wrapped
}

function isProxied(value: unknown): value is Feature {
  return typeof value === 'object' && value !== null && featureTarget in value
}

/**
 * What an expression answered, with every feature in it unwrapped, for a caller
 * that keeps the value as data: a proxy has no callable `id()` and cannot be
 * posted to a worker. Made per expression, since only one naming `subfeatures`
 * can nest features in a list or an object, and any other is spared the walk.
 */
export function jexlResultUnwrapper(expr: string): (value: unknown) => unknown {
  return expr.includes('subfeatures')
    ? unwrapDeep
    : value => (isProxied(value) ? unwrapFeature(value) : value)
}

function unwrapDeep(value: unknown): unknown {
  if (typeof value !== 'object' || value === null) {
    return value
  }
  if (isProxied(value)) {
    return unwrapFeature(value)
  }
  if (Array.isArray(value)) {
    return value.map(unwrapDeep)
  }
  return Object.getPrototypeOf(value) === Object.prototype
    ? Object.fromEntries(
        Object.entries(value).map(([key, v]) => [key, unwrapDeep(v)]),
      )
    : value
}

/**
 * Build the variable bindings a jexl callback evaluates against, wrapping any
 * `Feature`-valued entry in `jexlFeatureProxy` (so `x.attr` reads directly while
 * `get(x,'attr')` still works) and passing everything else through untouched.
 *
 * The single context-construction path shared by config-slot evaluation
 * (`evaluateJexl`) and the filter chain (`SerializableFilterChain`), so which
 * variables a callback can reference — and how a feature is exposed — never
 * depends on which call site invoked it.
 */
export function buildJexlContext(args: Record<string, unknown>) {
  const context: Record<string, unknown> = {}
  for (const key in args) {
    const value = args[key]
    context[key] = isFeature(value) ? jexlFeatureProxy(value) : value
  }
  return context
}

export interface SimpleFeatureArgs {
  /** key-value data, must include 'start' and 'end' */
  data: Record<string, unknown>
  /** optional parent feature */
  parent?: Feature
  /**
   * unique identifier, stringified. the serialized form
   * (SimpleFeatureSerialized) carries it as `uniqueId` instead
   */
  id: string | number
}

// subfeatures do not have to have uniqueId
export interface SimpleFeatureSerializedNoId {
  [key: string]: unknown
  parentId?: string
  start: number
  end: number
  refName: string
  type?: string
  strand?: number
  name?: string
  id?: string | number
  uniqueId?: string
  mate?: { refName: string; start: number; end: number; [key: string]: unknown }
  subfeatures?: SimpleFeatureSerializedNoId[]
}

// base serialized feature has to have a uniqueId
export interface SimpleFeatureSerialized extends SimpleFeatureSerializedNoId {
  uniqueId: string
}

function isSimpleFeatureSerialized(
  args: SimpleFeatureSerialized | SimpleFeatureArgs,
): args is SimpleFeatureSerialized {
  return 'uniqueId' in args
}

// a feature is valid if it has a non-inverted interval, or is a bare reference
// sequence alias record: aliases and no coordinates at all (e.g. what
// FromConfigAdapter yields when used as a refNameAliases adapter). A feature
// that carries coordinates is still validated even if it also happens to have
// an aliases attribute
function validateFeatureData(data: Record<string, unknown>, uniqueId: string) {
  const { aliases, start, end } = data
  const aliasRecord = !!aliases && start === undefined && end === undefined
  if (!aliasRecord) {
    if (typeof start !== 'number' || typeof end !== 'number') {
      throw new Error(
        `invalid feature data for "${uniqueId}", start and end must be numbers. start: ${start} end: ${end}`,
      )
    }
    // written as a negated >= so NaN coordinates are rejected too
    if (!(end >= start)) {
      throw new Error(
        `invalid feature data for "${uniqueId}", end less than start. end: ${end} start: ${start}`,
      )
    }
  }
}

/**
 * Simple implementation of a feature object.
 */
export default class SimpleFeature implements Feature {
  private data: Record<string, unknown>

  private subfeatures?: Feature[]

  private parentHandle?: Feature

  private uniqueId: string

  /**
   * @param args - SimpleFeature args
   *
   * Note: args.data.subfeatures can be an array of these same args,
   * which will be inflated to more instances of this class.
   */
  public constructor(args: SimpleFeatureArgs | SimpleFeatureSerialized) {
    const serialized = isSimpleFeatureSerialized(args)
    if (serialized) {
      this.data = args
    } else {
      this.data = args.data
      // load handle from args.parent (not args.data.parent): a plain args
      // object likely carries a raw parent id rather than a Feature reference
      this.parentHandle = args.parent
    }

    const id = serialized ? args.uniqueId : args.id
    // eslint-disable-next-line @typescript-eslint/no-unnecessary-condition
    if (id === undefined || id === null) {
      throw new Error('SimpleFeature requires an `id` or `uniqueId` attribute')
    }
    this.uniqueId = String(id)

    validateFeatureData(this.data, this.uniqueId)

    this.subfeatures = this.inflateSubfeatures()
  }

  // raw subfeatures arrive as either plain arg objects or already-inflated
  // features; inflate the former into SimpleFeature instances. The result is
  // kept in a separate field so the caller's input data is never mutated
  // (features are effectively immutable).
  //
  // The raw object is handed to the child as-is rather than copied. It used to
  // be spread — `{...f, strand: f.strand ?? this.data.strand}` — which copied
  // every attribute of every node in the subtree in order to set one field
  // that is usually already set. On a GENCODE-shaped 1000-gene tree (26,870
  // nodes, 18 keys each) that spread was 2.8 ms of the 3.8 ms this whole
  // method cost. Strand inheritance now happens where it is read, in `get`,
  // and is baked back into `toJSON` for the deserialized copy that has no
  // parent to inherit from.
  private inflateSubfeatures(): Feature[] | undefined {
    const raw = this.data.subfeatures
    return Array.isArray(raw)
      ? raw.map((f: SimpleFeatureSerializedNoId | Feature, i) =>
          isFeature(f)
            ? f
            : new SimpleFeature({
                id: f.uniqueId ?? `${this.uniqueId}-${i}`,
                data: f,
                parent: this,
              }),
        )
      : undefined
  }

  /**
   * Get a piece of data about the feature.  All features must have
   * 'start' and 'end', but everything else is optional.
   */
  get(name: 'refName'): string
  get(name: 'name' | 'type' | 'id' | 'source'): string | undefined
  get(name: 'start' | 'end'): number
  get(name: 'phase'): 0 | 1 | 2 | undefined
  get(name: 'strand'): -1 | 0 | 1 | undefined
  get(name: 'score'): number | undefined
  get(name: 'subfeatures'): Feature[] | undefined
  get(name: string): unknown
  public get(name: string): unknown {
    switch (name) {
      case 'subfeatures': {
        return this.subfeatures
      }
      case 'parent': {
        return this.parent()
      }
      case 'strand': {
        // a subfeature with no strand of its own inherits its parent's,
        // resolved here rather than copied onto it at construction
        return this.data.strand ?? this.parentHandle?.get('strand')
      }
      default: {
        return this.data[name]
      }
    }
  }

  /**
   * Get an array listing which data keys are present in this feature.
   */
  public tags(): string[] {
    const keys = Object.keys(this.data)
    // an inherited strand is a readable field of this feature without being a
    // key of its data, so name it here too
    return 'strand' in this.data || this.get('strand') === undefined
      ? keys
      : [...keys, 'strand']
  }

  /**
   * Get the unique ID of this feature.
   */
  public id(): string {
    return this.uniqueId
  }

  /**
   * Get this feature's parent feature, or undefined if none.
   */
  public parent(): Feature | undefined {
    return this.parentHandle
  }

  /**
   * Get an array of child features, or undefined if none.
   */
  public children(): Feature[] | undefined {
    return this.subfeatures
  }

  public toJSON(): SimpleFeatureSerialized {
    const d = { ...this.data, uniqueId: this.id() } as SimpleFeatureSerialized
    const p = this.parent()
    if (p) {
      d.parentId = p.id()
      // bake the inherited strand in: the serialized form is what crosses the
      // RPC boundary, and what comes back the other side is reconstructed with
      // no parent handle to inherit from
      const strand = this.get('strand')
      if (strand !== undefined) {
        d.strand = strand
      }
    }
    const c = this.children()
    if (c) {
      d.subfeatures = c.map(child => child.toJSON())
    }
    return d
  }

  public static fromJSON(json: SimpleFeatureSerialized) {
    return new SimpleFeature({ ...json })
  }
}
