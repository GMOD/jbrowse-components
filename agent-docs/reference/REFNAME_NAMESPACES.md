---
name: refname-namespaces
description: Why `refName` means two different things either side of the RPC boundary, which side may canonicalize, and the sequence adapter the rename derives. Read before comparing a fetched refName or adding an RPC that returns one.
kind: spec
---

# The two refName namespaces

`renameRegionsIfNeeded` rewrites a request's `regions[]` into the **adapter's**
naming scheme inside `serializeArguments`. So `refName` means the assembly's
canonical name before the RPC boundary and the file's name after it, in the same
field of the same type. `util/renameRegions.ts` states this in its header.

The rename is **one-way**: nothing in the RPC layer renames a result on the way
back. Each plugin that needs the return direction has built its own.

## The rule: is the answer about a region you asked for?

A one-way rename suffices exactly while an RPC's answer describes the regions the
caller requested. It breaks when an answer names a location the caller did **not**
request: a mate, a breakend, an arc partner, a synteny target, an index SNP. That
refName arrives in the file's spelling, and everything on the main thread it
meets (`dynamicBlocks`, `displayedRegions`, `assembly.refNames`) is canonical.
Feature-to-feature comparisons are safe because both operands come from one
fetch; only feature-against-view-state straddles.

## Main-thread normalization

Any reading of user-supplied refName text resolves through
`getCanonicalRefName2`, which handles aliases and casing. Testing
`region.refName` directly gets neither, and the failure looks like "this
assembly has no such contigs".

`getCanonicalRefName2` is total: an unknown name, or one asked for before the
aliases load, comes back unchanged. The strict `getCanonicalRefName` returns
`undefined` for the first and THROWS for the second. Use the strict one only
where the caller acts on "no such name" and cannot run pre-load. Hand-rolling
`getCanonicalRefName(x) ?? x` looks total and does nothing about the throw.

## The reference is part of the adapter's identity

BAM/CRAM decode against the reference, and GC content and the reference scans
compute from it, but a track's adapter config does not carry the reference; the
assembly does. The assembly's sequence adapter config rides **alongside**
`adapterConfig` as a sibling RPC arg, never spliced into it. `dataAdapterCache`
keys any type declaring `READS_REFERENCE` on its config AND that sequence, and
hands the sequence to the constructor. One BAM shown on two genomes is two
instances; two assemblies over one FASTA, or an alias spelling, hash to one.

- **A sub-adapter gets its parent's reference, not the request's.** A wrapper
  whose members can be any type declares `READS_REFERENCE` itself
  (`MultiWiggleAdapter`: a multi-row track stacked from sequence-search tracks
  has scan members). Handing the request's reference to members whatever the
  parent declares is wrong: the parent stays keyed on its config alone, and
  builds its members once, against the first genome that asked.
- **Render-side reference reads stay on the RPC's own `sequenceAdapter`**
  (`plugins/alignments/src/shared/fetchReferenceSequence.ts`), not the
  adapter's `getSequenceAdapter()`: both reach one cached FASTA, and the
  adapter route would turn a skip without a reference into a throw.
- `getSequenceSubAdapter` throws where `BaseAlignmentsAdapter` returns
  `undefined` on a sequence-less assembly, on purpose: a scan cannot run
  without residues, while mismatch drawing degrades.

A stack's files can spell one contig two ways, and a region holds one name. So
where they disagree the region carries every name as `fileRefNames`
(`splitRefNamesOf`), and `memberRegion` gives each file the region under its
own, for `MultiWiggleAdapter` and `MultiPairwiseSyntenyAdapter`. A MAF track's
summary file is read the same way, from names the display puts on the region.

- `MultiWiggleAdapter`'s features keep their file's name, as their mates and
  subfeatures do, so a comparison across the stack's features takes any of the
  region's names, as the bin clip does. "Save track data" writes each row under
  its file's name.
- `MultiPairwiseSyntenyAdapter`'s features take the region's name, which the
  synteny view and the multi-way lanes match them by. A mate keeps its file's
  name. So with the star's anchor as the lower of two rows, the ribbons of a
  file spelling the anchor another way count as off screen.

Three comparisons still use the view's spelling, so one contig spelled two ways
in one view splits them: `connectorKeyInWindows` (connector ends), the
breakpoint split view's two rows, and `exportRegions`, which writes the overlap
of `chrA:1-100` and `ctgA:50-150` twice. No demo, test config or tutorial does
that, so they stay.

## Plugin workarounds

