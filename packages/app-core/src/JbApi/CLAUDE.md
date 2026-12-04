# The agent surface

`jb` (`jbApi.ts`) serves two clients: Desktop's MCP server and `window.jb` on
JBrowse Web.

- **Keep every route a browser agent needs in a `jbDocs.ts` topic.** It has no
  MCP docs tool, only `jb.help` (every topic joined) and `jb.docs(topic)`, so a
  route missing there is one it never takes; trim inside a topic rather than
  dropping routes.
- **Before cutting a helper, drive the route you would name instead.**
  `view.launchTrack` drops settings written in its second slot and checks no
  assembly; `jb.setSession` is `applySnapshot`, so it runs no view launcher;
  `readConfObject` handed a model reads the MODEL's member, where `getConf`
  reads the config's (`getConf.test.ts`). `jb.rootModel` is the browser agent's
  only handle on the root model.
