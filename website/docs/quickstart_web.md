---
title: JBrowse web quick start
description:
  Build a genome browser on your own computer, with a genome, genes, reads and
  variants, then put it online
search_tags: install setup download
---

JBrowse Web is a folder of HTML, JavaScript and CSS files that you put in your
web server's directory, with your data files next to them. You'll build that
folder on your own computer from small sample files, then copy it to a web
server. The same commands work on your own data.

<Figure caption="The finished browser: genes, sequencing reads and variants along the same stretch of genome, with the track list on the right." src="/img/quickstart/finished.png"/>

- An **assembly** is the genome itself, the sequence everything else lines up
  against.
- A **track** is one data file drawn along the genome, such as a set of genes.
- **`config.json`** is the file that lists your assemblies and tracks. The
  `jbrowse` command writes it for you.

## Quick version

If you have samtools and tabix installed, swap in your own filenames. The
sections below take the same steps one at a time.

```bash
npm install -g @jbrowse/cli@next
jbrowse create jbrowse2            # download JBrowse into ./jbrowse2

samtools faidx genome.fa
jbrowse add-assembly genome.fa --load copy --out jbrowse2

jbrowse sort-gff genes.gff3 | bgzip > genes.sorted.gff3.gz
tabix genes.sorted.gff3.gz
jbrowse add-track genes.sorted.gff3.gz --load copy --out jbrowse2

samtools index reads.bam
jbrowse add-track reads.bam --load copy --out jbrowse2

bgzip variants.vcf
tabix variants.vcf.gz
jbrowse add-track variants.vcf.gz --load copy --out jbrowse2

jbrowse text-index --out jbrowse2  # search for genes by name
npx serve jbrowse2                 # preview it at the URL this prints
```

In the browser, click **Open**, then **Open track selector**, and tick your
tracks. To publish it, copy the folder into your web server's directory, here
from your computer to a server called `your-server`:

```bash
scp -r jbrowse2 you@your-server:/var/www/html/
```

## Prerequisites

