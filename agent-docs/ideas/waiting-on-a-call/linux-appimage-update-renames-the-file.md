---
name: linux-appimage-update-renames-the-file
description: "The release AppImage's name carries the version, so every self-update moves the file to a new name and nothing handles electron-updater's appimage-filename-updated event; an AppImage in an unwritable directory makes Restart now do nothing. The call: publish an unversioned name, or handle the event."
---

# A Linux self-update renames the AppImage

The release AppImage is `jbrowse-desktop-v<version>-linux.AppImage`
(`scripts/packaging/artifacts.ts`, `linuxArtifacts`). electron-updater's
`AppImageUpdater.doInstall` (6.8.x, `out/AppImageUpdater.js`) keeps the user's
file name only when it has no `\d+\.\d+\.\d+` in it. Ours always does, so each
update:

- **moves the AppImage to the new version's name** and emits
  `appimage-filename-updated`, which nothing in `electron/` listens for. Every
  stored path to the old name breaks: the MCP command "Connect an AI agent"
  shows (`$APPIMAGE` since the AppImage fix in `window.ts`), a user's own
  launcher or script, and the `.desktop` file that
  [linux-appimage-claims-jbrowse-links-itself](linux-appimage-claims-jbrowse-links-itself.md)
  would write. A user who renamed the file to something unversioned is spared.
- **unlinks the old file before moving the new one in.** In a directory the user
  cannot write (an AppImage dropped in `/opt`), `unlinkSync` throws,
  `BaseUpdater.install` turns that into an `error` event that only the update log
  records, and sets `quitAndInstallCalled` — so Restart now does nothing, and
  clicking it again does nothing either.

**The call**: either

1. publish an unversioned name (`jbrowse-desktop-linux.AppImage`), which
   electron-updater then overwrites in place. The download page and the docs'
   glob `jbrowse-desktop-*-linux.AppImage` (`website/docs/quickstart_desktop.md`,
   `website/docs/tutorials/cli_desktop.md`) change, and existing installs keep
   their versioned name until the user renames it; or
2. keep the name and handle the event: rewrite what the app itself owns (the
   `.desktop` file, if that idea lands) and tell the user the file moved, since
   MCP configs and launchers outside the app cannot be rewritten.

Either way, checking that the AppImage's directory is writable before offering
the download would turn the dead Restart into a sentence.
