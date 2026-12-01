---
name: one-track-list-hierarchy-drawn-calmly
description: UCSC-derived track lists sprawl (hg38 799 rows against UCSC's ~117 entries), and folders, subcategory bars and a set-row prototype each added a second hierarchy beside the category tree. Read before adding a grouping concept to the track selector or changing how jb2hubs writes `category`.
---

# One track list hierarchy, drawn calmly

Colin, 2026-11-17, of a set-row prototype: "a hack-around our existing
hierarchical tracklist … which proves that our existing hierarchy is too 'noisy'
to be used for things like this … and i question what the right answer is".
Nothing is built.

jb2hubs writes `category: [group]` and folds the UCSC container into the name:
hg38 799 rows against UCSC's ~117 entries (largest group 276 against 17), hg19
528/~141, hs1 627/~35, mm39 143/~38. The median container has 3 tracks.

Tried, each a second hierarchy or rejected:

- **Folders** (`defaultFolderCategories`): one row opening a modal. Kept for now;
  no hosted config uses it.
- **Subcategory bars** (`category: [group, set]`): a 40 px bar reads as a section
  header.
- **Set rows**: a level-2 category as a track-height row whose checkbox turns on
  its defaults. hg38 Genes 63 → 22. Rejected as a sub-hierarchy.
- **Calm rows**: levels below the top as 22 px rows, hg38 799 → 122. Colin: "no i
  do not like this". With no bars at any depth, expanded configs lost headings.

Candidates: no hierarchy below groups, with each composite that is one
measurement over samples a multi-row track (Fiber-seq took hg38 to 558; SGDP
Copy Number and T2T Encode next); or a coarse tree to browse and the table with
filter chips to pick.

Constraints: NCBI RefSeq stays one click; "no new tree folders"; a change that
adds closed levels lands here before jb2hubs emits them, since collapse defaults
apply only until `collapsedCategories` is first written; jb2hubs must emit set
membership and a resolved default.
