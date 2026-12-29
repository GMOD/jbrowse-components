---
title: Track hubs and connections
description:
  Open a UCSC track hub, another JBrowse's config or a JBrowse 1 directory in
  JBrowse, or hand someone a link that opens a hub with &hubURL=
guide_category: General usage
search_tags: ucsc ensembl
---

A track hub is a list of tracks someone else hosts. JBrowse opens one as a
**connection**: its tracks join the track selector under the hub's name, with
nothing to download. Three kinds open this way:

| Connection type | Address to give it                                                                             |
| --------------- | ---------------------------------------------------------------------------------------------- |
| UCSC Track Hub  | The `hub.txt` of a [UCSC hub](https://genome.ucsc.edu/goldenPath/help/hgTrackHubHelp.html)     |
| JB2 Track Hub   | The `config.json` of another JBrowse 2 site                                                    |
| JBrowse 1 Data  | The JBrowse 1 data directory holding `trackList.json`, such as `https://myhost/jbrowse1/data/` |

## Opening a connection

- Choose **File → Open connection...**, or **Add connection...** in the track
  selector's ☰ menu.
- Pick the connection type and click **Next**.
- Give the connection a name and the address from the table above. A JBrowse 1
  directory also needs the name of the genome it belongs to, in `assemblyNames`.
- Click **Connect**.

The hub gets a category of its own in the track selector, below your other
tracks. If its address cannot be read, JBrowse shows the error and does not keep
the connection.

<Tour name="user_guides/open_connection" caption="Connect to a hosted set of human tracks yourself, with each step pointed out in JBrowse." />

To add one to a site's `config.json` instead, use
[`jbrowse add-connection`](/docs/cli#jbrowse-add-connection) or
[write the entry](/docs/config_guides/connections):

```bash
# UCSC track hub
jbrowse add-connection https://example.com/hub.txt \
  --type UCSCTrackHubConnection \
  --name "My Hub"

# JBrowse 1 data directory
jbrowse add-connection https://myhost/jbrowse1/data/ \
  --type JBrowse1Connection \
  --assemblyNames hg19 \
  --name "JBrowse 1 data"
```

## Opening a UCSC hub {#ucsc-track-hub-url-format}

The [UCSC Public Hub directory](https://genome.ucsc.edu/cgi-bin/hgHubConnect)
lists public hubs. Copy the address in its "URL" column, which ends in
`hub.txt`:

```text
https://hgdownload.soe.ucsc.edu/hubs/GCA/009/914/755/GCA_009914755.4/hub.txt
```

There are two sorts of hub:

- **An assembly hub** includes its genomes, and JBrowse adds the ones you do not
  have.
- **A track hub** has tracks for a genome it only names, such as `hg38`. Its
  tracks appear once your JBrowse has a genome with that name or alias.

`assemblyNames` in the connection form limits which of the hub's genomes load.

Subgroups of a composite track, such as cell line or antibody, become columns
and filters in the [track table](/docs/user_guides/basic_usage#track-table). The
rest of a track's hub settings are under `ucsc` in its About dialog.

## Opening a hub from a link {#opening-a-hub-by-url}

The `&hubURL=` parameter opens a UCSC hub in JBrowse Web for whoever clicks the
link:

```text
https://jbrowse.org/code/jb2/main/?config=none&hubURL=https://example.com/hub.txt
```

[This link](https://jbrowse.org/code/jb2/main/?config=none&hubURL=https://hgdownload.soe.ucsc.edu/hubs/GCF/019/202/715/GCF_019202715.1/hub.txt)
opens a genome from UCSC's GenArk collection.

- **`config=none`** is for an assembly hub, which brings its own genome. For a
  track hub, give a [config](/docs/urlparams#config) that has the genome, and
  the hub's tracks are added to it:
  `?config=myconfig.json&hubURL=https://example.com/hub.txt`
- **A place:** a hub of one genome opens where its `defaultPos` says. To open
  anywhere else, or a hub of several genomes, add
  [`&assembly=`](/docs/urlparams#assembly) with the hub's own ID for the genome,
  and [`&loc=`](/docs/urlparams#loc):
  `?config=none&hubURL=https://example.com/hub.txt&assembly=GCF_019202715.1&loc=chr1:1-100000`
- **Tracks:** `&tracks=` turns on tracks by their ID in the hub. It needs
  `&assembly=` too.
- **Several hubs:** separate their addresses with commas.

The session takes the hub's `shortLabel` as its name.

## Reopening and removing

A saved or shared session holds the tracks you opened from a hub, so they come
back without reading the hub again. The rest of the hub loads when you expand
its category.

To remove a connection, choose **Delete connection...** in the menu on its row
of the track selector. On a website, visitors can remove the connections they
added, and an admin can remove any.

## When a hub loads in part

JBrowse shows a message naming what it skipped:

- **Left out tracks of a type this JBrowse has no plugin for:** install the
  plugin that adds the type from the
  [plugin store](/docs/user_guides/plugin_store), then reload.
- **Skipped data from these assemblies:** the hub has tracks for a genome your
  JBrowse lacks. Add the genome, then expand the connection again.
- **Could not read the tracks of these assemblies:** the hub's track list for
  that genome (its `trackDb` file) did not download. Its other genomes loaded.
- **Could not read these included files:** part of a track list did not
  download, so the tracks in that file are missing.

## See also

- [Configuring connections](/docs/config_guides/connections)
- [URL parameters: &hubURL=](/docs/urlparams#huburl)
- [Searching a hub by name](/docs/config_guides/text_searching#track-hubs)
