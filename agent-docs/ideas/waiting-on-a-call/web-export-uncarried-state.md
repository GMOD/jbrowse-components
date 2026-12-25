---
name: web-export-uncarried-state
description: Three things desktop's "export to web" can only report, not carry — an assembly edit, an internet account, and the deployment version the link opens against. Read before adding a carrier.
---

# What the web export can report but not carry

`planWebExport` reports each of these to the sender (`revertedAssemblies`,
`unavailableAccounts`). Carrying them waits on a call each.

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
