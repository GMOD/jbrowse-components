---
name: linux-appimage-claims-jbrowse-links-itself
description: "On Linux a jbrowse:// link does nothing unless the user integrates the AppImage. The app could write its own .desktop file on first run and claim the scheme; the call is whether an app may write into ~/.local/share/applications unasked."
---

# The Linux AppImage claims jbrowse:// links itself

A bare AppImage installs no metadata, so `x-scheme-handler/jbrowse` works only
under AppImageLauncher or `appimaged`; otherwise "Open in Desktop" does nothing.

**Proposal**: with `process.env.APPIMAGE` set, write
`~/.local/share/applications/jbrowse-desktop.desktop` (`Exec="$APPIMAGE" %U`, the
MimeType), register it with `xdg-mime`, and rewrite it when `$APPIMAGE` moves. The
`.jbrowse` association could ride along. **The call**: writing into the user's
home unasked; a middle road offers it from "Open JBrowse Web link...".
**Unverified**: whether `app.setAsDefaultProtocolClient` does any of this once a
`.desktop` exists.
