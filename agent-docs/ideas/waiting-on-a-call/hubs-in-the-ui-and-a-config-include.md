---
name: hubs-in-the-ui-and-a-config-include
description: Four calls for Colin on connections: call them track hubs in the menus, add a config `include` for splitting config.json, make the add form one URL field, and hash the data directory into a JBrowse 1 track's id.
---

# Hubs in the UI, and a config include

Beside
[ADR-280](../../architecture-decision-records/adr-280-a-hub-is-a-pointer-plus-the-tracks-a-user-touched.md):

- **The word**: "Add track hub..." and "Remove hub..." for "connection", with
  `connections` staying as the config key.
- **A config `include`** splitting `config.json`, merged at startup. The admin
  server must save edits without copying included tracks in. ADR-280 declines it
  for hubs; a site's own files are a separate question.
- **The add form** as one URL field that reads the hub before saving; waits on the
  word.
- **JBrowse 1 track ids that collide.** `convertTrack` (`jb1ToJb2.ts`) makes a
  trackId by hashing the JBrowse 1 entry, relative paths included, and not the
  data directory or genome. Two directories whose entry reads the same, such as
  `data/human` and `data/mouse` each with `tracks/genes/{refseq}/trackData.json`,
  give one id: reproduced 2027-01-02, both were `-1789390920`, and ticking the
  human track failed with "is on mouse, and the LinearGenomeView it was asked
  into shows human". Hashing the resolved directory in fixes it and changes the
  id of every JBrowse 1 track in saved sessions and links, so it was left.
