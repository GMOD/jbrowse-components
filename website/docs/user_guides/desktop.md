---
title: JBrowse Desktop
description:
  What JBrowse Desktop adds to the browser, from its start screen, files opened
  by path and saved sessions to the command line
guide_category: General usage
---

JBrowse Desktop runs on your own computer and reads files straight from your
disk. [](/docs/quickstart_desktop) walks through a first session, and
[](/docs/user_guides/basic_usage) covers the controls it shares with JBrowse
Web. The parts below are found only in Desktop.

<Figure src="/img/desktop-landing.png" caption="The start screen, before any session has been saved." />

## The start screen

- **Open your own genome** takes files or URLs ([below](#open-your-own-genome)).
- **Browse hosted genomes** searches the public ones
  ([below](#browse-hosted-genomes)).
- **Favorite genomes** opens a genome you starred in one click.
- **Recently opened sessions** lists saved sessions and autosaves.

Dropping a `.jbrowse` or `config.json` file on the window opens it. Dropping
genome files opens the form with them filled in.

## Open your own genome

- Drop the sequence file on the form, with its `.fai` or `.gzi` if it has them.
  FASTA, bgzip-compressed FASTA, 2bit and GenBank all work. **Open from a URL**
  takes web addresses, one per line.
- Check the **Genome name** and click **Open**.
- Click **Launch view**, then **Open** for a linear genome view.

A few files need more:

- **A large FASTA with no `.fai`** is indexed when you open it, which reads the
  whole file. Make the `.fai` first with `samtools faidx genome.fa`.
- **A file with an unusual name:** click **Enter details manually** and pick its
  **Format**.
- **A `.chrom.sizes` file** has the names and lengths of the sequences and no
  bases. It is enough for whole-genome and synteny views. The sequence and GC
  content tracks then draw nothing, CRAM files do not open, and features have no
  sequence to show.
- **A GenBank file** holds the genome and its genes
  ([below](#open-a-genbank-file)).

**More options** sets a display name, cytobands, or refName aliases, which let a
file that says `1` match a genome that says `chr1`. To compare genomes, click
**Add another genome** and give the next one.

### Open a GenBank file

A `.gb`, `.gbk` or `.gbff` file, from NCBI, Prokka or a plasmid editor such as
SnapGene, needs no other file. It opens as a genome, and its features are a
track named after the file:

- Drop the file on **Open your own genome** and click **Open**.
- Click **Launch view**, then **Open**.
- Click **Open track selector** and tick the track.
- To find a gene by typing its name, choose **Track actions → Index track** in
  the track's menu.

From NCBI, download the **GenBank (full)** format. Plain **GenBank** can leave
the sequence out of a large record.

A GenBank file dropped together with a FASTA is read as that genome's
annotation, and adds no track. Drop it on the open view to draw its features.

These tutorials start from a GenBank file:

- [](/docs/tutorials/prokka_genbank)
- [](/docs/tutorials/organelle_map)
- [](/docs/tutorials/hepatitis_b)

## Browse hosted genomes

Search by name, scientific name or accession, and click **launch**. The star
beside a genome adds it to **Favorite genomes**. To open several in one session,
turn on **Enable multiple selection** in the ⋮ menu. A hosted genome has
[](/docs/user_guides/blat) under **Tools**.

<Figure src="/img/desktop-available-genomes-steps.png" caption="Browse hosted genomes (1) opens the table, and launch (2) opens a session on that genome."/>

## Add tracks

Tracks open
[as they do in JBrowse Web](/docs/user_guides/basic_usage#opening-tracks), from
**File → Open track...** or by dropping files on a view. Desktop stores the path
of each file, so a track is still there when you reopen the session, and it
looks for the index beside the file by itself.

<Figure src="/img/desktop-add-track-steps.png" caption="File → Open track... (1) opens the form, which takes a file or URL (2) and infers its index (3)."/>

JBrowse holds an unindexed `.gff3` or `.gtf` in memory whole. For a full genome
of genes, sort, bgzip and tabix the file
([commands](/docs/quickstart_web#gff3-and-gtf)).

Pangenome graphs open from local files with a plugin:
[](/docs/user_guides/graph_genome_view#on-jbrowse-desktop).

### Search a track's names

Desktop builds the index that lets you type a gene name in the location box:

- **Open track...** indexes a GFF3, GTF or GenBank file as it adds it, unless
  you untick **Index track for text searching?**.
- For any other track of those formats or VCF, choose **Track actions → Index
  track** in the track menu. Indexing runs in the background.

## Save and reopen sessions

Desktop saves as you work, and **Recently opened sessions** on the start screen
lists every autosave. The **File → Session** menu keeps a session under a name:

- **Save session as...** writes a `.jbrowse` file, and later changes go to that
  file too.
- **Open config.json or .jbrowse file...** opens one. Changes to a `config.json`
  or a read-only file are saved in a separate autosave, and the file stays as it
  was. So are changes to a session with a track or view that cannot be loaded:
  it opens as a copy, with a warning that names what is missing.
- **Export session to web...** makes a link for someone using JBrowse Web. It
  leaves out tracks from files on your disk, and does not work for a genome from
  your disk. A hosted genome's tracks open as its site has them now, with your
  changes.

If a session could not be saved, Desktop asks before it closes.

A session keeps the addresses of the files it reads, not the files. Each time it
starts, Desktop reads a list on jbrowse.org of sites whose files have moved, and
opens your sessions with the new addresses. A site that is not on the list keeps
its old address.

To start a new session from a saved one again and again, choose **Add to
quickstart list** in its menu under **Recently opened sessions**. The
**Quickstart list** then appears on the left.

**Tools → Factory reset...** on the start screen deletes your autosaves, the
recent sessions list, your global plugins and the indexes JBrowse built. Session
files you saved and the Quickstart list stay, but a genome opened from a FASTA
with no `.fai` no longer loads.

### Opening a JBrowse web link

Choose **File → Session → Open JBrowse Web link...**, or **File → Open JBrowse
Web link...** on the start screen, and paste any of these:

- a link from JBrowse Web's **Share** button, whole, since the end of a short
  link holds its password
- the **Open in JBrowse Web** link under a figure in these docs
- a link with a place in it, such as `&assembly=hg38&loc=chr1:1-10000`
  ([URL parameters](/docs/urlparams/))
- the address of a `config.json`
- a [`&hubURL=` link](/docs/user_guides/connections#opening-a-hub-by-url)

The link opens as a new session, and Desktop saves its config with it. A link
that names a file on your computer is refused, and a hub on the web opens
without the tracks, assemblies and search indexes that name one. If the session
adds plugins, Desktop asks whether you trust them.

JBrowse Web's Share dialog and the figures in these docs also have an **Open in
JBrowse Desktop** button. It works on macOS and Windows. On Linux, paste the
link, or set up the AppImage with
[AppImageLauncher](https://github.com/TheAssassin/AppImageLauncher).

## Launching from the command line

The installers leave JBrowse Desktop off the `PATH`, so the commands below write
`jbrowse-desktop` for the binary's full path:

- **Linux:** the AppImage you downloaded, `./jbrowse-desktop-*-linux.AppImage`
- **macOS:** `"/Applications/JBrowse 2.app/Contents/MacOS/JBrowse 2"`.
  `open -a "JBrowse 2" <file>` also opens a session, a config or a genome file,
  but drops flags
- **Windows (PowerShell):**
  `& "$env:LOCALAPPDATA\Programs\JBrowse 2\jbrowse-desktop.exe"`

If Desktop is already running, what the command names opens in its window.

### Opening data files

A genome and data files open as a new session, at a location if `--loc` names
one. Desktop takes the arguments [jb2export](/docs/jbrowse-img) takes, so a
command that renders a figure opens the same view once `--out` comes off:

```sh
jbrowse-desktop genome.fa reads.bam calls.vcf.gz --loc chr1:1-100,000
jbrowse-desktop --genome hg38 tumor.bam --track hg38-ncbiRefSeqCurated --loc EGFR
jbrowse-desktop myproject/config.json extra.bw --loc chr1:1-100,000
```

- A FASTA, 2bit or `.chrom.sizes` is the genome, and `aliases:<file>` and
  `cytobands:<file>` can follow it.
- A FASTA needs its `.fai` beside it here, from `samtools faidx genome.fa`.
  Without one the view stays on Loading.
- Any other file opens as a track, typed by its name, and `name:<label>` and
  `index:<file>` can follow it.
- A typed flag such as `--bam` or `--bigwig` sets the type of a file with an
  unrecognized name; `jbrowse-desktop --help` lists them.
- `--genome` opens a genome from
  [genomes.jbrowse.org](https://genomes.jbrowse.org), and `--track` adds one of
  its tracks by trackId (`jb2export list hg38` prints them).
- `--view` writes settings on the view by their session-spec names, such as
  `--view axis.grid=false`.
- Paths resolve against the directory the command runs in.
- A track takes jb2export's
  [track modifiers](/docs/jbrowse-img#track-modifiers), such as `height:400` and
  `color:strand`, a setting written as `path=value` and a JSON object.
- Desktop skips jb2export's image flags, such as `--width`, and names them once
  the session opens.

### Opening genomes side by side

Two genomes or more open a
[linear synteny view](/docs/user_guides/linear_synteny_view), with the
comparison files between them, as `jb2export synteny` draws them:

```sh
jbrowse-desktop a.fa loc:chr1 a_vs_b.paf b.fa --view mark.interpolate=bump
jbrowse-desktop --chromSizes hs1.chrom.sizes --chain hs1ToMm39.over.chain.gz --chromSizes mm39.chrom.sizes
jbrowse-desktop dotplot a.fa b.fa a_vs_b.paf
jbrowse-desktop --genome hg38 loc:chr7:27000000-27300000 --genome mm39
```

- Each genome is a row, in command-line order, at its `loc:` or whole.
- A `--genome` row opens a hosted genome, and the gap beside it takes a liftOver
  comparison its config lists, unless a comparison file fills it.
- A comparison file sits between the genome before it and the one after; one
  written after both goes in the last gap. JBrowse types a `.paf`, `.chain`,
  `.delta`, `.pif.gz` or MashMap `.out` by its name, and `--paf`, `--chain`,
  `--delta` and `--blasttab` set the type.
- `dotplot` as the first word opens a [dotplot](/docs/user_guides/dotplot_view)
  of two genomes instead. `synteny` and `lgv` are accepted too, so a jb2export
  command line opens unchanged.

### Opening a session, config or link

A session (`.jbrowse`) or config (`config.json`) alone opens as itself. Relative
paths inside a `config.json` resolve against that file's folder, so a config the
[CLI builds](#open-a-folder-the-jbrowse-cli-built) opens with no extra setup. A
`jbrowse://` link opens the JBrowse Web view it wraps:

```sh
jbrowse-desktop myproject/config.json
jbrowse-desktop mysession.jbrowse
# quoted so the shell leaves the & alone
jbrowse-desktop 'jbrowse://open?url=https%3A%2F%2Fjbrowse.org%2F...'
```

### Rendering and other flags

```sh
jbrowse-desktop --renderer webgl   # force WebGL instead of auto-detecting WebGPU
jbrowse-desktop --renderer canvas  # force the Canvas2D fallback
jbrowse-desktop --mcp              # run the server an AI agent connects to
jbrowse-desktop --version          # print the version and exit
jbrowse-desktop --help             # print usage and exit
```

Use `--renderer` where tracks draw wrongly or not at all, such as over X11
forwarding or a remote desktop. Try `webgl` first, then `canvas`. Quit Desktop
before you use it, since a running Desktop ignores it.

## Open a folder the JBrowse CLI built

The [`jbrowse` command](/docs/cli) puts data files and a `config.json` listing
them in one folder. You can move the folder, copy it to someone else or
[put it on a web server](/docs/config_guides/deploying#serve-a-config-apart-from-the-app):

```bash
jbrowse add-assembly genome.fa --name mygenome --load copy --out myproject
jbrowse add-track reads.bam --load copy --out myproject --name "My reads"
jbrowse add-track genes.sorted.gff3.gz --load copy --out myproject --name "My genes"
jbrowse text-index --out myproject
```

Each file needs its index beside it; the
[web quick start](/docs/quickstart_web#adding-tracks) has the commands that make
them. `--load` sets how a local file gets into the folder:

| `--load`  | What it does                                                       |
| --------- | ------------------------------------------------------------------ |
| `copy`    | Copy the file (and its index) into the config directory.           |
| `move`    | Move it into the config directory.                                 |
| `symlink` | Symlink it into the config directory (no data duplicated).         |
| `inPlace` | Reference a file already staged in the directory, no file ops.     |
| _(omit)_  | For a remote `https://…` URL, referenced directly, nothing copied. |

Choose **File → Session → Open config.json or .jbrowse file...** and pick
`myproject/config.json`, or name it on the command line as above. To open the
folder on a view of your choice,
[give it a default session](/docs/config_guides/default_session#install-a-session-with-the-cli).

<Figure src="/img/desktop-cli-config.png" caption="A CLI-built folder opened in Desktop, on the default session its config names." />

Desktop autosaves your work to a separate session with a copy of the config.
After another `add-track`, reopen `config.json` to see the new track.

## Connect an AI agent

Claude Desktop, Claude Code or another agent can open genomes, add tracks and
take screenshots in the Desktop you have open. **Help → Connect an AI agent...**
has the settings to copy ([](/docs/agents)). An agent can also write the config
and session files Desktop opens ([](/docs/agents_authoring)).

## See also

- [](/docs/quickstart_desktop)
- [](/docs/user_guides/basic_usage)
- [](/docs/cli)
- [](/docs/config_guides/file_types)
