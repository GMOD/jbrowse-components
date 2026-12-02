---
name: windows-protocol-command-ends-switches
description: "The NSIS installer registers jbrowse:// as `\"jbrowse-desktop.exe\" \"%1\"`; the usual hardening is `-- \"%1\"`, so no link can carry a Chromium switch. The `windows_electron_e2e` job checks what Electron and findLaunchTarget make of the `--`."
---

# The Windows protocol command ends the switches before the link

`nsisScript.ts` registers `jbrowse` as `"…exe" "%1"`; the hardening since
CVE-2018-1000006 is `-- "%1"`. Risk looks low (browsers percent-encode `"`, and
Electron is understood to refuse a switch after a url), neither checked on Windows.
`windows_electron_e2e` (`push.yml`, `windows-latest`, main only) runs the
packaged exe, so a case there launching it with `-- <link>` checks:

- whether `--` reaches `process.argv`, and `findLaunchTarget` then ignores it (a
  file association shares the command form);
- that cold start and `second-instance` still open the link;
- that `nsis.test.ts` pins the string.
