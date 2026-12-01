---
name: a-chr-prefix-mismatch-could-alias-itself
description: A hosted hg38 config plus a user's 1/2/3 BAM is the commonest refName mismatch, and a web non-admin cannot add the fixing alias. The browser could alias a chr-prefix-only difference itself; where the alias lives and whether it is announced is the call.
---

# A chr-prefix mismatch could alias itself

The commonest mismatch is a hosted hg38 config (`chr1`) and a user's `1/2/3` BAM,
and a web non-admin cannot add the `refNameAliases` that fixes it.
`detectRefNameMismatch` only checks that the sets share nothing (and `MT` against
`chrM` is no prefix swap). Ask Colin before building:

- **Where the alias lives.** Session-only is the one place a non-admin can write;
  per track would not reach a second track.
- **Silent or announced** ("matched by adding the chr prefix, undo").
- **False positives.** Alias only when `contigLengthMismatch` agrees; whether that
  check is cheap enough before applying is unchecked.

[refname-mismatch-warning-visibility](refname-mismatch-warning-visibility.md) is
where the warning shows.
