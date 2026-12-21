---
title: JBrowse CLI with Desktop
description:
  Assemble a config.json with the jbrowse CLI and open it in JBrowse Desktop
guide_category: Tutorials
tutorial_category: Getting started
---

JBrowse Desktop opens a genome and its data files from your own disk, and a
folder holding those files with a `config.json` that lists them opens in one
step, with every track named and a starting view set. The JBrowse command-line
tool, [`@jbrowse/cli`](/docs/cli), writes that folder. It records each file by a
path _relative_ to `config.json`, so Desktop resolves the paths against the
folder on disk and a web server resolves them against the served config's URL.
We:

- compress and index the data files
- build the config with `add-assembly` and `add-track`, and index gene names
  with `text-index`
- set a default view with `set-default-session`
- open the folder in JBrowse Desktop, then serve the same folder on the web

## Prerequisites

- [Node.js](https://nodejs.org/) 18.3 or newer
- JBrowse Desktop, or a web server if you want to serve the same folder

## Install the CLI

Install Node.js from [NodeSource](https://github.com/nodesource) or
[NVM](https://github.com/nvm-sh/nvm); the `apt` packages tend to be old.

The session file and `jbrowse validate` below need JBrowse 5, so install the
prerelease, and open the folder in a JBrowse 5 Desktop:

```bash
npm install -g @jbrowse/cli@next
jbrowse --version
```

To avoid a global install, replace `jbrowse` with `npx @jbrowse/cli@next` in any
command below.

## Prepare indexed, compressed data files

The CLI copies or references your data files as they are, and JBrowse reads
indexed, compressed files, so prepare each input first: a bgzipped and
`faidx`-indexed FASTA, a sorted and indexed BAM or CRAM, a bgzipped and tabixed
VCF, GFF3, or BED. The [web quickstart](/docs/quickstart_web#adding-tracks) has
the [samtools](http://www.htslib.org/) / htslib recipe per format.

The commands below use JBrowse's small volvox demo files, already indexed, so
they run as written. Fetch them:

```bash
B=https://jbrowse.org/code/jb2/main/test_data/volvox
for f in volvox.fa volvox.fa.fai volvox-sorted.bam volvox-sorted.bam.bai \
  volvox.filtered.vcf.gz volvox.filtered.vcf.gz.tbi \
  volvox.sort.gff3.gz volvox.sort.gff3.gz.tbi; do
  curl -fO "$B/$f"
done
```

For your own genome, swap in your files and their assembly name.

## Build a config directory with add-assembly and add-track

Point every command at the same output directory with `--out`, which the CLI
creates if needed. The first `add-assembly` writes `myproject/config.json`, and
each later command edits that file in place:

```bash
jbrowse add-assembly volvox.fa --name volvox --load copy --out myproject
jbrowse add-track volvox-sorted.bam --load copy --out myproject --name "My reads"
jbrowse add-track volvox.filtered.vcf.gz --load copy --out myproject --name "My variants"
jbrowse add-track volvox.sort.gff3.gz --load copy --out myproject --name "My genes"
```

`--name volvox` is the assembly name the session and the assembly selector use.
`--name` on a track is its label in the track list.

`--load` sets how the CLI places a local file relative to the config:

| `--load`  | What it does                                                       |
| --------- | ------------------------------------------------------------------ |
| `copy`    | Copy the file (and its index) into the config directory.           |
| `move`    | Move it into the config directory.                                 |
| `symlink` | Symlink it into the config directory (no data duplicated).         |
| `inPlace` | Reference a file already staged in the directory, no file ops.     |
| _(omit)_  | For a remote `https://…` URL, referenced directly, nothing copied. |

`myproject/` is now self-contained:

```text
myproject/
├── config.json
├── volvox.fa  (+ .fa.fai)
├── volvox-sorted.bam  (+ .bam.bai)
├── volvox.filtered.vcf.gz  (+ .vcf.gz.tbi)
└── volvox.sort.gff3.gz  (+ .gff3.gz.tbi)
```

<details>
<summary>The adapter entry the CLI wrote</summary>

Each file appears by its bare relative name:

```json
"adapter": {
  "type": "BamAdapter",
  "bamLocation": { "uri": "volvox-sorted.bam", "locationType": "UriLocation" },
  "index": {
    "location": { "uri": "volvox-sorted.bam.bai", "locationType": "UriLocation" },
    "indexType": "BAI"
  }
}
```

</details>

## Index gene names for search

`jbrowse text-index` indexes the gene names into the same directory, so the
location box finds a gene by name:

```bash
jbrowse text-index --out myproject
```

## Open the folder on a default view with a session

Desktop shows nothing for a config with tracks but no session until you launch a
view and tick tracks in the selector. To open the folder ready to read, write a
session and hand it to the CLI. In the session:

- **`assembly`** is the `--name` you gave `add-assembly`
- **`tracks`** takes the `trackId`s the CLI derived from your filenames;
  `jq '.tracks[].trackId' myproject/config.json` prints them

```json
{
  "name": "myproject",
  "views": [
    {
      "type": "LinearGenomeView",
      "assembly": "volvox",
      "loc": "ctgA:1-20,000",
      "tracks": ["volvox-sorted", "volvox.filtered.vcf"]
    }
  ]
}
```

```bash
jbrowse set-default-session --session session.json --out myproject
```

`session.json` stays outside the folder, and the CLI copies its contents into
`config.json`. `jbrowse validate myproject/config.json` reports a misspelled key
that JBrowse would otherwise ignore.

## Open the CLI-built folder in JBrowse Desktop

Choose **File → Session → Open config.json or .jbrowse file...** in JBrowse
Desktop (or **File → Open config.json or .jbrowse file...** on the start screen)
and pick `myproject/config.json`. Desktop resolves each relative path against
the config's folder and loads the copied files from local disk, with no web
server.

You can also hand the config straight to Desktop.[^files] The installers leave
it off the `PATH`, so call the binary by its path
([per platform](/docs/quickstart_desktop#launching-from-the-command-line)):

```sh
./jbrowse-desktop-*-linux.AppImage myproject/config.json  # Linux
open -a "JBrowse 2" myproject/config.json                 # macOS
```

<Figure src="/img/desktop-cli-config.png" caption="myproject/config.json opened in Desktop by path. The session name myproject, the volvox assembly and the track labels My reads and My variants come from the commands above."/>

Desktop autosaves your work to a separate session in **Recently opened
sessions**, with a copy of the config. So after another `add-track`, reopen
`config.json` itself to see the new track; the autosave still holds the old
track list. **Save session as...** writes a `.jbrowse` file, which Desktop saves
in place from then on.

## Serve the config folder on the web

JBrowse Web is a separate app, so a served `myproject/` needs a JBrowse Web
instance alongside it, set up either way:

- Build into a JBrowse Web install. Run `jbrowse create jbrowse2` first and pass
  `--out jbrowse2` on the commands above, so the app and your config sit in one
  served folder. The [web quickstart](/docs/quickstart_web) takes this route.
- Point an existing deployment at your config. Host `myproject/` anywhere (e.g.
  `npx serve --cors myproject`), then open your JBrowse Web instance with the
  config's URL appended:
  `https://your-jbrowse/?config=http://localhost:3000/config.json`.

## See also

- [](/docs/tutorials/display_settings)
- [](/docs/tutorials/embed_linear_genome_view)
- [](/docs/cli)
- [](/docs/quickstart_desktop)
- [](/docs/quickstart_web)
- [](/docs/config_guides/assemblies)

[^files]:
    Desktop also opens the data files with no config, for a first look:
    `jbrowse-desktop volvox.fa volvox-sorted.bam --loc ctgA:1-20000`, the
    arguments `jb2export` takes
    ([](/docs/quickstart_desktop#opening-data-files)).
