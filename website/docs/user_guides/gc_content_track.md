---
title: GC content track
description: Compute GC content or GC skew directly from a reference sequence
guide_category: Track types
---

A GC content track plots the base composition of the reference genome from its
sequence, with no data file. The profile shows GC-rich and GC-poor regions such
as isochores. GC skew, from the same track, changes sign at the replication
origin of many bacterial genomes.

<Figure caption="GC content, GC skew and cumulative GC skew computed on the fly across the H. pylori chromosome. The cumulative curve peaks at the terminus and bottoms out near the origin." src="/img/gc_content.png" />

## Launching a GC content track from the sequence

Choose **Add GC content track** in the ... menu of the reference sequence track
in the track selector, or under **Track actions** in the menu of an open one. It
works for any assembly with a sequence, such as a 2bit or indexed FASTA.

## GC content vs GC skew

The top of the track menu's **GC parameters** submenu picks the calculation (the
adapter's [`op`](/docs/config/gccontentadapter/#slot-op) slot):

| Calculation            | What it plots                                                                   | Reading it                                                                       |
| ---------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **GC content**         | The fraction of A, C, G and T bases in each window that are G or C, from 0 to 1 | GC-rich against GC-poor                                                          |
| **GC skew**            | `(G − C) / (G + C)` in each window                                              | Around zero; in many bacterial genomes the sign flips at the origin and terminus |
| **Cumulative GC skew** | The count of G minus the count of C from the first base of the sequence         | In many bacterial chromosomes, lowest at the origin and highest at the terminus  |

A sign flip that is hard to place in a noisy skew plot is a turning point in the
cumulative one. Where that curve crosses zero marks nothing, so give it a single
plot color in place of the default blue above zero and red below, as in the
[cumulative skew example](/docs/config/gccontenttrack).

<Tour name="user_guides/cumulative_gc_skew" caption="Go from GC content to cumulative skew yourself, with each menu pointed out in JBrowse." />

## Adjusting the window

The same **GC parameters** submenu sets the sliding window:

- **Window size** is how many bases each point averages over
  ([`window`](/docs/config/gccontentadapter/#slot-window)). A larger window is
  smoother, and a smaller one shows finer structure.
- **Step follows zoom**, on by default, places about one point per pixel. A
  window narrower than the step widens to it, so every base counts toward a
  point.
- **Step size** appears with **Step follows zoom** off, and sets a fixed
  distance between windows. A step smaller than the window overlaps them for a
  smoother curve.

`N` and the other ambiguity codes count toward neither the GC bases nor the
total, so content and skew draw nothing over an assembly gap.

### Large genomes

- **A whole chromosome in view:** the track reads every base of it, so a
  precomputed GC bigWig such as UCSC's `gc5Base` loads faster.
- **Cumulative GC skew** has no window, and reads the sequence from its first
  base to the end of the view. Far along a large chromosome the track asks
  before loading, and zooming in does not avoid that.

## Display options

The track menu also has the
[quantitative track](/docs/user_guides/quantitative_track) options, such as plot
type, a log scale and a pinned min and max.

**Save track data...** writes the scores as BedGraph. With **Step follows zoom**
on, the file has one score per window instead of one per pixel.

## See also

- [](/docs/user_guides/quantitative_track)
- [](/docs/user_guides/sequence_track)
- [GCContentAdapter configuration](/docs/config/gccontentadapter)
