---
name: web-export-uncarried-state
description: Four things desktop's "export to web" can only report, not carry — a track delta it cannot tell from hub drift, an assembly edit, an internet account, and the deployment version the link opens against. Read before adding a carrier or a pristine-base snapshot.
---

# What the web export can report but not carry

`planWebExport` reports each of these to the sender (`revertedAssemblies`,
`unavailableAccounts`, the comment on `splitTracksAgainstBase`). Carrying them
waits on a call each.

- **A hub track's delta cannot be told from hub drift.** Desktop diffs its copy
  of the hub, taken when the session was made, against the hub at export, so a
  track the hub changed ships as a `trackConfigDeltas` entry with an edited badge
  and masks later admin changes. The oracle would be a digest per track of the
  hydrated config, stored at session creation (hydrated, since `stripDefault`
  drops authored defaults). The call: today a recipient gets the sender's broken
  url with a Reset that repairs it; with the oracle they get the fix, and also
  silently see a different color from the one the sender pointed at.
- **An assembly edit does not travel.** An attached refNameAlias or cytoband
  file on a hub assembly is lost, and a colliding session assembly is dropped
  because a duplicate makes every `configuration` safeReference ambiguous. Needs
  an assembly-level delta, or a merge rule on the far side, which also fixes a
  plain shared session.
- **Internet accounts have no session carrier.** The file goes out
  unauthenticated and 401s. An account is a client id, domains and a token
  endpoint, so shipping one hands over an organisation's auth configuration: a
  choice at export, never silent.
- **The link does not pin the deployment it opens** (`.../jb2/latest/`); it
  records `exportedFrom=jbrowse-desktop@<version>`. Pinning means jbrowse.org
  keeps every linked build alive.
