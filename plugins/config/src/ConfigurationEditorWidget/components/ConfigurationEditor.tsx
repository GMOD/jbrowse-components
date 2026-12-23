import { useState } from 'react'

import {
  fileLocationSlots,
  getSlotDefinition,
  isConfigurationModel,
  isConfigurationSlot,
  makeSlotFacade,
  plotKeysOf,
  readConfObject,
} from '@jbrowse/core/configuration'
import SanitizedHTML from '@jbrowse/core/ui/SanitizedHTML'
import { getEnv } from '@jbrowse/core/util'
import { makeStyles } from '@jbrowse/core/util/tss-react'
import { getIdentifier, getMembers } from '@jbrowse/mobx-state-tree'
import DataObjectIcon from '@mui/icons-material/DataObject'
import ExpandLessIcon from '@mui/icons-material/ExpandLess'
import ExpandMoreIcon from '@mui/icons-material/ExpandMore'
import { Button, Typography } from '@mui/material'
import { observer } from 'mobx-react'

import SettingsJsonDialog from './SettingsJsonDialog.tsx'
import SlotEditor from './SlotEditor.tsx'
import TrackBasics, { BASIC_SLOTS } from './TrackBasics.tsx'
import TrackFiles from './TrackFiles.tsx'

import type { AnyConfigurationModel } from '@jbrowse/core/configuration'

const useStyles = makeStyles()(theme => ({
  root: {
    padding: theme.spacing(1),
  },
  track: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'stretch',
    gap: theme.spacing(2),
    padding: theme.spacing(2),
  },
  toggle: {
    alignSelf: 'flex-start',
  },
  heading: {
    marginBlock: theme.spacing(2, 1),
  },
  note: {
    marginBottom: theme.spacing(2),
  },
}))

// A schema's own slots, without its sub-schemas or the ones it flags
// `advanced`; the JSON editor holds everything else.
function formSlots(schema: AnyConfigurationModel, omit: string[] = []) {
  return Object.keys(getMembers(schema).properties).filter(
    name =>
      !omit.includes(name) &&
      isConfigurationSlot(schema, name) &&
      !getSlotDefinition(schema, name).advanced,
  )
}

// the same member of the base config, which a reset returns to
function inBase(base: AnyConfigurationModel | undefined, name: string) {
  const member: unknown = base?.[name]
  return isConfigurationModel(member) ? member : undefined
}

function subSchemas(schema: AnyConfigurationModel) {
  return Object.keys(getMembers(schema).properties).flatMap(name => {
    const member: unknown = schema[name]
    return isConfigurationModel(member) ? [[name, member] as const] : []
  })
}

function fileSlotNames(schema: AnyConfigurationModel) {
  return formSlots(schema).filter(name =>
    ['fileLocation', 'maybeFileLocation'].includes(
      getSlotDefinition(schema, name).type,
    ),
  )
}

const Slots = observer(function Slots({
  schema,
  base,
  omit,
}: {
  schema: AnyConfigurationModel
  base?: AnyConfigurationModel
  omit?: string[]
}) {
  return formSlots(schema, omit).map(name => (
    <SlotEditor key={name} slot={makeSlotFacade(schema, name, base)} />
  ))
})

const Section = observer(function Section({
  title,
  nested = false,
  children,
}: {
  title: string
  nested?: boolean
  children: React.ReactNode
}) {
  const { classes } = useStyles()
  return (
    <>
      <Typography
        variant={nested ? 'subtitle1' : 'h6'}
        className={classes.heading}
      >
        {title}
      </Typography>
      {children}
    </>
  )
})

// Where the data comes from: the config's own adapter, and the adapter of
// each sub-schema holding one (an assembly's `sequence` and `refNameAliases`).
function dataSources(
  target: AnyConfigurationModel,
  base: AnyConfigurationModel | undefined,
) {
  return [
    ['Data', target, base] as const,
    ...subSchemas(target).map(
      ([name, schema]) => [name, schema, inBase(base, name)] as const,
    ),
  ].flatMap(([title, schema, schemaBase]) => {
    const adapter: unknown = schema.adapter
    return isConfigurationModel(adapter)
      ? [{ title, adapter, base: inBase(schemaBase, 'adapter') }]
      : []
  })
}

// An adapter's slots and those of its sub-schemas (a BAM's `index`), without
// the file locations where `TrackFiles` draws those
const DataSection = observer(function DataSection({
  title,
  adapter,
  base,
  omitFiles = false,
}: {
  title: string
  adapter: AnyConfigurationModel
  base?: AnyConfigurationModel
  omitFiles?: boolean
}) {
  const omitted = (schema: AnyConfigurationModel) =>
    omitFiles ? fileSlotNames(schema) : []
  const own = formSlots(adapter, omitted(adapter))
  const subs = subSchemas(adapter).filter(
    ([, sub]) => formSlots(sub, omitted(sub)).length,
  )
  return own.length || subs.length ? (
    <Section title={title}>
      <Slots schema={adapter} base={base} omit={omitted(adapter)} />
      {subs.map(([name, sub]) => (
        <Section key={name} title={name} nested>
          <Slots schema={sub} base={inBase(base, name)} omit={omitted(sub)} />
        </Section>
      ))}
    </Section>
  ) : null
})

