# The agent surface

`jb` (`jbApi.ts`) serves two clients: Desktop's MCP server and `window.jb` on
JBrowse Web.

- **Keep every route a browser agent needs in a `jbDocs.ts` topic.** It has no
  MCP docs tool, only `jb.help` (every topic joined) and `jb.docs(topic)`, so a
  route missing there is one it never takes; trim inside a topic rather than
  dropping routes.
- **Never say which members one display takes or lacks; name
  `jb.describeSlots(conf, slot)`.** Nothing checks this prose against the
  schemas, and a stated absence goes false when the slot is added.
- **Before cutting a helper, drive the route you would name instead.**
  `view.launchTrack(trackId, { settings })` rejects a key outside its record, so
  settings written bare throw rather than drop; `readConfObject` handed a model
  reads the MODEL's member, where `getConf` reads the config's
  (`getConf.test.ts`). `jb.rootModel` is the browser agent's only handle on the
  root model.
