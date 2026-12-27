---
title: Command line tools (JBrowse CLI)
description: Install JBrowse Web and build its config.json from the shell with @jbrowse/cli — create, add-assembly, add-track, text-index, and the rest
---

<!-- DO NOT EDIT: generated from products/jbrowse-cli/README.md;
edit the CLI (or its preamble.md), regenerate the README, then run `pnpm autogen` -->

The `@jbrowse/cli` package is the `jbrowse` command. It installs JBrowse Web and
writes the `config.json` that JBrowse Web serves and JBrowse Desktop opens
straight from disk
([opening a CLI-built folder](https://jbrowse.org/jb2/docs/user_guides/desktop/#open-a-folder-the-jbrowse-cli-built)).

To draw an image from the command line, use
[@jbrowse/img](/docs/jbrowse-img)

## Installation

```bash
npm install -g @jbrowse/cli@next
jbrowse --version
```

It needs Node.js 18.3 or later. To run one command without installing, use npx:

```bash
npx @jbrowse/cli@next create myfolder
```

## Put your own files in a browser

```bash
samtools faidx genome.fa
samtools index reads.bam
jbrowse create jbrowse2
jbrowse add-assembly genome.fa --name mygenome --load copy --out jbrowse2
jbrowse add-track reads.bam --load copy --out jbrowse2
npx serve jbrowse2
```

Open the address `npx serve` prints. The
[JBrowse Web quick start](https://jbrowse.org/jb2/docs/quickstart_web/) covers
other file formats and web servers.

## Edit config.json from a script

A script can do what these commands do not:

```js
import fs from 'node:fs'

const config = JSON.parse(fs.readFileSync('config.json', 'utf8'))
// do something with config.tracks, config.assemblies, etc.
fs.writeFileSync('config.json', JSON.stringify(config, null, 2))
```

## Commands

```text

JBrowse CLI

USAGE
  $ jbrowse <command> [options]

COMMANDS
  create               Downloads and installs the latest JBrowse 2 release
  add-assembly         Add an assembly to a JBrowse 2 configuration
  add-track            Add a track to a JBrowse 2 configuration
  validate             Check a configuration for errors, including ones JBrowse accepts without an error
  text-index           Make a text-indexing file for any given track(s)
  admin-server         Start up a small admin server for JBrowse configuration
  upgrade              Upgrades JBrowse 2 to latest version
  make-pif             Creates pairwise indexed PAF (PIF), with bgzip and tabix
  make-density         Counts feature starts per bin into a bigWig, with bedGraphToBigWig
  sort-gff             Sort a GFF/GTF for tabix: sort -k1,1 -k4,4n, header kept on top
  sort-bed             Sort a BED for tabix: sort -k1,1 -k2,2n, header kept on top
  add-connection       Add a connection to a JBrowse 2 configuration
  add-track-json       Add a track configuration directly from a JSON hunk
  remove-track         Remove a track configuration from a JBrowse 2 configuration
  set-default-session  Set a default session with views and tracks

OPTIONS
  -h, --help     Show help
  -v, --version  Show version

Use "jbrowse <command> --help" for more information about a command.

```

## jbrowse create

```text

Downloads and installs the newest JBrowse 2 release of this CLI's major version

Usage: jbrowse create [localPath] [options]

Options:
  -h, --help                 Show help

  -l, --listVersions         Lists out all versions of JBrowse 2

  -t, --tag                  Version of JBrowse 2 to install. Format is v1.0.0.
                             Defaults to the newest release, or the newest
                             prerelease when this CLI is one

      --branch               Download a development build from a named git
                             branch

      --nightly              Download the latest development build from the main
                             branch

  -u, --url                  A direct URL to a JBrowse 2 release

  -f, --force                Overwrites existing JBrowse 2 installation if
                             present in path

Examples:

# Download latest release from github, and put in specific path
$ jbrowse create /path/to/new/installation

# Download latest release from github and force overwrite existing contents at path
$ jbrowse create /path/to/new/installation --force

# Download latest release from a specific URL
$ jbrowse create /path/to/new/installation --url url.com/directjbrowselink.zip

# Download a specific tag from github
$ jbrowse create /path/to/new/installation --tag v1.0.0

# List available versions
$ jbrowse create --listVersions
```

## jbrowse add-assembly

```text
Add an assembly to a JBrowse 2 configuration

Usage: jbrowse add-assembly <sequence> [options]
       jbrowse add-assembly --genome <name> [options]

Options:
  -h, --help                 Show help

      --genome               A genome hosted on genomes.jbrowse.org, named by
                             its UCSC database name (e.g. hg38) or GenArk
                             accession (e.g. GCF_000001405.40), whose assembly
                             is copied in place of a sequence file; its files
                             stay on their servers, so it takes no --load

  -t, --type                 type of sequence, by default inferred from sequence
                             file

                             indexedFasta - A FASTA (e.g. .fa or .fasta) file;
                             can optionally specify --faiLocation, and copying,
                             symlinking or moving a FASTA with no .fai generates
                             one

                             bgzipFasta - A block-gzipped and indexed FASTA
                             (e.g. .fa.gz or .fasta.gz) file; can optionally
                             specify --faiLocation and/or --gziLocation

                             twoBit - A twoBit (e.g. .2bit) file

                             chromSizes - A chromosome sizes (e.g. .chrom.sizes)
                             file

                             genbank - A GenBank flat file (e.g. .gbk, .gb,
                             .gbff, optionally gzipped); its features load with
                             add-track on the same file

                             custom - Either a JSON file location or inline JSON
                             that defines a custom sequence adapter; must
                             provide --name if using inline JSON [choices:
                             indexedFasta, bgzipFasta, twoBit, chromSizes,
                             genbank, custom]

  -n, --name                 Name of the assembly; if not specified, will be
                             guessed using the sequence file name

  -a, --alias                An alias for the assembly name (e.g. "hg38" if the
                             name of the assembly is "GRCh38"); can be specified
                             multiple times

      --displayName          The display name to specify for the assembly, e.g.
                             "Homo sapiens (hg38)" while the name can be a
                             shorter identifier like "hg38"

      --faiLocation          [default: <fastaLocation>.fai] FASTA index file or
                             URL

      --gziLocation          [default: <fastaLocation>.gzi] FASTA gzip index
                             file or URL

      --refNameAliases       Reference sequence name aliases file or URL; a
                             tab-separated aliases file, or an NCBI sequence or
                             assembly report known by its file name, unless
                             --refNameAliasesType is specified

      --refNameAliasesType   Type of aliases defined by --refNameAliases; if
                             "custom", --refNameAliases is either a JSON file
                             location or inline JSON that defines a custom
                             sequence adapter [choices: aliases, custom]

      --refNameColors        A comma-separated list of color strings for the
                             reference sequence names; will cycle through colors
                             if there are fewer colors than sequences

      --target               Path to config file in JB2 installation directory
                             to write out to. Creates ./config.json if
                             nonexistent

      --out                  Synonym for target

  -l, --load                 Required flag when using a local file. Choose how
                             to manage the data directory. Copy, symlink, or
                             move the data directory to the JBrowse directory.
                             Or use inPlace to modify the config without doing
                             any file operations [choices: copy, symlink, move,
                             inPlace]

  -f, --force                Overwrite existing assembly and skip file existence
                             checks

      --config               Any extra config settings to add to the assembly

Notes:

--config takes inline JSON (not a file path) that is merged into the generated
assembly config, so you can set fields the dedicated flags do not cover. A
"sequence" object in it is merged into the generated ReferenceSequenceTrack
rather than replacing it, e.g. --config
'{"sequence":{"formatAbout":{"uris":{"show":false}}}}' hides file URIs in the
assembly's About dialog.

Examples:

# add the hg38 assembly genomes.jbrowse.org hosts, with no reference download
$ jbrowse add-assembly --genome hg38

# add assembly to installation in current directory, copying GRCh38.fa and GRCh38.fa.fai there; with no GRCh38.fa.fai, one is generated
$ jbrowse add-assembly GRCh38.fa --load copy

# add assembly to a specific jb2 installation path using --out, and copies the .fa and .fa.fai file to /path/to/jb2
$ jbrowse add-assembly GRCh38.fa --out /path/to/jb2/ --load copy

# force indexedFasta for add-assembly without relying on file extension
$ jbrowse add-assembly GRCh38.xyz --type indexedFasta --load copy

# add displayName for an assembly
$ jbrowse add-assembly myFile.fa.gz --name hg38 --displayName "Homo sapiens (hg38)"

# use chrom.sizes file for assembly instead of a fasta file
$ jbrowse add-assembly GRCh38.chrom.sizes --load inPlace

# a GenBank file is a whole assembly; add-track on the same file adds its features
$ jbrowse add-assembly pUC19.gbk --load copy

# add assembly from preconfigured json file, expert option
$ jbrowse add-assembly GRCh38.config.json --load copy

# add assembly from a 2bit file, also note pointing direct to a URL so no --load flag needed
$ jbrowse add-assembly https://example.com/data/sample.2bit

# add a bgzip indexed fasta inferred by fa.gz extension. assumes .fa.gz.gzi and .fa.gz.fai files also exists
$ jbrowse add-assembly myfile.fa.gz --load copy

# hide file URIs in the assembly About dialog
$ jbrowse add-assembly GRCh38.fa --load copy --config '{"sequence":{"formatAbout":{"uris":{"show":false}}}}'
```

## jbrowse add-track

```text
Add a track to a JBrowse 2 configuration

Usage: jbrowse add-track <track> [options]

Options:
  -h, --help                 Show help

  -t, --trackType            Type of track, by default inferred from track file

      --adapterType          Adapter type, by default inferred from track file

  -n, --name                 Name of the track. Will be defaulted to the trackId
                             if none specified

      --indexFile            Optional index file for the track

  -d, --description          Optional description of the track

  -a, --assemblyNames        Assembly name or names for track as comma separated
                             string. For pairwise synteny tracks the order is
                             query,target (reverse of minimap2/nucmer argument
                             order); for a PAF or PIF with PanSN-prefixed
                             sequence names aligning three or more assemblies,
                             list every one, in any order

      --category             Optional comma separated string of categories to
                             group tracks

      --config               Inline JSON of extra track settings. Nested objects
                             merge into the generated track key by key, so
                             {"adapter":{"geneHeuristic":{"enabled":false}}}
                             keeps the adapter type and file locations; arrays
                             and scalars replace

      --color                Track color: a plain CSS color or a jexl callback.
                             Merged into displayDefaults as encoding.color.value

      --height               Track display height in pixels. Merged into
                             displayDefaults

      --displayDefaults      Inline JSON merged into the track displayDefaults
                             (labels, encoding, filter, etc.)

      --multiwig             Build a MultiQuantitativeTrack from several BigWigs
                             (in place of the positional track arg): a
                             comma-separated list of BigWig files/URLs, or a
                             .json file holding an array of BigWig locations or
                             subadapter objects, each with its own name/color

      --target               Path to config file in JB2 installation directory
                             to write out to

      --out                  Synonym for target

      --subDir               When using --load a file, output to a subdirectory
                             of the target dir

      --trackId              trackId for the track, by default inferred from
                             filename

  -l, --load                 How to manage the track file relative to
                             config.json. Required for local files, omit for
                             URLs [choices: copy, symlink, move, inPlace]

  -f, --force                Overwrite existing track and any existing files

      --protocol             Force protocol to a specific value

      --bed1                 Used only for mcscan anchors/simpleAnchors types

      --bed2                 Used only for mcscan anchors/simpleAnchors types

Notes:

--load controls how the data file is placed relative to config.json: copy, move,
or symlink it into the install directory, or inPlace to reference a pre-staged
local file where it already sits, by its path from config.json. Omit --load when
every file is a URL. For a local file the matching index is whichever
conventional spelling is actually beside it — <file>.bai/.crai/.tbi, a
<file>.csi, or the reads.bai form Picard writes beside reads.bam. A URL cannot
be checked, so it gets <file>.bai/.tbi; pass --indexFile for anything else.

--config takes inline JSON (not a file path) that is merged into the generated
track config, so you can set fields the dedicated flags do not cover, e.g.
--config '{"metadata":{"skipTextIndex":true}}' to exclude the track from jbrowse
text-index. Nested objects merge key by key, so --config
'{"adapter":{"geneHeuristic":{"enabled":false}}}' adds one key to the generated
adapter; arrays and scalars replace.

--color and --height set the two most common appearance settings without writing
JSON. Wrap the value in single quotes and use double quotes inside a jexl
callback so nothing needs escaping, e.g. --color
'jexl:feature.strand==1?"blue":"red"'. --displayDefaults takes inline JSON for
any other appearance setting (labels, facet, filter).

--multiwig bundles several BigWigs into one MultiQuantitativeTrack, in place of
the positional track argument: pass a comma-separated list of BigWig files/URLs,
or a .json file with an array of BigWig locations or subadapter objects (each
with its own name/color/group). With --load, local list entries are copied like
any other track file.

For pairwise synteny files (PAF/PIF/Delta/Chain) --assemblyNames is query,target
— the reverse of the minimap2/nucmer input order. For a PAF or PIF whose
sequence names carry PanSN prefixes (sample#hap#contig) and that aligns three or
more assemblies, it is instead every assembly the file covers, in any order.

Examples:

# copy /path/to/my.bam and /path/to/my.bam.bai to current directory and adds track to config.json
$ jbrowse add-track /path/to/my.bam --load copy

# copy my.bam and my.bam.bai to /path/to/jb2/bam and adds track entry to /path/to/jb2/config.json
$ jbrowse add-track my.bam --load copy --out /path/to/jb2 --subDir bam

# same as above, but specify path to bai file. needed for if the bai file does not have the extension .bam.bai
$ jbrowse add-track my.bam --indexFile my.bai --load copy

# creates symlink for /path/to/my.bam and adds track to config.json
$ jbrowse add-track /path/to/my.bam --load symlink

# add track from URL to config.json, no --load flag needed
$ jbrowse add-track https://mywebsite.com/my.bam

# --load inPlace adds a track without doing file operations
$ jbrowse add-track /url/relative/path.bam --load inPlace

# color a track by strand and set its height (no escaping: single-quote the value, double-quote inside the jexl)
$ jbrowse add-track genes.gff3.gz --load copy --color 'jexl:feature.strand==1?"blue":"red"' --height 200

# bundle several BigWigs into one MultiQuantitativeTrack (no positional track arg)
$ jbrowse add-track --multiwig a.bw,b.bw,c.bw --load copy --name "Coverage"

# ...or from a sources.json with per-row name/color for each BigWig
$ jbrowse add-track --multiwig sources.json --name "CATlas ATAC"
```

## jbrowse validate

```text
Check a JBrowse configuration for errors, including the ones JBrowse itself
accepts without an error

Usage: jbrowse validate [config.json or its directory] [options]

Options:
  -h, --help                 Show help

      --json                 Output the findings as JSON instead of text

      --plugin-manifest      A plugin manifest listing the types a plugin
                             registers, whose slots are then checked
                             (repeatable)

  -q, --quiet                Only print errors, suppressing warnings and notes

Notes:

A config key JBrowse does not recognize does nothing: a track, an adapter or a
display logs it to the browser console and loads without it, and a session
snapshot drops it with no message. This command reports each one offline, before
anyone opens the config.

Two levels are reported:

  error    JBrowse does the wrong thing with no error, or refuses to load it —
an            unknown slot, a key a defaultSession view or display does not
      declare, a track naming an assembly the config never defines, a
defaultSession naming a trackId that does not exist, a duplicate
trackId, a track alias that is a trackId or that two tracks list.
Exits 1.

  warning  JBrowse will complain by itself on load, or handles it — a type name
          the core plugins do not register (expected if one of your plugins
      registers it), or a legacy key a migration rewrites, such as a view
    nesting its settings under "init". Never fails the run.

A LinearMarkDisplay loads whenever its keys and value types are right and says
what it cannot draw in a corner notice rather than refusing the track. This
command runs the display's own rule list over every "marks" list in the file: an
error where a mark draws nothing, never draws or a step cannot run, and a
warning where a slot waits unread or the marks draw in an arrangement the author
may not have meant. With --json each finding has the stable "rule" id of the
rule that made it.

Types registered by plugins are not known to this command, so they come through
as warnings rather than errors. A plugin manifest (--plugin-manifest) lists the
types one plugin registers and their slots, and the top-level keys its
rootConfigurationSchema adds, and a config's use of those is then checked as
core's is. generateConfigManifest.ts, in a jbrowse-components checkout, writes
one from the plugin's built ESM bundle (--umd-plugin for a UMD one), a path or
the url a config's plugins entry names:

  node jbrowse-components/scripts/generateConfigManifest.ts \     --plugin
dist/my-plugin.esm.js --out my-plugin.manifest.json

The same checks are published as a JSON Schema at
https://jbrowse.org/jb2/schema/v5/config.json: a "$schema" line naming it at the
top of a config.json gives an editor completion and validation for every slot.
This command runs that schema first, then the cross-references a schema cannot
express — a trackId a session names that no track defines, an assembly a track
names that none defines.

Examples:

# check the config.json in the current directory
$ jbrowse validate

# check an installation directory, a specific config or a saved session
$ jbrowse validate /path/to/jb2/
$ jbrowse validate /path/to/config.json
$ jbrowse validate mysession.jbrowse

# machine-readable output
$ jbrowse validate config.json --json

# check a plugin's tracks and displays too
$ jbrowse validate config.json --plugin-manifest my-plugin.manifest.json
```

## jbrowse text-index

```text
Make a text-indexing file for any given track(s).

Usage: jbrowse text-index [options]

Options:
  -h, --help                 Show help

      --tracks               Specific tracks to index, formatted as comma
                             separated trackIds. If unspecified, indexes all
                             available tracks

      --excludeTracks        Specific tracks to exclude from indexing, formatted
                             as comma separated trackIds. To exclude a track
                             permanently, set metadata.skipTextIndex on it in
                             config.json instead (see Notes)

      --target               Path to config file in JB2 installation directory
                             to read from.

      --out                  Synonym for target

      --attributes           Comma separated list of attributes to index
                             [default: Name,ID,symbol,gene,locus_tag]

  -a, --assemblies           Specify the assembl(ies) to create an index for. If
                             unspecified, creates an index for each assembly in
                             the config

      --force                Overwrite previously existing indexes [default:
                             false]

  -q, --quiet                Hide the progress bars [default: false]

      --perTrack             If set, creates an index per track [default: false]

      --exclude              Comma separated list of feature types to exclude
                             from indexing. Unset, CDS and exon rows are skipped
                             where they have a Parent, and a parentless one,
                             which is the gene itself, is indexed

      --include              Comma separated list of feature types to index,
                             dropping every other type. Unset by default, which
                             indexes every type --exclude does not name. GFF3
                             only

      --prefixSize           Specify the prefix size for the ixx index. We
                             attempt to automatically calculate this, but you
                             can manually specify this too. If many genes have
                             similar gene IDs e.g. Z000000001, Z000000002 the
                             prefix size should be larger so that they get split
                             into different bins

      --file                 File or files to index (can be used to create trix
                             indexes for embedded component use cases not using
                             a config.json for example)

      --fileId               Set the trackId used for the indexes generated with
                             the --file argument

      --dryrun               Just print out tracks that will be indexed by the
                             process, without doing any indexing

Notes:

Individual tracks in config.json can be permanently excluded from indexing by
setting "metadata": { "skipTextIndex": true } on the track. Such tracks are
skipped even when indexing all tracks or a whole assembly, so you do not have to
pass --excludeTracks on every run.

Only tracks with an indexable adapter type (GenbankAdapter, Gff3Adapter,
Gff3TabixAdapter, GtfAdapter, GtfTabixAdapter, VcfAdapter, VcfTabixAdapter) are
indexed; tracks with other adapter types are skipped automatically.

GTF has no Name/ID attributes, so the default --attributes also match their GTF
spellings (gene_name, transcript_name, gene_id, transcript_id). A GFF3 row with
no Name, as in GENCODE, is named by its own gene_name or transcript_name.

--exclude names types not to index; --include names the only types to index.
Reach for --include when the file draws from a vocabulary you do not control: an
NCBI RefSeq GFF3 uses 115 feature types, 80 of them leaf records with no name to
search (a match is labelled with a bare UUID, a cDNA_match with an MD5, every
biological_region with the string "biological region"), so a deny list leaks
whichever type is added next while the allow list — gene, pseudogene and the
transcript types — does not grow. Both may be given: --include admits, --exclude
then narrows. Either can also be set per track in config.json as
textSearch.includeTypes / textSearch.excludeTypes, which takes precedence over
the flag.

Examples:

# indexes all tracks that it can find in the current directory's config.json
$ jbrowse text-index

# indexes specific trackIds that it can find in the current directory's config.json
$ jbrowse text-index --tracks=track1,track2,track3

# indexes all tracks except specific trackIds
$ jbrowse text-index --excludeTracks=track1,track2,track3

# indexes all tracks in a directory's config.json or in a specific config file
$ jbrowse text-index --out /path/to/jb2/

# indexes only a specific assembly, and overwrite what was previously there using force (which is needed if a previous index already existed)
$ jbrowse text-index -a hg19 --force

# create index for some files for use in @jbrowse/react-linear-genome-view2 or similar
$ jbrowse text-index --file myfile.gff3.gz --file myfile.vcf.gz --out indexes
```

## jbrowse admin-server

```text
Start up a small admin server for JBrowse configuration

Usage: jbrowse admin-server [root] [options]

Options:
  -h, --help                 Show help

  -p, --port                 Specified port to start the server on (default:
                             9090)

      --host                 Interface to bind to (default: 127.0.0.1). Use
                             0.0.0.0 to accept connections from other machines

      --root                 Path to the root of the JB2 installation (same as
                             the positional root)

      --bodySizeLimit        Size limit of the update message (default: 25mb)

Notes:

The admin-server lets a browser session write changes back to config.json on
disk, authorized by a one-time key printed in the startup URL. It binds to
127.0.0.1 so only this machine can reach it. The key gates the config routes,
but the rest of the JBrowse directory is served unauthenticated, so widen --host
only on a trusted network.

Examples:

# start the admin server for the JBrowse install in the current directory
$ jbrowse admin-server

# start on a specific port
$ jbrowse admin-server -p 8888

# point at a specific JBrowse installation directory
$ jbrowse admin-server /path/to/jb2/

# raise the body size limit for very large config updates
$ jbrowse admin-server --bodySizeLimit 100mb

# accept connections from other machines on the network
$ jbrowse admin-server --host 0.0.0.0
```

## jbrowse upgrade

```text
Upgrades JBrowse 2 to the newest release of this CLI's major version

Usage: jbrowse upgrade [localPath] [options]

Options:
  -h, --help                 Show help

  -l, --listVersions         Lists out all versions of JBrowse 2

  -t, --tag                  Version of JBrowse 2 to install. Format is v1.0.0.
                             Defaults to the newest release, or the newest
                             prerelease when this CLI is one

      --branch               Download a development build from a named git
                             branch

      --nightly              Download the latest development build from the main
                             branch

  -u, --url                  A direct URL to a JBrowse 2 release

      --clean                Removes the installation's static directory and its
                             *worker.js files before unpacking the new release,
                             so files the new release no longer ships do not
                             linger

Examples:

# Upgrades current directory to latest jbrowse release
$ jbrowse upgrade

# Upgrade jbrowse instance at a specific filesystem path
$ jbrowse upgrade /path/to/jbrowse2/installation

# Upgrade to a specific tag
$ jbrowse upgrade /path/to/jbrowse2/installation --tag v1.0.0

# List versions available on github
$ jbrowse upgrade --listVersions

# Upgrade from a specific URL
$ jbrowse upgrade --url https://sample.com/jbrowse2.zip

# Get nightly release from main branch
$ jbrowse upgrade --nightly
```

## jbrowse make-pif

```text
creates pairwise indexed PAF (PIF), with bgzip and tabix

Usage: jbrowse make-pif <file> [options]

Options:
  -h, --help                 Show help

      --out                  Where to write the output file. will write
                             ${file}.pif.gz and ${file}.pif.gz.tbi

      --csi                  Create a CSI index for the PIF file instead of TBI

      --coarse               Accuracy bound (bp) of the coarse tier. A coarse
                             row replaces its CIGAR with a coarse CIGAR (cr:Z:)
                             that keeps every indel longer than half this length
                             and folds the rest into runs, each run staying
                             within this many bp of the real alignment. Defaults
                             to 10000. The coarse tier (prefix T/Q) is emitted
                             alongside the per-row CIGAR fine tier by default so
                             whole-genome synteny views can auto-switch to it;
                             pass --no-coarse to omit it.

      --no-coarse            Do not emit the coarse tier; write only the per-row
                             CIGAR fine tier.

      --threads              Compression threads for bgzip. Defaults to 4. Raise
                             it on a machine with cores to spare, or set 1 to
                             leave the rest of the machine alone.

      --format-version       Print the PIF format version this command writes
                             (the header's version:i:) and exit. A pipeline can
                             stamp its PIFs with it and rebuild them only when
                             it changes.

Notes:

Use --csi for assemblies containing sequences longer than ~512 Mb. The default
TBI index cannot address coordinates beyond 2^29 (~536 Mb), so a CSI index is
required for large chromosomes (e.g. some plant and amphibian genomes). Requires
sh, sort, bgzip, and tabix on the PATH. Every row ends with mi:f:, its contig
pair's mean identity. A PIF built before make-pif wrote it carries none, and the
format version did not change with it, so rebuild such a PIF to color it by mean
identity.

Examples:

# creates input.pif.gz and input.pif.gz.tbi in the current directory
$ jbrowse make-pif input.paf

# specify the output file, also creates output.pif.gz.tbi
$ jbrowse make-pif input.paf --out output.pif.gz

# use a CSI index for assemblies with chromosomes longer than ~512 Mb
$ jbrowse make-pif input.paf --csi

# a looser coarse tier: runs within 50kb of the alignment, indels over 25kb kept
$ jbrowse make-pif input.paf --coarse 50000

# emit only the per-row CIGAR fine tier, skipping the coarse tier
$ jbrowse make-pif input.paf --no-coarse

# give bgzip more (or fewer) compression threads than the default 4
$ jbrowse make-pif input.paf --threads 8

# print the PIF format version, e.g. to decide whether a PIF needs rebuilding
$ jbrowse make-pif --format-version
```

## jbrowse make-density

```text
Counts feature starts per bin into a bigWig, which add-track turns into a
quantitative track of where the features are

Usage: jbrowse make-density <file> [options]

Options:
  -h, --help                 Show help

      --bin                  Width of each bin, in bp [default: 1000]

      --chrom-sizes          Two-column reference name and length table for the
                             assembly the file is on

      --assembly             FASTA of the assembly the file is on; its .fai
                             supplies the reference lengths, in place of
                             --chrom-sizes

      --out                  Where to write the bigWig. Defaults to
                             <file>.density.bw beside the input

Notes:

GFF3 counts only top-level features — a line whose attributes have no Parent= —
so a gene is one count rather than one per exon. GTF counts its transcript rows
where it has any, and every row otherwise. BED and VCF have no parent link to
follow, so every record counts.

Every base is covered, empty bins as zero, so the zoomed-out summaries a bigWig
keeps average over real counts rather than only the bins that hold something.

BAM and CRAM are out of scope: read depth is not feature density, and the tools
that compute it (bamCoverage, mosdepth) already write it as a bigWig or
bedGraph.

Requires bedGraphToBigWig (UCSC) on the PATH.

Examples:

# writes genes.gff3.density.bw beside the input, in 1kb bins
$ jbrowse make-density genes.gff3.gz --chrom-sizes hg38.chrom.sizes

# take the reference lengths from the assembly FASTA index instead
$ jbrowse make-density variants.vcf.gz --assembly hg38.fa

# coarser bins, and a name of your own
$ jbrowse make-density genes.gff3.gz --assembly hg38.fa --bin 10000 --out genes.10kb.bw
```

## jbrowse sort-gff

```text
Sort a GFF or GTF for tabix — the two share a refname/start column layout. It is
`sort -k1,1 -k4,4n` with LC_ALL=C and a tab separator, plus every line starting
with # kept at the top rather than sorted into the data, and blank lines
dropped, which tabix rejects. A `##FASTA` section, which Prokka and Bakta
append, is dropped with its pragma: tabix cannot index sequence lines, so load
the sequence as the assembly. Takes a file, or the same data on stdin, gzipped
or not

Usage: jbrowse sort-gff [file] [options]

Options:
  -h, --help                 Show help

Examples:

# sort gff and pipe to bgzip
$ jbrowse sort-gff input.gff | bgzip > sorted.gff.gz
$ tabix sorted.gff.gz

# sort gff from stdin
$ cat input.gff | jbrowse sort-gff | bgzip > sorted.gff.gz

# also works on GTF
$ jbrowse sort-gff input.gtf | bgzip > sorted.gtf.gz
$ tabix -p gff sorted.gtf.gz
```

## jbrowse sort-bed

```text
Sort a BED file for tabix. It is `sort -k1,1 -k2,2n` with LC_ALL=C and a tab
separator, plus every line starting with # kept at the top rather than sorted
into the data, and blank lines and the `track` and `browser` lines of a UCSC
custom track dropped, which tabix rejects. Takes a file, or the same data on
stdin, gzipped or not

Usage: jbrowse sort-bed [file] [options]

Options:
  -h, --help                 Show help

Examples:

# sort bed and pipe to bgzip
$ jbrowse sort-bed input.bed | bgzip > sorted.bed.gz
$ tabix sorted.bed.gz

# OR pipe data via stdin: cat file.bed | jbrowse sort-bed | bgzip > sorted.bed.gz
```

## jbrowse add-connection

```text
Add a connection to a JBrowse 2 configuration

Usage: jbrowse add-connection <connectionUrl> [options]

Options:
  -h, --help                 Show help

  -t, --type                 Type of connection (e.g. JBrowse1Connection,
                             UCSCTrackHubConnection, JB2TrackHubConnection, or
                             one a plugin registers)

  -a, --assemblyNames        For a UCSC or JBrowse 2 hub: optional comma
                             separated list of the genomes to load. For
                             JBrowse1: a single assembly name

  -c, --config               Extra config settings to add to connection in JSON
                             object format

      --connectionId         Id for the connection that must be unique to
                             JBrowse

  -n, --name                 Name of the connection. Defaults to connectionId if
                             not provided

      --target               Path to config file in JB2 installation directory
                             to write out to

      --out                  Synonym for target

  -f, --force                Overwrite existing connection if one with the same
                             id exists

Examples:

# add a JBrowse 1 data directory connection (type inferred from the jbrowse/data path)
$ jbrowse add-connection https://mysite.com/jbrowse/data/ -a hg19

# force the JBrowse1Connection type for a non-standard data folder path
$ jbrowse add-connection https://mysite.com/jbrowse/custom_data_folder/ --type JBrowse1Connection -a hg38

# add a UCSC track hub (type inferred from the hub.txt filename)
$ jbrowse add-connection https://mysite.com/path/to/hub.txt

# force the UCSCTrackHubConnection type for a hub file not named hub.txt
$ jbrowse add-connection https://mysite.com/path/to/custom_hub_name.txt --type UCSCTrackHubConnection

# subscribe to the tracks of another JBrowse 2 instance (type inferred from the config.json filename)
$ jbrowse add-connection https://mysite.com/jbrowse2/config.json -a hg38

# add a connection type a plugin registers, its location in the plugin's own slot
$ jbrowse add-connection https://mysite.com/path/to/source --type MyPluginConnection --config '{"sourceLocation":{"uri":"https://mysite.com/path/to/source","locationType":"UriLocation"}}' -a hg19

# set an explicit id/name and write to a specific config file
$ jbrowse add-connection https://mysite.com/path/to/hub.txt --connectionId newId --name newName --target /path/to/jb2/installation/config.json
```

## jbrowse add-track-json

```text
Add a track configuration directly from a JSON hunk to the JBrowse 2
configuration

Usage: jbrowse add-track-json <track> [options]

Options:
  -h, --help                 Show help

  -u, --update               Update the contents of an existing track, matched
                             based on trackId

      --target               Path to config file in JB2 installation directory
                             to write out to

      --out                  Synonym for target

Notes:

The track argument is a JSON file, inline JSON, or "-" to read the JSON from
stdin, so a track config can be generated and piped straight in.

Examples:

# add a track from a JSON file
$ jbrowse add-track-json track.json

# update an existing track (matched by trackId) with new JSON contents
$ jbrowse add-track-json track.json --update

# pass the track config inline instead of via a file
$ jbrowse add-track-json '{"type":"FeatureTrack","trackId":"genes","assemblyNames":["hg38"],"adapter":{"type":"Gff3TabixAdapter","gffGzLocation":{"uri":"genes.gff.gz"}}}'

# pipe the track config in from another program
$ jq '.tracks[0]' other/config.json | jbrowse add-track-json -

# write to a config.json in a specific installation directory
$ jbrowse add-track-json track.json --out /path/to/jb2/
```

## jbrowse remove-track

```text
Remove a track configuration from a JBrowse 2 configuration. Be aware that this
can cause crashes in saved sessions that refer to this track!

Usage: jbrowse remove-track <trackId> [options]

Options:
  -h, --help                 Show help

      --target               Path to config file in JB2 installation directory
                             to write out to

      --out                  Synonym for target

Examples:

# remove a track from the config.json in the current directory
$ jbrowse remove-track my_track_id

# remove a track from a config.json in a specific installation directory
$ jbrowse remove-track my_track_id --out /path/to/jb2/

# remove a track from a specific config file
$ jbrowse remove-track my_track_id --target /path/to/jb2/config.json
```

## jbrowse set-default-session

```text
Set a default session with views and tracks

Usage: jbrowse set-default-session [options]

Options:
  -h, --help                 Show help

  -s, --session              set path to a file containing session in json
                             format, or a config.json to take the defaultSession
                             of, or "-" to read it from stdin (required, unless
                             using delete/currentSession flags)

  -n, --name                 Give a name for the default session (overrides any
                             name in the session file; defaults to "New Default
                             Session")

  -c, --currentSession       List out the current default session

      --target               Path to config file in JB2 installation directory
                             to write out to

      --out                  Synonym for target

      --delete               Delete any existing default session.

Examples:

# set default session for the config.json in your current directory
$ jbrowse set-default-session --session /path/to/default/session.json

# make session.json the defaultSession on the specified target config.json file
$ jbrowse set-default-session --target /path/to/jb2/installation/config.json --session session.json

# override the name stored in the session file
$ jbrowse set-default-session --session session.json --name "My default view"

# pipe a session in from another program
$ jq '.defaultSession' other/config.json | jbrowse set-default-session --session -

# print the current default session
$ jbrowse set-default-session --currentSession

# remove the existing default session
$ jbrowse set-default-session --delete
```
