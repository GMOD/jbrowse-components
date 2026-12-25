---
title: config.json format
description: Overall structure and key fields of the config.json file
guide_category: Core configuration
---

`config.json` lists the genomes and data files a JBrowse shows, and how they
look. The [`@jbrowse/cli`](/docs/cli) commands write it for you
([](/docs/quickstart_web)). Edit it by hand to change how a track looks, or to
add a setting that has no command.

A whole config, with one assembly and one track:

```json
{
  "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
  "assemblies": [
    {
      "name": "hg38",
      "uri": "https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz",
      "refNameAliases": {
        "uri": "https://jbrowse.org/genomes/GRCh38/hg38_aliases.txt"
      }
    }
  ],
  "tracks": [
    {
      "trackId": "hg38_genes",
      "name": "RefSeq genes",
      "uri": "https://jbrowse.org/genomes/GRCh38/ncbi_refseq/GCA_000001405.15_GRCh38_full_analysis_set.refseq_annotation.sorted.gff.gz"
    }
  ]
}
```

To try it, save it as `config.json` in a new JBrowse folder
([](/docs/config_guides/deploying#the-minimal-deployment)) and reload the page.
The next two guides take this config apart:

- [](/docs/config_guides/assemblies): each genome, and the names its chromosomes
  go by in other files.
- [](/docs/config_guides/tracks): each data file drawn on a genome, and how it
  is drawn.

A `uri` is a URL or a path relative to `config.json`. The other fields are
optional:

| Field                         | Holds                                         | Guide                                   |
| ----------------------------- | --------------------------------------------- | --------------------------------------- |
| `connections`                 | a list of track hubs                          | [](/docs/config_guides/connections)     |
| `plugins`                     | a list of plugins to load                     | [](/docs/config_guides/plugins)         |
| `internetAccounts`            | a list of logins for data on other servers    | [](/docs/config_guides/authentication)  |
| `aggregateTextSearchAdapters` | a list of gene name indexes                   | [](/docs/config_guides/text_searching)  |
| `defaultSession`              | the view a visitor sees first                 | [](/docs/config_guides/default_session) |
| `preConfiguredSessions`       | a list of named sessions                      | [](/docs/config_guides/default_session) |
| `configuration`               | settings for the whole app, such as its theme | [](/docs/config/jbrowseconfiguration)   |

Every slot of every track, display and adapter type is in the generated
[config reference](/docs/config), one page per type. On JBrowse Desktop a saved
session is this same format in a `.jbrowse` file.

## Checking a config with jbrowse validate

**JBrowse loads a config without the keys it does not recognize.** The track
still appears, and a misspelled setting shows only as a color, height or filter
that does nothing and a message in the browser console.
[`jbrowse validate`](/docs/cli#jbrowse-validate) finds these before anyone opens
the config, without reading any data file. On a config with three mistakes:

```bash
jbrowse validate myconfig.json
```

```text output
error: tracks[0].adapter.bamLocatoin: unknown slot "bamLocatoin" — did you mean "bamLocation"? — BamAdapter takes type, bamLocation, index, fetchSizeLimit, uri, baseUri and csi; JBrowse warns on the console and loads without it, so this setting does nothing
error: tracks[0].assemblyNames: assembly "hg19" is not defined in this config, and no connection here supplies one — though a connection added at runtime can — did you mean "hg38"?
error: defaultSession.views[0].tracks[0]: trackId "sample_bem" is not defined in this config — did you mean "sample_bam"?

3 error(s), 0 warning(s) in myconfig.json
```

It exits non-zero on errors, so a deploy script can stop on one, and `--json`
prints machine-readable output. See [](/docs/agents) if an AI assistant is
writing the config.

## The schema, in an editor

The checks `jbrowse validate` runs are also published as a JSON Schema at
`https://jbrowse.org/jb2/schema/v5/config.json`, generated from the JBrowse type
registry. With the `$schema` line of the config above, an editor such as VS Code
completes type names, slot names and enum members, shows each slot's description
and default on hover, and underlines a key JBrowse would drop.

- `v5` is the JBrowse major version the schema describes. The file regenerates
  with each release.
- `jbrowse validate` runs the schema first and adds what a schema cannot see,
  such as a session naming a `trackId` that no track defines.
- A type a plugin registers is not in the schema, so its keys pass unchecked.
- A `frozen` slot, such as the alignments display's `modifications`, passes with
  any JSON value. Its description lists what it takes.
- A view of a session spec, as in a `&session=spec-` URL, validates against
  `#/$defs/View` inside the same file.

## A config in an embedded component

The [embedded components](/docs/embedded_components) take the config at runtime.
`@jbrowse/react-app2` takes the whole object, as
`await createViewStateAsync({ config })`. `@jbrowse/react-linear-genome-view2`
takes the parts of it that one view needs:

```js
const state = createViewState({
  assemblies: config.assemblies,
  tracks: config.tracks,
})
```

## See also

- [](/docs/automating)
- [](/docs/config_guides/deploying)
- [`@jbrowse/cli` command reference](/docs/cli)
