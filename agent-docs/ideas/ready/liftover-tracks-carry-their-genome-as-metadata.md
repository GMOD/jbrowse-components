---
name: liftover-tracks-carry-their-genome-as-metadata
description: liftOver tracks are 242 of hg38's 573 and 76 of mm39's 145, named "hg38 to Alpaca (vicPac2) liftOver" with no metadata, so the track table has nothing to group them by. jb2hubs could write the genome and its clade as fields.
---

# liftOver tracks carry their genome as metadata

In the hosted UCSC configs of 2026-12-22, `Pairwise alignments` is the largest
category on hg38 (242 of 573 tracks), hg19 (117 of 491) and mm39 (76 of 145).
Each track is one partner genome, every name repeats the target and "liftOver",
and none carries metadata.

jb2hubs writes the partner's common name and clade into each track's `metadata`.
The table's columns and the filter chips then group them with no change here
([ADR-269](../../architecture-decision-records/adr-269-the-track-table-shows-the-fields-that-group-tracks.md)),
and the clade narrows the list to, say, primates. The names could then drop the
repeated words.
