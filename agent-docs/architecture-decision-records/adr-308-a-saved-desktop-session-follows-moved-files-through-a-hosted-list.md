---
status: Accepted
summary: "Desktop reads demos/moved-files.json at launch and opens each session with the listed addresses swapped; re-reading a session's config, a redirecting host and our own mirror were declined"
---

# ADR-308: A saved Desktop session follows moved files through a hosted list

## Status

Accepted (2026-12-25).

## Context

Desktop saves the whole config with a session, every file address included, and
reads nothing but that file on reopening. A host that closes therefore breaks
each saved session, and correcting our configs fixes only the website. ENCODE did
this in December 2026: its download links began answering with a captcha. The
hosted UCSC configs moved to UCSC's Amazon bucket the same week, so sessions
saved from then on depend on that bucket.

An app release could swap the addresses, but Desktop installs an update only when
the user accepts it.

## Decision

- **Desktop reads `https://jbrowse.org/demos/moved-files.json` once per launch**
  and swaps the listed addresses in the snapshot `createPluginManager` is given,
  which every way of opening a saved session goes through. The autosave then
  keeps the new address. Tracks that a link or a command line adds are opened
  after that, so theirs are swapped when the session is next opened.
- **It changes addresses and nothing else.** Tracks, edits and settings open as
  they were saved.
- **It moves data, never code or a login.** Plugins, internet accounts and the
  share server keep their addresses: the renderer has Node (ADR-253), and a
  plugin's trust prompt (ADR-038) was answered for the address it showed.
- **When the list cannot be read the session opens as saved**, after 3 s at most.
  No copy is kept: the next launch that reaches jbrowse.org repairs it.

JBrowse Web needs none of this: it reads its config on each load, and jbrowse.org
runs the current release.

## Rejected alternatives

Three reviews on 2026-12-25 measured these against an hg38 session saved on
2026-11-03 with 792 tracks.

- **Re-read the config the session came from.** 295 of the 541 tracks still in
  that config differ from the saved ones by more than an address, GENCODE 49 to
  50 among them, so a session behind a paper figure would change. It dropped
  edits made before beta.10, which are stored in the track, and local search
  indexes. Only sessions opened from one config record where it came from.
- **A jbrowse.org address that redirects.** JBrowse's file reader sends
  `cache: 'no-cache'`, so all 20 of 20 reads of a file went through the redirect,
  about 0.1 s each, and jbrowse.org would have to be up for any UCSC track. It
  reaches no session saved before it.
- **Our own mirror.** The UCSC files that hg38, hg19 and mm10 name are 9 TB, and
  UCSC's bucket is already a mirror.

## Revisit if

Users ask for a saved session to pick up new or corrected tracks. That is a menu
item that opens a new session, not this list.