// The display drawn in the view the editor was opened from. Its plot settings
// are what "Edit plot..." edits, so the form leaves them to it.
const DisplaySection = observer(function DisplaySection({
  display,
  base,
}: {
  display: AnyConfigurationModel
  base?: AnyConfigurationModel
}) {
  const { classes } = useStyles()
  const plotKeys = plotKeysOf(display)
  const { pluginManager } = getEnv(display)
  const displayType = pluginManager.displayTypes.has(display.type)
    ? pluginManager.getDisplayType(display.type)
    : undefined
  return (
    <Section title={`Display: ${displayType?.displayName ?? display.type}`}>
      {plotKeys.length ? (
        <Typography
          variant="body2"
          color="text.secondary"
          className={classes.note}
        >
          What the display draws (color, grouping, filters) is under the track
          menu&apos;s Advanced → Edit plot...
        </Typography>
      ) : null}
      <Slots schema={display} base={base} omit={plotKeys} />
    </Section>
  )
})

function activeDisplay(
  target: AnyConfigurationModel | undefined,
  displayId: string | undefined,
) {
  const displays: unknown =
    displayId === undefined ? undefined : target?.displays
  return Array.isArray(displays)
    ? (displays as AnyConfigurationModel[]).find(
        display => getIdentifier(display) === displayId,
      )
    : undefined
}

const JsonButton = observer(function JsonButton({
  target,
}: {
  target: AnyConfigurationModel
}) {
  const [editing, setEditing] = useState(false)
  return (
    <>
      <Button
        variant="outlined"
        startIcon={<DataObjectIcon />}
        onClick={() => {
          setEditing(true)
        }}
      >
        Edit as JSON...
      </Button>
      {editing ? (
        <SettingsJsonDialog
          target={target}
          handleClose={() => {
            setEditing(false)
          }}
        />
      ) : null}
    </>
  )
})

/**
 * A track's name, description, category and files, with every other form
 * field behind "More settings". A track with no file of its own (GC content,
 * CRISPR guides) or whose files are inside another setting (a multi-bigWig's)
 * is its adapter's settings, so those stay in view.
 */
const TrackEditor = observer(function TrackEditor({
  target,
  base,
  display,
  displayBase,
}: {
  target: AnyConfigurationModel
  base?: AnyConfigurationModel
  display?: AnyConfigurationModel
  displayBase?: AnyConfigurationModel
}) {
  const { classes } = useStyles()
  const [more, setMore] = useState(false)
  const adapter: unknown = target.adapter
  const adapterBase = inBase(base, 'adapter')
  const files = isConfigurationModel(adapter)
    ? fileLocationSlots(adapter, adapterBase)
    : []
  const data = isConfigurationModel(adapter) ? (
    <DataSection title="Data" adapter={adapter} base={adapterBase} omitFiles />
  ) : null
  const hasFile = files.some(({ slot }) => slot.type === 'fileLocation')
  return (
    <div className={classes.track} data-testid="configEditor">
      <TrackBasics target={target} base={base} />
      {isConfigurationModel(adapter) && files.length ? (
        <TrackFiles adapter={adapter} files={files} />
      ) : null}
      {hasFile ? null : <div>{data}</div>}
      <Button
        className={classes.toggle}
        aria-expanded={more}
        endIcon={more ? <ExpandLessIcon /> : <ExpandMoreIcon />}
        onClick={() => {
          setMore(!more)
        }}
      >
        More settings
      </Button>
      {more ? (
        <div>
          <Slots schema={target} base={base} omit={BASIC_SLOTS} />
          {hasFile ? data : null}
          {display ? (
            <DisplaySection display={display} base={displayBase} />
          ) : null}
          <JsonButton target={target} />
        </div>
      ) : null}
    </div>
  )
})

// an assembly's or a connection's form
const ConfigEditor = observer(function ConfigEditor({
  target,
  base,
}: {
  target: AnyConfigurationModel
  base?: AnyConfigurationModel
}) {
  const { classes } = useStyles()
  const name = readConfObject(target, 'name') as string | undefined
  return (
    <div className={classes.root} data-testid="configEditor">
      {name ? (
        <Typography variant="h5">
          <SanitizedHTML html={name} />
        </Typography>
      ) : null}
      <Section title="General">
        <Slots schema={target} base={base} />
      </Section>
      {dataSources(target, base).map(source => (
        <DataSection key={source.title} {...source} />
      ))}
      <JsonButton target={target} />
    </div>
  )
})

/**
 * A short form over the settings most edits touch. "Edit as JSON..." holds the
 * whole config, every nested and advanced setting included. With a `base`, a
 * slot's reset returns it to the base's value.
 */
const ConfigurationEditor = observer(function ConfigurationEditor({
  model,
}: {
  model: {
    target?: AnyConfigurationModel
    base?: AnyConfigurationModel
    expandedDisplayId?: string
  }
}) {
  const { target, base, expandedDisplayId } = model
  if (!target) {
    return <Typography>No configuration target</Typography>
  }
  // remounts the fields for another target, which reuses this widget
  const key = getIdentifier(target) ?? undefined
  return target.trackId === undefined ? (
    <ConfigEditor key={key} target={target} base={base} />
  ) : (
    <TrackEditor
      key={key}
      target={target}
      base={base}
      display={activeDisplay(target, expandedDisplayId)}
      displayBase={activeDisplay(base, expandedDisplayId)}
    />
  )
})

export default ConfigurationEditor
