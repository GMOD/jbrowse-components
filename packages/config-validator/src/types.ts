import type { FieldPreset } from './markRules/colorScale.ts'
import type { KeyedWrites } from '@jbrowse/add-track-core'

// Shape of the generated config manifest (configManifest.generated.ts), which
// scripts/generateConfigManifest.ts reads out of the live ConfigurationSchema
// objects. Declared here rather than inferred from the generated file so the
// generator and the validator agree on a contract, and a generator change that
// drops a field is a type error rather than a silent behaviour change.

/** One field's defaults in a color channel's `fieldPresets`, a partial channel (core's `FieldPreset`). */
export type FieldPresetEntry = FieldPreset<string>

/**
 * A schema's `misnamed` words, each to the path it means, or to the paths
 * where it could mean either (`rowColor`: `rows.colors` or `rows.color`).
 */
export type Misnamed = Readonly<Record<string, string | readonly string[]>>

export interface SlotEntry {
  name: string
  /** MST's own name for the slot type, e.g. `(JexlString | number)` */
  type: string
  /** present when the slot is a nested sub-schema (adapter.index and friends) */
  subSlots?: SlotEntry[]
  /**
   * A frozen slot holding an adapter config (`adapter`) or a list of them
   * (`adapter[]`), the slot definition's `holds`.
   */
  holds?: 'adapter' | 'adapter[]'
  /** The capability every adapter a `holds` slot takes must declare. */
  capability?: string
  /**
   * A sub-schema slot: the keys an older release wrote inside it that its
   * `retired` still moves.
   */
  legacyKeys?: string[]
  /** A sub-schema slot: the legacy keys whose value lands in no slot. */
  droppedKeys?: string[]
  /** A sub-schema slot: the schema's name, its config reference page. */
  schema?: string
  /**
   * A sub-schema slot: how a settings bag writes it, member by member,
   * replaced whole, or member by member with the keyed members unset when
   * the field they name changes (the schema's `writes` option).
   */
  writes?: 'whole' | 'members' | KeyedWrites
  /**
   * A list of sub-schemas that draws these entries until a config writes its
   * own (a display's default plot), which the rules read where the slot is
   * unwritten.
   */
  defaultEntries?: unknown[]
  /**
   * A sub-schema slot: the member a bare string, number or list written in its
   * place lifts into, by the schema's `shorthand` option (`color: "red"` is
   * `color: { value: "red" }`, a width's `size: 3` is `{ value: 3 }`).
   */
  shorthand?: Partial<Record<'string' | 'number' | 'list', string>>
  /**
   * A sub-schema slot: the words a reader writes in place of a member, each
   * to the path from the sub-schema it means (the schema's `misnamed`).
   */
  misnamed?: Misnamed
  /**
   * A color object: each field's defaults, `*` for any other field — the
   * scale while `scale` is unset and the members it reads while unwritten
   * (the schema's `fieldPresets` option).
   */
  fieldPresets?: Readonly<Record<string, FieldPresetEntry>>
  /** A color object's `field` while a config leaves it unwritten (Hi-C's `count`). */
  fieldDefault?: string
  impliedField?: string
  /** A value axis's scale: the name of its outlier-fence slot. */
  scaleFence?: string
  /** A `stringArray` slot whose schema reads a bare string as a list of one. */
  liftsString?: true
  /** A `stringArray` slot whose schema carries a number written in it as a string. */
  liftsNumbers?: true
  /**
   * A file-location slot whose schema reads a bare string as `{ uri }`
   * (`htsgetBase: "https://…"`). Not a `shorthandKeys` entry: the lift widens a
   * slot the schema declares rather than adding one.
   */
  liftsUri?: true
  /**
   * A list of field predicates whose display computes a `jexl:` entry; a
   * predicate list without it refuses one.
   */
  expressions?: true
}

