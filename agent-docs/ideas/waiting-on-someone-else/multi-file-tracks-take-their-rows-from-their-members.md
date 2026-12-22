---
name: multi-file-tracks-take-their-rows-from-their-members
description: Where the multi-row add-track plan grows when a user reports one of its accepted loose edges, such as one bad file blanking the stack. Read before touching `MultiWiggleAdapter`, "Add multi-row track" or `--multiwig`.
---

# Multi-file tracks take their rows from their members

On 2026-09-30 Colin chose four small changes over this design, loose edges
accepted, and they landed: "Add multi-row track" and "Create multi-row track..."
stack files over `MultiWiggleAdapter`, feature files on
`LinearMultiRowFeatureDisplay` with `rows: 'source'`. Build a piece below only
when a user reports the edge it fixes.

## The accepted edges, and the piece for each

- **A file naming no contig the assembly knows draws a blank row with no
  warning**, since `detectRefNameMismatch` fires only when no name at all
  matches. Files spelling a contig by different aliases each draw
  (`fileRefNames`, 2026-12-22). Piece: a warning on the member's row.
- **One unreachable file blanks the stack**, and
  `MultiWiggleAdapter.sourceFeatures` copies each feature to stamp `source`,
  which hides a GFF's own `source` column. Piece: the member loop.
- **`jb.addTrack([...])` refuses anything but `.bw`, and `--multiwig` in the CLI
  and jbrowse-img hard-code `BigWigAdapter`.** Piece: one combine function.
- A `.bed.gz` dropped on JBrowse Web is refused, since a drop brings no `.tbi`.
- The byte gate sums members against one `fetchSizeLimit`, so a twenty-file
  stack trips at a twentieth of each file's share.
- The adapter under a BED stack is still named `MultiWiggleAdapter`;
  `jbrowse text-index` skips a stack of BEDs silently.

## The pieces

- **Members, not a stamped label.** The adapter answers
  `getMembers(regions, opts)` → `{ name, adapter, regions }[]`, as its fast path
  (`getMultiSourceFeatureArraysMulti`) already does per file, and each display's
  worker loops over them with a per-member error on that row. `getFeatures`
  stays for export, details and the basic display, through a delegating feature
  with a member-qualified `id()`: a BigBed singleton's id is an offset and two
  files collide. `getRefNames` needs the fetch concurrency cap. A renamed class
  keeps `MultiWiggleAdapter` as a second registered name (hosted hubs write it)
  and declares `READS_REFERENCE`.
- **The alias stamp.** The names a stack's files disagree on already ride the
  region. The whole form has `renamed()` (`renameRegions.ts`) write each
  region's canonical name and alias set on both branches; the adapter picks its
  spelling in the worker from its own memoized `getRefNames`, in
  `deserializeArguments` and per member. It replaces `getRefNameMapForAdapter` on the fetch path, which
  keeps its main-thread readers (synteny, the mismatch record).
  It reverses the header of `renameRegions.ts` and the repo `CLAUDE.md`'s "use
  `regions[]` as given", so it lands with an ADR. A member naming nothing the
  assembly knows warns on its row; `detectRefNameMismatch` fires only when no
  name at all matches.
- **One combine function in add-track-core**, over a generated table (member
  track type → stacked track and display), since the CLI parses no TypeScript
  and an extension point never reaches it. `.narrowPeak` and `.broadPeak` match
  no regex in `add-track-core/src/formats.ts`.
- **A member with rows of its own** (bedMethyl, a BED with a `sample` column):
  the member is the facet band and the inner value the row, with the qualified
  `member/inner` as `name`, since `bandRows` keys by name alone.

Row order and a row for a file with nothing in view are settled (ADR-249): the
mark display reads the adapter's listing. Moving that listing into core and
onto the wiggle display is optional tidying.
