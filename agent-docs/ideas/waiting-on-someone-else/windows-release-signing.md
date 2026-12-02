---
name: windows-release-signing
description: "v5 prereleases ship Linux and Mac only until SignPath's release-signing policy and production certificate exist; then set `WINDOWS_RELEASE_SIGNING` and check the certificate's CN against `WINDOWS_PUBLISHER_NAMES`. Test-signing already works end to end."
---

# Windows release signing

SignPath accepted the project 2026-10-09; test-signing works end to end
(`windows-desktop.yml`, `test-signing` policy, `WINDOWS_TEST_SIGNING` skipping the
publisher check; the SignPath GitHub App must be installed). **Waits on SignPath's
review** for the `release-signing` policy and certificate. Until then `release.yml`
builds Windows only for a stable tag, failing if it cannot sign, or with
`WINDOWS_RELEASE_SIGNING` `'true'`.

**Then**: set that repo variable and check the certificate's exact CN against
`WINDOWS_PUBLISHER_NAMES` (`products/jbrowse-desktop/scripts/packaging/config.ts`),
which lists `SignPath Foundation` already; a CN it lacks fails the build. A beta prerelease is safe for v4.3.0 installs, which resolve
`/releases/latest`.

**If SignPath stalls**: Berkeley's InCommon/Sectigo certificate (KB0014601, an
HSM-held key), Azure Artifact Signing, a personal Certum certificate, or a Store
MSIX (a separate channel).