A new plugin that receives an out-of-request refName should **type it
`AdapterRefName` where it is read and resolve it on receipt through the
assembly's alias table** (`canonicalAdapterRefName`, below), not invert the
outbound map. The outbound
map is keyed by canonical name, so inverting it keeps one file spelling per
contig and is not total.

An alignments facet or color keyed by reference (`mateRefName`,
`alignedRefNames`) is the exception, since the worker builds the section keys,
sorts a set of names into one key and caps the sections. `respellRefNames`
sends it the inverted map, and a second spelling of a contig keeps the file's
name.

## Synteny

A synteny adapter config may name an assembly by an alias, and the adapter
compares that text in the worker. So every outbound assembly name takes the
**adapter config's** spelling on the main thread, read through
`adapterAssemblyNames` (`@jbrowse/core/util/tracks`). The track's
`assemblyNames` stand in only for a config naming no assembly
(`adapterNamespaceNames`), which is a graph source that reads its lanes off
the file. A track and its adapter can spell one genome differently, and the
records an adapter emits carry its own spelling, so respelling by the track
sends a mate lane's region back under a name the adapter does not hold.

Three places carry the rule:

- the rename every request with `regions` goes through (`renameRegions.ts`)
  respells each region's `assemblyName`, so a caller need not. The request's
  own `assemblyName` stays as the caller wrote it.
- `regionsInAdapterNamespace` (`@jbrowse/synteny-core`) for a caller that needs
  the name itself, or whose config may name no genome: the multi-way display's
  `callSyntenyAdapter`, the LGV synteny display's `fetchNeeded`, diagonalize's
  target and the launch's mate discovery.
- `adapterSpelling` (`@jbrowse/core/util/tracks`) for a bare assembly name
  sent to `CoreGetContigs` or `CoreGetRefNames`: `loadRefNameMap`, the
  swapped-assemblies check and the track prewarm. Missing it in
  `loadRefNameMap` leaves the refName map empty, so a file whose contigs are
  refName aliases draws nothing.

All keep a name the config already lists, and only then look for an alias: an
alias of one assembly can be another assembly's name, and the first match
would hand over the wrong genome.

For synteny the un-requested refName is the payload: every feature names a contig
on the other axis. So the fix sits at the two channels that carry names off the
wire, and both are renamed on receipt:

- `SyntenyFeatureData`'s `refNameDict` / `mateRefNameDict`, through
  `canonicalizeSyntenyDictLanes` (`synteny-core/src/renameDictLane.ts`), called
  from the fetch in `LinearSyntenyDisplay/afterAttach`. The dictionaries stay
  adapter-space out of the worker because the worker has no assemblyManager.
- `ResolvedSpan.refName` from `SyntenyResolveMatchingRegion`, canonicalized in
  `resolveMatchingSpan`.

**Keep them canonicalized together.** Doing only the first is worse than neither:
`alreadyShowing` then compares canonical against adapter-space, never matches,
and renavigates on every wake, breaking the one-RPC-per-settle invariant
`LinearSyntenyFollow.test.tsx` pins.

**Re-intern after renaming.** Renaming can collapse two dictionary entries onto
one canonical name (a file spelling a contig `chr1` on some rows and `1` on
others). Duplicates break readers that resolve a name to an id once and compare
integers (`pickFollowFeature`, `followWindowMapping`, via `dict.indexOf`): every
feature carrying the second id silently stops matching. `renameDictLane` does the
re-intern, which is why it is not an in-place `.map()`.

## `AdapterRefName`: the out-of-request names are typed

`AdapterRefName` (`@jbrowse/core/util`, `util/adapterRefName.ts`) is an
out-of-request name in the file's spelling. It is a plain string at runtime and
deliberately **not** a `string` subtype: a `string & {…}` brand overlaps with
`string`, so only a comparison between two brands would error.
`adapterRefName.test.ts` pins what the opaque one catches.

Three functions, and nothing else crosses the brand:

- `adapterRefName(text)` mints, where the name is first read.
- `canonicalAdapterRefName(assembly, name)` converts, through
  `getCanonicalRefName2`, keeping the file's spelling when there is no
  assembly.
- `adapterRefNameText(name)` spells it for display, for a name going back to
  the adapter that spelled it, and as the identity normalizer where no assembly
  is resolved.

`git grep adapterRefName\(` lists the mint sites. `@jbrowse/cigar-utils` does not
depend on core, so `featurizeSA` returns `string`. Not branded, and why:
`ideas/ready/brand-the-out-of-request-refnames.md`.
