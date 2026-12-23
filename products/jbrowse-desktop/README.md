# JBrowse Desktop

- **Run it:** `pnpm dev` starts the dev server and opens the Electron window
  once it is up. `pnpm start` runs the dev server alone.
- **Package it:** `pnpm package` for the current platform, or
  `pnpm package:linux`, `package:mac`, `package:win`.
- **Test it:** `npx jest products/jbrowse-desktop/<file>` for the unit suites;
  the packaged-app tests are under [Testing](#testing).

## Development environment

### The `jbrowse://` url scheme

Desktop claims `jbrowse://open?url=<url-encoded JBrowse Web link>`, so a web
page (the docs' figure links) can open a view here. The whole web link is
carried as one encoded parameter rather than by copying its query, so a config
relative to the web instance still resolves against it.

The pieces, and where each platform registers the scheme:

| Piece                                                 | Where                                                                                                                                                         |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Wrap/unwrap (pure, shared with web and the website)   | `@jbrowse/core/util/jbrowseProtocol`                                                                                                                          |
| argv parsing (pure, unit-tested)                      | `electron/launchTarget.ts`                                                                                                                                    |
| Delivery: argv, `second-instance`, macOS `open-url`   | `electron/electron.ts`                                                                                                                                        |
| Handed to the renderer as `?specLink=`                | `electron/window.ts` (`buildAppUrl`)                                                                                                                          |
| Renderer builds the session                           | `src/components/usePluginManagerLoad.ts` → `openSpecLink` (`StartScreen/util.tsx`)                                                                            |
| Same session, pasted instead of linked                | Start screen "Open" menu (`StartScreen/recentSessions/RecentSessionsPanel.tsx`) or File → Session → "Open JBrowse Web link..." (`src/rootModel/rootModel.ts`) |
| macOS registration (`CFBundleURLTypes` in Info.plist) | `scripts/packaging/packager.ts` (`protocols`)                                                                                                                 |
| Windows registration (`HKCU\Software\Classes`)        | `scripts/packaging/nsisScript.ts` (NSIS install/uninstall)                                                                                                    |
| Linux — see the caveat below                          | `scripts/packaging/linux.ts` (`.desktop` `MimeType`, `Exec=AppRun %U`)                                                                                        |

**Linux registers nothing on its own.** We ship a bare AppImage, which doesn't
install its `.desktop` file, and nothing reads a scheme handler out of an
un-integrated AppImage. The `x-scheme-handler/jbrowse` MimeType we embed is a
_prerequisite_, not a registration: it only takes effect if the user integrates
the AppImage with their desktop (AppImageLauncher, `appimaged`), which copies
that `.desktop` into `~/.local/share/applications`. So on Linux the link usually
does nothing, and **pasting it into "Open JBrowse Web link..." is the real
path** — it needs no OS registration and works everywhere, as does passing the
`jbrowse://` url as a command-line argument. That entry sits both on the start
screen's "Open" menu (where a user whose link did nothing actually lands) and
under File → Session once a session is open. Don't claim otherwise in the docs.

**A jbrowse:// url is untrusted input** — any web page can make the OS open one.
`parseProtocolUrl` therefore only ever yields an `http`/`https` link, so
`jbrowse://open?url=file:///…` cannot turn a link click into a local-file read.
That covers the link alone; what it opens can name files too, so
`launchFromLink` refuses a linked config or session naming a file on this
machine (`StartScreen/linkData.ts`), after resolving the link's own relative
files against its page as JBrowse Web does. On Windows a `file://host/share`
location would otherwise connect to that host and offer it the user's
credentials. Keep both restrictions if you touch them.

The confirmation dialog names the origin of the **config** the link loads
(`electron/linkPrompt.ts`), never the page the link points at: any page can
write a link to jbrowse.org whose config is its own.

Only the pure parsing is unit-tested (`electron/launchTarget.test.ts`); the OS
registration cannot be tested from a checkout. After changing anything in the
table above, smoke-test a **packaged** build per platform: install it, then open
a `jbrowse://open?url=…` link from a browser, both with the app closed (cold
start) and already running (`second-instance` / `open-url`).

### The `.jbrowse` file association

A saved session opens on double-click. The app end of this is the same machinery
as the url scheme — `findLaunchTarget` reads a file argument off argv,
`openTarget` loads it — so all that is platform-specific is telling the OS which
extension to hand us.

Each platform declares it in its own format, and they are declarations of the
same three facts — this extension, this type, this application:

| Platform    | Where                                                                                               |
| ----------- | --------------------------------------------------------------------------------------------------- |
| The type    | `scripts/packaging/sessionFileType.ts` (pure; the mime package and the Info.plist keys)             |
| **Windows** | `scripts/packaging/nsisScript.ts` — registry, install and uninstall                                 |
| **macOS**   | `scripts/packaging/packager.ts` (`extendInfo`)                                                      |
| **Linux**   | `scripts/packaging/linux.ts` — mime package + `.desktop` `MimeType`, with the AppImage caveat below |

**Windows** registers a `JBrowse2.Session` ProgID (icon, type description, open
command) and points `HKCU\Software\Classes\.jbrowse` at it, rather than putting
a command directly under the extension key — that older form still launches, but
Explorer shows no icon and no type in the Type column. It also lists the ProgID
under `OpenWithProgids`, which is where a user goes when something else holds
the default, and calls `SHChangeNotify(SHCNE_ASSOCCHANGED)`, without which
Explorer serves its cached associations until the next logon.

**macOS** both _exports the type_ (`UTExportedTypeDeclarations`, since we are
the application that invented `.jbrowse`) and declares that it opens it
(`CFBundleDocumentTypes`, as `Editor` — a session opened from the Finder can be
written back into its own file). A `CFBundleDocumentTypes` entry can instead
carry a bare `CFBundleTypeExtensions` list, which LaunchServices still honours;
the reason not to is that nothing else on the system then knows what a
`.jbrowse` file _is_. Note the app also handles `open-file` for a drag onto the
dock icon, which needs no registration at all — don't take that working as
evidence the association does.

**Linux** ships a shared-mime-info package defining `application/x-jbrowse` with
a `*.jbrowse` glob. The `.desktop` file has named that type in its `MimeType=`
line for years, but `MimeType=` only says _this application handles that type_ —
nothing said which files were of it, so no session ever matched and the line was
inert. The same AppImage caveat as the url scheme still applies on top: a bare
AppImage installs none of its own metadata, so this makes the association
possible for a user who integrates the AppImage rather than making it happen.

**`.json` is deliberately not claimed**, on any platform, although
`findLaunchTarget` opens one perfectly well. It is the most common config format
on a developer's machine and an install has no business taking the default for
all of them. `nsis.test.ts` pins that.

Three things are easy to get wrong here and are pinned by tests, so read them
before you change any of them. Extensions are matched **case-insensitively**
(`hasSessionExtension`), because Windows' association is — Explorer will hand us
`Session.JBROWSE`, and a case-sensitive predicate turns that into an app that
silently opens to the start screen. The Windows uninstall removes only **values
it wrote**, never the extension key recursively: `OpenWithProgids` is a list
shared with every other application that can open the type. And every platform's
declaration of the extension is **derived from `SESSION_EXTENSION`**, never
retyped — `sessionFileType.test.ts` exists mostly to keep them from drifting,
which is how the inert MimeType line above happened.

Neither non-Windows output has a compile step, but both go in front of their
consumer without a build; `sessionFileType.ts`'s header has the two commands.
Beyond that, this needs a packaged install to smoke-test, per platform: save a
session, double-click it with the app closed and again with it running, and
check the icon and type description the file manager shows. On Windows, then
uninstall and confirm the extension is no longer claimed.

### Packaging

Packaging bundles the webpack build and rebuilds no native module. The repo-wide
`pnpm install` does build `canvas`, a test dependency, and needs cairo and pango
when no prebuilt binary matches:

```sh
# Linux
sudo apt install -y python3 make gcc libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev
# macOS
brew install pkg-config cairo pango libpng jpeg giflib librsvg
```

#### Linux

`pnpm package:linux` builds an AppImage. It downloads the pinned appimagetool
and checks its sha256.

#### macOS

`pnpm package:mac` builds a DMG and a ZIP.

For code signing and notarization, set these environment variables:

- `APPLE_ID` - Your Apple ID email
- `APPLE_ID_PASSWORD` - App-specific password

Signing is enabled whenever `APPLE_ID` is set. Notarization additionally
requires `APPLE_ID_PASSWORD` and only runs in CI (`GITHUB_ACTIONS`); the release
job notarizes the app and staples the ticket so Gatekeeper validates it offline.

#### Windows

`pnpm package:win` builds the NSIS installer. It needs `makensis`
(`apt install nsis`, `brew install makensis`), which cross-compiles the
installer from Linux or macOS; the release builds it on Linux.

The installer is per-user (installs under `%LOCALAPPDATA%\Programs`, registers
under `HKCU`, requires no admin/UAC), so electron-updater can apply background
updates silently and relaunch the app. Note: users on an older per-machine build
(installed under Program Files) will get a fresh per-user install on their next
update rather than an in-place upgrade.

A local `pnpm package:win` produces unsigned binaries. Windows code signing
happens in `windows-desktop.yml`, which `release.yml` calls, through
[SignPath.io](https://about.signpath.io), which signs an uploaded GitHub Actions
artifact rather than a file on the runner — so the release runs the build in
three parts with a signing request between each:

```sh
pnpm package:win:no-installer   # unpacked app; SignPath signs jbrowse-desktop.exe
pnpm package:win:installer      # NSIS wraps the signed exe; SignPath signs the installer
pnpm package:win:finalize       # checks both signatures, writes latest.yml
```

The installer shows the privacy policy and a usage-reporting checkbox, which
SignPath's terms require. The notice is generated at package time from the
region `website/src/pages/privacy.md` marks with
`<!-- installer notice start -->`, so there is one copy of the policy and an
installer window gets the part of it that is about the app. `pnpm check:nsis`
compiles the installer script and is what catches a policy that moved.

Both requests need a human to approve them in SignPath. The job reads
`SIGNPATH_API_TOKEN` (a secret) and `SIGNPATH_ORGANIZATION_ID` (a repository
variable), and names the SignPath project (`jbrowse-components`), signing policy
and artifact configurations; the XML for the configurations is in
`.signpath/artifact-configurations/`. `WINDOWS_PUBLISHER_NAMES` in
`scripts/packaging/config.ts` lists the certificate names clients accept, and
the signed files are checked against it before they are published.

To check the SignPath setup without a tag, run the Windows desktop workflow by
hand:

```sh
gh workflow run windows-desktop.yml -f signing-policy=test-signing
```

It signs both files with SignPath's self-signed test certificate, accepts any
publisher name, and keeps the signed installer as a workflow artifact instead of
publishing it.

## Testing

- `pnpm test:e2e` drives a packaged app through the selenium flows in
  `test/e2e.ts`: open a genome, add a track, search. `test:e2e:ci` packages the
  unpacked Linux app first and runs them under xvfb, as CI does.
  `test:e2e:ci:win` and `test:e2e:ci:mac` do the same on Windows, which CI runs
  on main only, and macOS, which it runs once a day. CI also builds the finished
  AppImage and the unsigned DMG and checks each one starts with `--version`.
- `pnpm test:mcp` runs `test/mcpConformance.ts` against Electron on the
  `pnpm build` output, including every offline snippet on the agent recipes
  page.
- `pnpm screenshots` drives a packaged app to write the desktop figures for the
  website into `website/static/img`.
- `pnpm check:nsis` compiles the installer script, and `pnpm check:release`
  checks a release for every platform's update artifacts.
