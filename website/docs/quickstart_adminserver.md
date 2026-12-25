---
title: JBrowse CLI admin server
description:
  Configure assemblies and tracks through a browser GUI that writes config.json
  for you
---

`jbrowse admin-server` serves your JBrowse folder on your own computer in admin
mode, where the assemblies, tracks and connections you add in the browser are
written to `config.json`. The writes stop when you stop the server.

:::caution

Use the admin server for an occasional edit, **never in production**: anyone
with its link can change your config. To build a config from scratch, start with
the [web quick start](/docs/quickstart_web).

:::

## Prerequisites

- The JBrowse CLI and a folder made by `jbrowse create`, both from
  [Install and run](/docs/quickstart_web#install-and-run)

## Starting JBrowse 2 admin server

From inside your JBrowse folder:

```bash
jbrowse admin-server
```

```text output
Admin server started on 127.0.0.1:9090

To access the admin interface, open your browser to:
http://localhost:9090?adminKey=a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6&config=config.json

Admin key: a1b2c3d4e5f6a7b8c9d0e1f2a3b4c5d6
Config file: config.json

To stop the server, press Ctrl+C
```

Open the printed link in your browser. The menu bar has an **Admin** menu, which
other visitors never see.

## Adding a genome assembly

Open **Tools → Assembly manager**:

<Figure caption="The assembly manager with no assemblies loaded." src="/img/assembly_manager.png"/>

To add hg38, click **Add new assembly**, then **Open from a URL**, and paste the
addresses of the FASTA and its two indexes, one per line:

```text
https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz
https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz.fai
https://jbrowse.org/genomes/GRCh38/fasta/hg38.prefix.fa.gz.gzi
```

The form fills in a name from the filename. Change it to `hg38` and click
**Submit**.

<Video src="/media/ui/add_genome.mp4" caption="Tools → Assembly manager → Add new assembly, three URLs pasted into one box, and the adapter and name the form fills in." />

The table now lists hg38. The pencil edits an assembly and the trash can deletes
it:

<Figure caption="The assembly manager with hg38 added." src="/img/hg38_assembly_table.png"/>

## Adding a track

Choose **File → Open track...**, or **Add track...** in the track selector's ☰
menu. Paste the file's address as the **Main file** and click **Add**.

Give an address, not a file from your disk. A file picked with the **File**
toggle opens only in your own browser, so the track would fail for everyone
else.

[](/docs/config_guides/file_types) lists the formats and their indexes, and
[Opening tracks](/docs/user_guides/basic_usage#opening-tracks) shows the form.

### Editing a track

- Click **Open track selector**, then **Settings** in a track's (...) menu, to
  change its name, category, files and other settings.
- The edits stay in your session, where undo and **Reset track settings** take
  them back.
- **Admin → Save track settings to config** writes them to `config.json`, for
  every visitor.

## Setting a default session

A new visitor sees the default session first. Arrange the views and tracks you
want them to see, choose **Admin → Set default session...**, and click **Set
current session as default session**:

<Figure caption="The Admin menu, and the dialog that sets or clears the default session." src="/img/default_session_form.png"/>

## See also

- [Quickstart web](/docs/quickstart_web)
- [](/docs/config_guides/file_types)
- [](/docs/config_guides/default_session)
- [Assembly configuration guide](/docs/config_guides/assemblies)
- [](/docs/config_guide)
