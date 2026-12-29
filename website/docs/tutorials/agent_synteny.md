---
title: Driving JBrowse with an AI agent (two Drosophila genomes)
sidebar_label: AI agent (two fly genomes)
description:
  Ask an AI agent, in plain words, to align two fruit fly species, build the
  views, and find where the two genomes run in opposite directions
guide_category: Tutorials
tutorial_category: Automation
---

An AI agent can align two genomes, open them in JBrowse Desktop and look for
what you ask about. Here one works through four requests on two fruit fly
species of the _Drosophila simulans_ complex:

- align the two genomes
- plot them
- find where they run in opposite directions
- open what it found

<Figure caption="A stretch of the X chromosome that the agent found and opened. It is reversed in D. mauritiana (blue), between forward blocks (red)." src="/img/agent_synteny/inversion_x.png" />

## Prerequisites

- JBrowse Desktop 5.0.0 or later, installed and running (see the
  [desktop quickstart](/docs/quickstart_desktop))
- an MCP client that can run shell commands, such as Claude Code, set up as in
  [](/docs/agents). A client with no shell leaves the download and alignment to
  you
- [minimap2](https://github.com/lh3/minimap2)
- htslib (`bgzip`, `tabix`), which `jbrowse make-pif` calls
- `node`, for the [JBrowse CLI](/docs/cli)

<!-- BEGIN GENERATED TUTORIAL_INSTALL minimap2,htslib,node,jbrowse-cli -->

```bash
# Debian/Ubuntu
sudo apt install minimap2 tabix nodejs
# or conda, which has every tool above
conda install -c bioconda -c conda-forge minimap2 htslib nodejs
# any platform
npm install -g @jbrowse/cli@next
```

<!-- END GENERATED TUTORIAL_INSTALL minimap2,htslib,node,jbrowse-cli -->

## The data

Both assemblies are hosted GenArk genomes, each with its sequence, chromosome
aliases, RefSeq genes and a gene name index:
[_D. simulans_](https://genomes.jbrowse.org/accession/GCF_016746395.2/) and
[_D. mauritiana_](https://genomes.jbrowse.org/accession/GCF_004382145.1/).

The agent downloads both sequences and aligns them, which took 7 minutes on 16
threads and 14 GB of memory. Fewer cores take longer. For your own pair, name
your two FASTA files in the first request.

| What it is                                          | File                                                                                                                        |
| --------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| _D. simulans_ sequence, `sim.fa.gz` below (43 MB)   | [GCF_016746395.2.fa.gz](https://genome-browser.s3.amazonaws.com/hubs/GCF/016/746/395/GCF_016746395.2/GCF_016746395.2.fa.gz) |
| _D. mauritiana_ sequence, `mau.fa.gz` below (47 MB) | [GCF_004382145.1.fa.gz](https://genome-browser.s3.amazonaws.com/hubs/GCF/004/382/145/GCF_004382145.1/GCF_004382145.1.fa.gz) |

## Ask the agent to align and open the two genomes

The first request:

```text
Align D. simulans GCF_016746395.2 against D. mauritiana GCF_004382145.1 with
minimap2. Run it in the background and poll it, and when it is done index it
and open both genomes side by side, with their gene tracks and the alignment
between them.
```

The agent runs the aligner:

<!-- from: scripts/build_fly_agent_synteny.sh -->

```bash
# asm20: the two species diverge past the 1% asm10 allows
# --eqx: split CIGAR matches (=) from mismatches (X)
# -t: one thread per core
minimap2 -t "$(getconf _NPROCESSORS_ONLN)" -cx asm20 --eqx mau.fa.gz sim.fa.gz > sim_vs_mau.paf
```

The request says to run it in the background because the alignment outlasts a
tool call. Without that, the call times out and the agent reports a failure that
did not happen.

The agent then indexes the PAF, so JBrowse can read one region without parsing
the whole file:

<!-- from: scripts/build_fly_agent_synteny.sh -->

```bash
jbrowse make-pif sim_vs_mau.paf
```

The agent then writes a config and opens it with the `open` tool of the JBrowse
MCP server. The config has:

- both assemblies and their gene tracks, copied from the two genomes.jbrowse.org
  hub configs
- full URLs for the files the hubs name by relative path, such as the chromAlias
- the alignment, as a synteny track:

```json addtrack
{
  "type": "SyntenyTrack",
  "trackId": "sim_vs_mau",
  "name": "D. simulans vs D. mauritiana",
  "assemblyNames": ["GCF_016746395.2", "GCF_004382145.1"],
  "adapter": {
    "type": "PIFAdapter",
    "uri": "sim_vs_mau.pif.gz",
    "assemblyNames": ["GCF_016746395.2", "GCF_004382145.1"]
  }
}
```

In `assemblyNames` the query (`sim.fa.gz`, the second `minimap2` argument) comes
first and the target second. In the other order no chromosome name matches its
assembly, and the synteny band is empty.

To open a pair you have already aligned, set `uri` to your `.pif.gz`, with its
`.tbi` beside it, and load both assemblies.

## Ask for a dotplot restricted to the chromosome arms

```text
Add a dotplot of the same two assemblies underneath.
```

Scaffolds not assigned to a chromosome interleave both axes. Restricted to the
chromosome arms, the plot shows one diagonal:

```text
Restrict both dotplot axes to chr2L, chr2R, chr3L, chr3R, chr4 and chrX.
```

Add the strand colors, blue for reversed blocks and red for forward ones:

```text
Color the dotplot and the synteny view by strand.
```

<Figure caption="D. simulans (x) against D. mauritiana (y), cut to the chromosome arms and colored by strand: one forward diagonal (red), broken by reversed stretches (blue) at the start of 2R and on X." src="/img/agent_synteny/dotplot_arms.png" />

## Ask where the two genomes run in opposite directions

```text
Where do the two genomes run in opposite directions? Answer from the
alignment file, not from the dotplot, and show me the numbers.
```

Without "from the alignment file" the agent describes the dotplot, where a
reversed block a few hundred kilobases wide is a few pixels. With it, the agent
totals the aligned bases per arm and strand, at mapping quality (MAPQ) 30 or
better:

<details>
<summary>The command the agent wrote</summary>

```bash
awk -F'\t' '
BEGIN {
  # the arm each RefSeq accession is, from the chromAlias files
  split("NC_052520.2 2L NC_052521.2 2R NC_052522.2 3L NC_052523.2 3R NC_052524.2 4 NC_052525.2 X", a, " ")
  split("NC_046667.1 2L NC_046668.1 2R NC_046669.1 3L NC_046670.1 3R NC_046671.1 4 NC_046672.1 X", b, " ")
  for (i = 1; i in a; i += 2) q[a[i]] = a[i+1]
  for (i = 1; i in b; i += 2) t[b[i]] = b[i+1]
}
# $12 is MAPQ, $5 the strand, $4-$3 the aligned length on the query
$12 >= 30 && ($1 in q) && ($6 in t) && q[$1] == t[$6] {
  aligned[q[$1]] += $4 - $3
  if ($5 == "-") reverse[q[$1]] += $4 - $3
}
END {
  for (k in aligned)
    printf "%-3s %6.2f Mb aligned, %5.2f%% reverse\n", k, aligned[k]/1e6, 100*reverse[k]/aligned[k]
}' sim_vs_mau.paf | sort
```

```text output
2L   22.37 Mb aligned,  0.28% reverse
2R   20.76 Mb aligned,  5.06% reverse
3L   22.80 Mb aligned,  0.02% reverse
3R   27.24 Mb aligned,  0.01% reverse
4     1.10 Mb aligned,  0.00% reverse
X    21.21 Mb aligned,  4.45% reverse
```

</details>

A second request finds the places on each arm:

```text
Group the reverse-strand blocks of 5 kb or more on each arm, starting a new
group where 500 kb of simulans passes with none. Give me each group's
coordinates in both genomes.
```

| Arm | _D. simulans_ (Mb) | _D. mauritiana_ (Mb) | Reversed bases (kb) |
| --- | ------------------ | -------------------- | ------------------- |
| 2L  | 23.76-23.86        | 23.61-23.73          | 50                  |
| 2R  | 0.06-2.26          | 0.63-3.65            | 829                 |
| X   | 8.30-8.75          | 8.53-8.98            | 448                 |
| X   | 21.44-22.03        | 21.46-22.87          | 477                 |

Apply the same cuts to the view, so you can check it against these numbers:

```text
In the synteny view, hide alignments with MAPQ under 30 or shorter than 5 kb.
Hide the indels and the marks for alignments that end off screen too.
```

## Ask the agent to open the 2R and X regions

Open each region by its coordinates. Ask the agent to screenshot what it opens
and read the image back: a wrong track id or an empty region still looks like a
working browser.

```text
Close the gene tracks and take the synteny view to the 2R region, with simulans
at chr2R:1-1,800,000 and mauritiana at chr2R:1,600,000-3,700,000.
```

This window holds the largest reversed blocks of the 2R group, not all of them.

<Figure caption="The start of 2R. Blue ribbons are blocks reversed in mauritiana, and red ones are forward blocks." src="/img/agent_synteny/inversion_2r.png" />

Then ask for the first X region, the figure at the top of the page. About 450 kb
of simulans X is reversed in mauritiana there.

```text
Now chrX:8,100,000-8,950,000 in simulans over chrX:8,330,000-9,180,000 in
mauritiana.
```

## Reproduce it end to end

[`build_fly_agent_synteny.sh`](https://github.com/GMOD/jbrowse-components/blob/main/scripts/build_fly_agent_synteny.sh)
runs the pipeline without the agent. It needs the tools in
[Prerequisites](#prerequisites), plus `jq` and `curl`. The script:

- downloads both genomes from UCSC
- aligns simulans against mauritiana with minimap2
- indexes the PAF as PIF
- takes each genome's list of chromosomes from NCBI, so a whole-genome view
  opens without the
  [unplaced scaffolds](/docs/user_guides/linear_synteny_view#unplaced-scaffolds)
- merges the two hosted configs and the synteny track into one `config.json` to
  open in Desktop

```bash
curl -O https://raw.githubusercontent.com/GMOD/jbrowse-components/main/scripts/build_fly_agent_synteny.sh
bash build_fly_agent_synteny.sh fly_agent_synteny_build
```

## See also

- [](/docs/agents)
- [](/docs/agents_recipes)
- [](/docs/agents_live_model)
- [](/docs/tutorials/synteny_visualization)

## Citations

- Chakraborty et al. (2021).
  [Evolution of genome structure in the _Drosophila simulans_ species complex](https://doi.org/10.1101/gr.263442.120)
- Li (2018).
  [Minimap2: pairwise alignment for nucleotide sequences](https://doi.org/10.1093/bioinformatics/bty191)