The commands run in a terminal on macOS or Linux, or in
[WSL](https://learn.microsoft.com/en-us/windows/wsl/install) on Windows.

- Node.js 18.3 or newer, which [NVM](https://github.com/nvm-sh/nvm) installs,
  since `apt` often has an old version
- [samtools](http://www.htslib.org/), and `bgzip` and `tabix` from HTSlib

```bash
sudo apt install samtools tabix   # Debian and Ubuntu
brew install samtools htslib      # macOS
```

## Install and run

Make a folder to work in, install the `jbrowse` command, and download JBrowse
into a new `jbrowse2` folder:

```bash
mkdir my-browser
cd my-browser
npm install -g @jbrowse/cli@next
jbrowse create jbrowse2
```

If `npm install -g` stops with `EACCES`, Node.js was installed for the whole
computer, so put `sudo` in front.

`jbrowse2` now holds an `index.html` and the files it loads. A browser refuses
to load them from a double-clicked `index.html`, so preview the folder with a
small local web server:

```bash
npx serve jbrowse2
```

`npx serve` is only for trying things out on your own computer. To publish, you
[copy the folder to a real web server](#put-it-on-your-web-server).

Open the URL it prints, usually `http://localhost:3000`. You should see this
page, since there is no `config.json` yet:

<Figure caption="JBrowse is installed and has no data yet." src="/img/config_not_found.png"/>

Leave the server running, and open a second terminal in `my-browser` for the
rest of the commands.

## Download the sample data

The sample genome is a made-up 56 kb sequence called volvox. Each file is under
half a megabyte:

```bash
DATA=https://jbrowse.org/code/jb2/main/test_data
curl -f $DATA/volvox/volvox.fa -o genome.fa
curl -f $DATA/volvox_quickstart/genes.gff3 -o genes.gff3
curl -f $DATA/volvox/volvox-sorted.bam -o reads.bam
curl -f $DATA/volvox/volvox.filtered.vcf -o variants.vcf
```

## Add the genome

The genome comes first, because every track belongs to one. `samtools faidx`
writes a small index, `genome.fa.fai`, that lets JBrowse read any part of the
sequence without loading all of it:

```bash
samtools faidx genome.fa
jbrowse add-assembly genome.fa --name volvox --load copy --out jbrowse2
```

```text output
Added assembly with name "volvox" and assemblyId "volvox" to jbrowse2/config.json

Next, add tracks to this assembly (replace with your data file):
  jbrowse add-track myfile.bam -a volvox --load copy
```

- `--name` is what the browser calls the genome. Without it, JBrowse uses the
  filename.
- `--load copy` copies the file into the JBrowse folder.
- `--out` says which JBrowse folder to change.

Reload the page. It now offers your genome:

<Figure caption="The new assembly, volvox, ready to open." src="/img/lgv_assembly.png"/>

Click **Open** to see the empty genome.

## Adding tracks

Every track takes the same two steps: sort or index the file, then add it. With
an index, JBrowse fetches only the part of a file that is on screen. The tracks
join the browser's track list, which you open
[once they are all in](#look-around-your-browser).

### GFF3 and GTF

Gene annotations are sorted by position, compressed and indexed:

```bash
jbrowse sort-gff genes.gff3 | bgzip > genes.sorted.gff3.gz
tabix genes.sorted.gff3.gz
jbrowse add-track genes.sorted.gff3.gz --name Genes --load copy --out jbrowse2
```

```text output
Added track with name "Genes" and trackId "genes.sorted.gff3" to jbrowse2/config.json
```

A GTF takes the same commands. JBrowse reads a plain `.gff3` or `.gtf` whole, so
index anything genome-sized. [](/docs/config_guides/file_types#gtf-gene-models)
explains how GTF lines become gene models.

### BAM and CRAM

Aligned sequencing reads need an index next to them:

```bash
samtools index reads.bam
jbrowse add-track reads.bam --name Reads --load copy --out jbrowse2
```

The reads must be sorted by position. If `samtools index` complains, run
`samtools sort reads.bam -o reads.sorted.bam` first. CRAM files take the same
commands.

### VCF

Variants are compressed and indexed. `bgzip` replaces `variants.vcf` with
`variants.vcf.gz`:

```bash
bgzip variants.vcf
tabix variants.vcf.gz
jbrowse add-track variants.vcf.gz --name Variants --load copy --out jbrowse2
```

If `tabix` reports an unsorted file, sort it with
[bcftools](https://samtools.github.io/bcftools/):
`bcftools sort variants.vcf.gz -Oz -o variants.sorted.vcf.gz`.

## Indexing feature names for searching

Index the gene names so you can type one to jump to it:

```bash
jbrowse text-index --out jbrowse2
```

After adding another GFF3, GTF, GenBank or VCF track, rebuild the index with
`jbrowse text-index --force --out jbrowse2`. Other file types have no names to
index. [](/docs/config_guides/text_searching) covers which attributes are
indexed.

## Look around your browser

Reload the page. The genome you opened comes back with no tracks showing (if you
see the form again, click **Open**). Click **Open track selector** and tick
**Genes**, **Reads** and **Variants**:

<Figure caption="The Open track selector button, and the track list it opens on the right." src="/img/quickstart/track_selector.png"/>

- **Go somewhere:** type `ctgA:1-20,000` in the location box and press Enter.
  The view now matches the picture at the top of this page.
- **Move and zoom:** drag left or right to move, and use the magnifying glass
  buttons to zoom.
- **Get details:** click a gene, read or variant to open everything the file
  says about it.
- **Find a gene:** type `EDEN` in the location box and pick it from the list.

<Figure caption="Typing a gene name in the location box lists the matches from the Genes track." src="/img/quickstart/search.png"/>

[](/docs/user_guides/basic_usage) covers the rest of the controls.

## Put it on your web server

`jbrowse2` is the whole site. The `jbrowse` commands only downloaded files,
copied your data in, and wrote `config.json`:

```text
jbrowse2/
├── index.html              the JBrowse page
├── static/                 its JavaScript and CSS
├── config.json             your list of assemblies and tracks
├── genome.fa               your data, each file with its index
├── genome.fa.fai
├── genes.sorted.gff3.gz
├── genes.sorted.gff3.gz.tbi
├── reads.bam
├── reads.bam.bai
├── variants.vcf.gz
├── variants.vcf.gz.tbi
├── trix/                   the gene name index
├── test_data/              JBrowse's demo data, safe to delete
└── ...                     small files such as manifest.json
```

Copy it into the directory your web server already serves, often `/var/www/html`
for Apache or nginx. Whoever runs the server can tell you the directory:

```bash
scp -r jbrowse2 you@your-server:/var/www/html/   # from your computer
sudo cp -r jbrowse2 /var/www/html/               # or, if you built it on the server
```

It is then at `https://your-server/jbrowse2/`. Nothing else has to run: there is
no database, no Node.js process and no build step on the server. An S3 bucket,
GitHub Pages or your institution's web space works the same way
([](/docs/config_guides/deploying)).

If tracks work on your computer but not on the server, check the server for
these:

- **It must support byte-range requests**, so JBrowse can read small pieces of
  large files
  ([details](/docs/config_guides/serving_data#what-the-server-has-to-support)).
  This prints `206` on a server that does:
  `curl -s -o /dev/null -w '%{http_code}\n' -r 0-99 https://your-server/jbrowse2/reads.bam`
- **It must not label `.bam` or `.gz` files `Content-Encoding: gzip`**
  ([how to check](/docs/config_guides/serving_data#indexed-binary-files-do-not-work-on-my-server)).
- **Data on a different domain needs a CORS policy**
  ([CORS setup](/docs/config_guides/serving_data#cors-errors-on-remote-files)).

To send someone a view you like, use **Share** in the menu bar, or write the
location and tracks in the [URL](/docs/urlparams). To choose what every visitor
sees first, set a [default session](/docs/config_guides/default_session). For
data that cannot be public, see [](/docs/config_guides/behind_a_login).

## Use your own data

Start again with a new folder, `jbrowse create` and your own files. These are
the differences you are most likely to meet:

- **Other formats:** BigWig and BigBed need no index, so one `add-track` command
  is enough. JBrowse picks the track type from the file's extension, and
  [](/docs/config_guides/file_types) lists every format.
- **Large files:** `--load symlink` links to a file instead of copying it. Your
  web server has to be set to follow symlinks, and the local preview takes `-S`:
  `npx serve -S jbrowse2`.
- **Files already online:** give the URL in place of the filename and leave out
  `--load`. JBrowse reads the file from where it is:
  `jbrowse add-track https://example.com/reads.bam --out jbrowse2`.
- **Chromosome names:** a track draws only where its names match the genome's.
  If one file says `chr1` and another says `1`, add
  [aliases](/docs/config_guides/assemblies#configuring-reference-name-aliasing).
- **Two genomes:** an alignment between assemblies loads as a synteny track
  ([](/docs/config_guides/synteny_track)).

[](/docs/tutorials/new_genome) takes these steps on a real plant genome, with
its published genes and RNA-seq reads.

## Upgrade JBrowse

The command-line tool and the JBrowse folder upgrade separately. Your data and
`config.json` stay in place:

```bash
npm install -g @jbrowse/cli@next
jbrowse upgrade jbrowse2
```

Then copy the folder to your web server again.

### Release candidates and nightly versions

The `@next` CLI installs the newest JBrowse 5 release, release candidates
included. Either command takes a flag for another build:

```bash
jbrowse upgrade jbrowse2 --nightly           # today's development build
jbrowse create --listVersions                # every release and beta
jbrowse upgrade jbrowse2 --tag v5.0.0-rc.3   # one version from that list
```

## See also

- [](/docs/user_guide)
- [Tutorials](/docs/tutorials)
- [](/docs/config_guide)
- [CLI reference](/docs/cli)
- [](/docs/embedded_components)
- [](/docs/agents_authoring)
- [](/docs/faq)
- [](/docs/troubleshooting)
- [`build_quickstart_web.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_quickstart_web.sh),
  this page's commands as one script