export interface TypeEntry {
  slots: SlotEntry[]
  /**
   * Keys no current schema declares but that this schema's own
   * preProcessSnapshot lifts into current slots. A config using one loads
   * correctly, so these are reported as stale rather than wrong.
   */
  legacyKeys?: string[]
  /** The legacy keys whose value is read by nothing, and lands in no slot. */
  droppedKeys?: string[]
  /** The slot paths each other legacy key's value lands in. */
  movedKeys?: Record<string, string[]>
  /**
   * Per enum slot, values the current enum no longer spells but that this
   * schema's preProcessSnapshot still rewrites (`showLabels: false`). A config
   * using one loads correctly, so these are reported as stale rather than wrong.
   */
  legacyValues?: Record<string, unknown[]>
  /**
   * Adapters only: keys `normalizeSnapshot` expands, so `{type, uri}` is valid
   * even though the schema declares `bamLocation`.
   */
  shorthandKeys?: string[]
  /** Adapters only: the type's `adapterCapabilities`, where it declares any. */
  capabilities?: string[]
  /**
   * The words a reader writes in place of a slot, each to the path from this
   * entry it means (`rowHeight` to `rows.step`), the schema's `misnamed`.
   */
  misnamed?: Misnamed
  /** Tracks only: the display types this track offers. */
  displayTypes?: string[]
  /**
   * Tracks only: the display types, retired names included, that the track's
   * preprocessing removes from its `displays`, so the entry is never read.
   */
  droppedDisplays?: string[]
  /** Old type names this type still answers to. */
  aliases?: string[]
  /**
   * Displays only: the MST properties of the display's state model — what a
   * display node inside a saved session (or a `defaultSession`) may carry. A
   * config slot is NOT among them: the session snapshot instantiates the state
   * model, which drops a key it does not declare.
   */
  stateModelProps?: string[]
}

export type TypeGroup = Record<string, TypeEntry>

/**
 * A view type, which has no ConfigurationSchema at all — a view carries its
 * settings as MST state, so the two entries below are the whole accepted set
 * and anything else written on a session's view object is dropped.
 */
export interface ViewEntry {
  /** the MST properties of the view's state model */
  stateModelProps: string[]
  /**
   * The keys the view's `defineLaunchKeys` registration publishes: settings a
   * launcher resolves rather than MST — `assembly`, `loc`, `tracks`. Empty for
   * a view that registers none, which then takes declared properties only.
   */
  launchKeys: string[]
  /** legacy spellings the view's own preProcessSnapshot converts */
  passThrough?: string[]
  /**
   * Booleans that moved into a part: each old key to the member it is written
   * as now, `inverted` where the old name negated it.
   */
  respelled?: Record<
    string,
    { to: string; inverted?: boolean; prerelease?: boolean }
  >
  /** Old type names this view still answers to. */
  aliases?: string[]
  /**
   * Where the view's preprocessor moves a built track snapshot written on its
   * own `tracks` (`levels[0].tracks`), for a view whose current form keeps
   * them elsewhere.
   */
  builtTracksAt?: string
}

export type ViewGroup = Record<string, ViewEntry>

export interface ConfigManifest {
  adapters: TypeGroup
  tracks: TypeGroup
  displays: TypeGroup
  textSearchAdapters: TypeGroup
  connections: TypeGroup
  internetAccounts: TypeGroup
  views: ViewGroup
  /** The root `configuration` schema, as `RootConfiguration`. */
  configuration: TypeGroup
  /**
   * Legacy display-instance keys product-core's sessionMigrations still lifts
   * onto the config slots that replaced them, keyed by the display type they
   * apply to (`*` = any). A session carrying one loads correctly, so it is
   * reported as stale rather than as a dead setting.
   */
  migratedDisplayKeys: Record<string, string[]>
}

export type ProblemLevel = 'error' | 'warning'

export type ProblemKind =
  | 'unknownSetting'
  | 'unknownAssembly'
  | 'unknownFile'
  | 'stillLoads'

export interface Problem {
  level: ProblemLevel
  /** JSON-ish path into the config, e.g. `tracks[3].adapter.bamLocation` */
  where: string
  message: string
  /**
   * The stable id of the rule that found it, where one states the problem: a
   * schema's `requires` entry or a display's rule list. The text may be
   * reworded; this is what a caller keys on.
   */
  rule?: string
  /**
   * What is wrong and what was likely meant, for the add-track form, where
   * `message` says more than that. The command prints `message` alone.
   */
  brief?: string
  /**
   * What the add-track form decides on, where a session knows more than a
   * config says: a setting nothing declares, an assembly or file type a plugin
   * or connection may supply, or an old form that loads as it is.
   */
  kind?: ProblemKind
}

export interface ValidationResult {
  problems: Problem[]
  notes: string[]
  errorCount: number
  warningCount: number
}
