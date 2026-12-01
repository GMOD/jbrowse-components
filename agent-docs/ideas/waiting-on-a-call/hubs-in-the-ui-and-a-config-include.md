---
name: hubs-in-the-ui-and-a-config-include
description: Three calls for Colin on connections, carried over from the closed connection handoff: call them track hubs in the menus, add a config `include` for splitting config.json, and make the add form one URL field.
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
