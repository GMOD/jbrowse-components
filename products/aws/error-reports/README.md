# JBrowse error reports

The **Send report** button in JBrowse's error dialog posts the report it shows,
with the user's optional note and email address, to
`https://api.jbrowse.org/errors/v1/report`. This Lambda mails it to
jbrowse2@berkeley.edu from error-reports@jbrowse.org, with the user's address as
Reply-To, so answering the mail answers the user. Each report is also logged to
`/aws/lambda/jbrowse-error-reports` for a year.

`src/email.mjs` builds the mail and is tested by `node --test email.test.mjs`;
`src/index.mjs` sends it through SES. The runtime provides the AWS SDK, so there
is nothing to install or build.

## Crashes

The apps also post each crash to `/errors/v1/crash` without a click, unless the
config turns analytics off or the page is served from `localhost`, as our dev
servers and an unpackaged Desktop are. `packages/core/src/util/crashReports.ts`
decides what counts as a crash. It sends no text from the error: only its type,
a description from a fixed list, positions in JBrowse's own scripts and in the
plugins the page loaded, which it names only where the plugin store hosts them
and otherwise calls `plugin script`, and, for a script that is neither, one word
for the kind of script it was and no position: `app script` for a file inside
Desktop's app.asar that its bundle names did not match, `local script` for any
other `file:` url, `blob script` for a script the page built in memory, and
`other script` for the rest. A kind appears once however many of its frames the
stack held. The service refuses anything of another shape.

`src/crashes.mjs` counts them in the `jbrowse-crashes` DynamoDB table, one row
per distinct crash per day, kept for 90 days. At 13:00 UTC it mails the day
before to the same address, crashes not seen in the past year first. A day with
none sends no mail.

A stack names built files. To resolve one to source lines:

```bash
node decode.mjs 5.0.0 < stack.txt
```

A version ending in a commit, `5.0.0-rc.3+8988a66d01`, is a build of main, which
genomes.jbrowse.org runs. Pass it whole: its maps come from `code/jb2/main`,
which keeps each for at least 30 days.

A Desktop script is named `app.asar/...`. Its source map is inside the release's
Mac download, the same on every platform, so the first such stack for a version
fetches that 250 MB file and keeps the part it needs in the temp directory.

`crash.test.mjs` tests the parsing and the digest.

## Deploy

**Deploy before releasing an app that sends a new frame word.** `stackLines`
drops a line this service does not recognize rather than refusing the report, so
an old service and a new app lose exactly the frames the new word was added to
carry, and nothing anywhere says so.

**A change to `signature()` re-keys every row**, so the digest the morning after
calls crashes new that are not, and that day's own rows are split between the
old key and the new. One digest only: the stale rows age out on the table's TTL.

Needs the SAM CLI and credentials for the JBrowse account.

```bash
./deploy.sh
```

The API mounts at `errors/v1` on `api.jbrowse.org`, a domain the
`jbrowse-blat-proxy` stack owns. SES already verifies the `jbrowse.org` domain
the mail is sent from. `TO_ADDRESS=you@example.org ./deploy.sh` points the mail
somewhere else, for a test.

The endpoint is public and every accepted request becomes a mail. The stage
accepts one request a second with a burst of five, and the function runs at most
two at a time.
