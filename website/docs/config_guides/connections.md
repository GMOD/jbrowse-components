---
title: Connections
description:
  Connection config for UCSC/JB2 track hubs and JBrowse 1 data directories, and
  how connections are stored in config vs. the session
guide_category: Core configuration
---

A connection makes an external hub's tracks available in the track selector
without configuring each track by hand. Admin-defined connections go in the
top-level `connections` array. A connection a visitor adds to a JBrowse website
is stored in their session; JBrowse Desktop and the embedded components add it
to the config they opened. The config format is below; the
[Connections user guide](/docs/user_guides/connections) covers in-app behavior.

## Connection config format

Every connection has the [](/docs/config/baseconnection) slots (`type`,
`connectionId`, `name`, and an `assemblyNames` that limits which of a hub's
genomes load, or for JBrowse 1 names its one assembly), plus one location slot
per type. `jbrowse add-connection` writes one from the command line
([CLI reference](/docs/cli#jbrowse-add-connection)).

### UCSC track hub

Points at a hub's `hub.txt` ([](/docs/config/ucsctrackhubconnection)):

```json
{
  "type": "UCSCTrackHubConnection",
  "connectionId": "ucsc_example",
  "name": "UCSC example hub",
  "hubTxtLocation": {
    "uri": "https://example.com/hub.txt"
  }
}
```

### JB2 track hub

Points at another JBrowse 2 `config.json`
([](/docs/config/jb2trackhubconnection)). Its `tracks` become the connection's
track list, and its `assemblies` are added where the session lacks them.
`assemblyNames` lists genomes by name or alias. A track whose type comes from a
plugin this JBrowse does not have is left out, with a warning that names the
type:

```json
{
  "type": "JB2TrackHubConnection",
  "connectionId": "jb2_example",
  "name": "JB2 example hub",
  "configJsonLocation": {
    "uri": "https://example.com/config.json"
  }
}
```

### JBrowse 1 data directory

Points at a JBrowse 1 data directory holding `trackList.json` and `tracks.conf`,
either of which may be absent, and translates its tracks on connect. A JBrowse 1
connection serves one assembly, so `assemblyNames` is required and holds a
single entry ([](/docs/config/jbrowse1connection)):

```json
{
  "type": "JBrowse1Connection",
  "connectionId": "jb1_example",
  "name": "JBrowse 1 data",
  "assemblyNames": ["hg19"],
  "dataDirLocation": {
    "uri": "https://example.com/jbrowse1/data/"
  }
}
```

A track whose label is in more than one file is one track, as in JBrowse 1. The
settings in `tracks.conf` win over `trackList.json`, and an `include`d file over
the one naming it.

#### Migrating a JBrowse 1 instance

[This gist](https://gist.github.com/cmdcolin/2ef875fc19c5f164aad41bd330f1bb37)
converts a directory once: it reads `trackList.json` and `tracks.conf`, follows
their `include`s, and writes the tracks into a JBrowse 2 `config.json` using the
same table as
[`jb1ToJb2.ts`](https://github.com/GMOD/jbrowse-components/blob/main/plugins/legacy-jbrowse/src/JBrowse1Connection/jb1ToJb2.ts).
An unrecognized `storeClass` is matched on the filename, and a format with no
JBrowse 2 equivalent leaves a placeholder track naming it. Check the result with
`jbrowse validate config.json`.

## How connections are stored in a session

<!-- BEGIN GENERATED GOTCHA BaseConnection -->

:::caution Gotcha

JBrowse fetches the hub's track list when the connection loads and holds it in
memory, and does **not** write it into a saved or shared session. The session
stores only the tracks you open or edit (under `connectionTrackConfigs`, keyed
by `trackId`) and a JBrowse 2 hub's search indexes, so a shared session stays
small even for a very large hub.

:::

<!-- END GENERATED GOTCHA BaseConnection -->

## See also

- [Connections user guide](/docs/user_guides/connections)
- [Configuring tracks](/docs/config_guides/tracks)
- [](/docs/config_guides/track_selector)
