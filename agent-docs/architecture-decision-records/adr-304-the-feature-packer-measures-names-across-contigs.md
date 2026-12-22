---
status: Accepted
summary: "Contigs a name reaches across pack into one set of rows on the axis the view draws, so a name never prints over the next contig's; nothing is moved or dropped at draw time"
---

# ADR-304: The feature packer measures names across contigs

## Status

Accepted (2026-12-22).

## Context

A feature track packed each contig alone, but a name draws past its contig's
end. In a whole-genome view a third of the names printed over a name or a gene
of the next chromosome. The same happened at a circular contig's origin, where
the end is shown before the start, and between regions of one contig out of
order.

## Decision

- **A run is regions side by side on one ref, in order, each drawn where the
  last ends**, measured on the drawn axis collapsed introns already used. A
  region missing between two others, or holding no record in the variants band,
  parts them, since the view still draws its width.
- **Runs a label reaches across pack together, on the axis the view draws.** A
  body is held inside its own run, as its region clips it. So do the runs of one
  ref, for a feature drawn twice to get one Y. Every other run packs alone, so
  with names hidden a contig keeps the rows it always had, unless a region's
  edge clips one of its genes.
- **Each region records where the view draws it when it is fetched**, so a
  neighbour still loading keeps its width.
- **A gene the edge of a displayed region clips is measured and named from that
  edge**, at both ends of every region, as a gene a collapsed intron cuts
  already was. Cut to under 5 px it goes unnamed. The note on what the fit hid
  leaves it out, since a taller track would not bring the name back.
- **Until a layout has covered the view, a region's arrival packs without the
  rows on screen**, so a first load draws the same whatever order its regions
  arrive in. After that an arrival keeps placed genes on their rows, so rows
  depend on the zooms and pans that led to a view, as they did inside a contig.
- **A feature claims one width down its whole box**, the 3 px a name keeps clear
  before it included, up to a seam or the run's own edge. Claimed on the name's
  rows alone, that clearance refused a gene for its name and slid it part of a
  row down.

## Cost

A genome arriving one contig at a time costs what it did with names hidden. With
names drawn the fit now has a collision to solve: 24 contigs of 4 genes take
about 60 ms over the load against 4 ms, under 3 ms an arrival. Each arrival
repacks the contigs its names chain to, so past the density where names switch
off the cost would run away (400 contigs of 10 genes: 30 times as long), and
that switch is what bounds it.

A named gene starting within 3 px of an unnamed one's end no longer shares its
row. One drawn from a collapsed-intron seam stacks below whatever ends there,
where its name used to hang beside it.

## Rejected alternatives

- **Moving or dropping a colliding name at draw time.** It lost 7 of 24 names in
  a whole-genome view, still overprinted where rows were crowded, and cost each
  pan frame up to 2 ms.
- **Keeping the rows on screen during the first load too.** Two loads of one
  view put most genes on different rows, and the stack is about 10% taller.
- **Dropping that clearance.** Tracks came out slightly shorter, but the exons
  of a taller gene could again end a pixel from a name.
- **One set of rows for the whole view.** The same picture, but every arrival
  repacks and re-uploads every contig.
