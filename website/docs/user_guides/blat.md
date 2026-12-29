---
title: BLAT and in-silico PCR
description:
  Map a sequence to genome coordinates, and find where primers amplify
guide_category: Sequence tools
search_tags: blast primer
---

**BLAT search** and **In-silico PCR**, in the **Tools** menu, find where a
sequence is in the genome. Both query UCSC's servers and add the hits as a
track, with a list of every hit to go to the one you want. The two items come
from the `blat` plugin.

## Hosted genomes and setup

The two items are already there, with no UCSC account needed, on:

- **JBrowse Web:** every genome on
  [genomes.jbrowse.org](https://genomes.jbrowse.org)
- **JBrowse Desktop:** every genome opened from **Browse hosted genomes** on the
  start screen

For a genome opened from your own files or config, set them up once:

1. List the plugin in the config:

   ```json
   {
     "$schema": "https://jbrowse.org/jb2/schema/v5/config.json",
     "plugins": [
       {
         "name": "Blat",
         "url": "https://jbrowse.org/plugins/jbrowse-plugin-blat/latest/dist/jbrowse-plugin-blat.umd.production.min.js"
       }
     ]
   }
   ```

2. Check that UCSC hosts the assembly. Use its UCSC name, or
   [set the database](#which-database-gets-searched).
3. For a genome UCSC does not host, run a UCSC Genome Browser mirror that has
   it, and enter that in the dialog's server field. The browser calls the server
   directly, so it has to send CORS headers or share your JBrowse's origin.

## BLAT search

Choose **Tools → BLAT search...**, paste a DNA sequence or FASTA, pick the
assembly, and submit.

<Figure src="/img/desktop-blat-steps.png" caption="A BLAT search on hg19: the dialog with a stretch of HBG2 pasted (1), and its hits on HBG2 and on the paralog HBG1, whose ticks mark the bases that differ."/>

A results panel in the side drawer lists the hits, ranked by UCSC's `pslScore`,
with the percent identity and the fraction of the query each covers. The view
stays where it was until you click one, since the top-scoring hit is not always
the right one.

The hits also draw as an alignments track named after the query, each the way a
read is:

- **Mismatches** mark every base that disagrees with the reference, which tells
  a hit that is your sequence from one that only scores well.
- **Gaps:** a gap in the reference is a deletion, a gap in the query an
  insertion, and the unaligned ends of the query are soft clips.
- **Introns** draw as thin lines, as in a spliced RNA-seq read. A hit counts as
  spliced when at least half of its long reference gaps sit on splice sites
  (GT…AG, or CT…AC on the other strand). Every other gap draws as a deletion.
- **Secondary hits:** the best-scoring placement of a query is primary and the
  others secondary, so they stay off the best hit's row.

Pasting FASTA searches each record separately:

- **Limits:** up to 25 records, 25 kb in any one record and 50 kb across the
  submission.
- **Names:** each hit has the name of the record it came from, or `YourSeq` for
  a sequence with no header.
- **Results:** the results panel lists the hits under each record, and says
  which records had none.

### Starting from a read or a selection

The dialog can open already filled in. The search runs when you press Submit.

- **From a read:** right-click it in an alignments track and choose **Launch →
  BLAT read** for its whole sequence.
- **From a read's clipped ends:** **Launch → BLAT soft-clipped bases** searches
  each clipped end of 20 bases or more as a separate record, named
  `<read>_left_clip` or `<read>_right_clip` for its side in the pileup. A clip
  that maps elsewhere marks a breakpoint, a chimeric read or an insertion of
  sequence from another locus.
- **From the reference:** drag across the ruler and choose **Launch → BLAT
  selection**, which finds the region's paralogs and duplicated copies. A
  selection over several displayed regions is one record per region.

An item is disabled, with the reason in its tooltip, when the sequence is over
the limits above.

### Which database gets searched

The dialog picks the UCSC database from the assembly you choose, in this order:

1. the `sequence.metadata.blatDb` in the assembly's config, when there is one
2. the UCSC name for a common alias, such as `hg38` for `GRCh38` or `hs1` for
   `T2T-CHM13v2.0`
3. the assembly's name as it is

**Show advanced settings** has the result, and you can type over it, including
with a GenArk accession such as `GCF_000001405.40`.

A genome opened from your own files is usually not on UCSC, and the dialog warns
before you submit. If UCSC has a database for it, set it under advanced
settings. To scan for an exact pattern without UCSC, use
[](/docs/user_guides/sequence_search).

### The shared server

UCSC takes BLAT queries from programs only with an apiKey, one at a time per
key. Both dialogs send theirs to a jbrowse.org server that holds a key, which
everyone using it shares:

- **Queue:** a search made while another runs waits its turn, and the dialog
  says how long.
- **Quota:** each network gets a share per hour and per day. Past it, the dialog
  says when the share renews.
- **Your own server:** the server field in **Show advanced settings** takes a
  mirror or a proxy. A site with its own UCSC apiKey can deploy
  [the jbrowse.org one](https://github.com/GMOD/jbrowse-components/tree/main/products/aws/blat-proxy),
  a small AWS Lambda.

## In-silico PCR

Choose **Tools → In-silico PCR...** and enter a forward and a reverse primer to
find where the pair amplifies. The maximum product size is 4,000 bp unless you
change it. The search uses UCSC's `hgPcr` through the same shared server, and
picks the database the same way as BLAT search.

<Figure src="/img/desktop-ispcr.png" caption="The In-silico PCR dialog on hg19."/>

The results panel lists every product with its size, to compare against a gel,
where products of similar size will not resolve. It says when there is more than
one. Click a product to go to it.

Each product draws as a read pair. The two primers point at each other,
whichever strand the product is on, and the line between them is the unsequenced
interior. A base where a primer disagrees with the template is a mismatch.

<Figure src="/img/desktop-ispcr-results.png" caption="A primer pair for TP53 exon 8 drawn as a read pair, facing inward across the product. The tick is a base that does not match the template."/>

UCSC reports a product by these rules:

- **3' end:** the last 15 bases of each primer must match exactly.
- **Reverse primer's 5' tail:** needs at least two matches per mismatch. A
  20-mer over one SNP still amplifies, and one with two mismatches in its first
  five bases does not.
- **Forward primer's 5' tail:** not checked.

## Notes

Results are saved with the session. Each search adds another track, so delete
the ones you are done with from the track selector.

## See also

- [](/docs/user_guides/sequence_search)
- [](/docs/user_guides/sequence_track)
