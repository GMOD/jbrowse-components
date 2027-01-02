---
layout: '../layouts/MarkdownLayout.astro'
title: Privacy policy
description:
  What usage data JBrowse and this website collect, and how to turn it off.
---

# Privacy policy

<!-- installer notice start -->

When jbrowse-web or jbrowse-desktop loads, it sends an anonymous usage report to
Google Analytics and to a JBrowse analytics endpoint. The report holds the
JBrowse version, load time, screen size, the renderer in use, counts of tracks,
assemblies and open views, track, view and plugin type names, and which of
JBrowse's own URL parameters were present (their names, not their values). The
report to Google also holds the address of the page JBrowse runs on and, when a
link on another site brought you there, the address of that page, both without
the part after a `?` or `#`. Google Analytics also sets a cookie, which tells
repeat visits from the same browser apart.

When you leave the tab, it sends a shorter report to the JBrowse analytics
endpoint: how long the page was open, and which types of view, track and side
panel were opened while you used it. A random ID made fresh on every page load
ties that report to the first one. The ID is never stored, so it does not link
one visit to the next.

The usage reports never hold file URLs, track names or your data. The browser
reads your data files directly, and they never pass through a JBrowse server.
Embedded JBrowse components collect nothing.

When JBrowse crashes, meaning a part of the page fails or its code raises an
error that nothing handles, it sends the JBrowse team a crash report: the type
of error, a description chosen from a fixed list, the positions in JBrowse's own
code and in the plugins your configuration loaded where it happened, the name of
such a plugin if it comes from the JBrowse plugin store, the JBrowse version,
and whether it is jbrowse-desktop. Where the error came from a script that is
neither, the report says only which kind of script it was — a file inside the
JBrowse application, a file on your computer, a script the page built in memory,
or another address — and no position in it, naming each kind that was involved
once. The error's own message is never sent, because it could name your data,
and neither are file names or the page address. A track that fails to load is
not reported. Each page load sends at most five of these. They reach the JBrowse
team as a daily email to jbrowse2@berkeley.edu. The stored counts are deleted
after 90 days, and the record of when a crash was first seen a year after it was
last seen. We do not record your network address with either.

When JBrowse shows an error, its dialog also offers a **Send report** button,
which sends more, and only when you click it: it sends the report shown in the
dialog (the error, its stack trace, the JBrowse version, your browser and
graphics details and the page address, which can name a config file), with any
note and email address you add, to the JBrowse team at jbrowse2@berkeley.edu. A
password in the page address is replaced before the report is shown.

jbrowse-desktop also asks GitHub for the newest release so it can offer an
update. That request reaches GitHub, which handles it under the
[GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

Each time it starts, jbrowse-desktop also reads a list on jbrowse.org of data
files that have moved, so that your saved sessions can still open them. The
request says nothing about your files or sessions. Our web host logs its
address, time and browser, and deletes the log after 400 days.

When you sign in to Google Drive or Dropbox to open a file kept there, which
JBrowse 4 and earlier offer, the provider gives JBrowse an access token that
stays in your browser. JBrowse sends it only to that provider, uses it only to
read the files you open, and never stores the token or your files on a JBrowse
server. JBrowse's use of information received from Google APIs adheres to the
[Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy),
including the Limited Use requirements.

We use this data only to understand how people use JBrowse, and we do not sell
or share it. Google handles its copy under the
[Google privacy policy](https://policies.google.com/privacy).

<!-- installer notice end -->

This website (jbrowse.org/jb2) uses Google Analytics to count page visits, but
only after you click OK on its banner. Google Analytics sets cookies and records
the pages you view, your approximate location, browser and device type, and the
site that referred you. Clearing this site's data brings the banner back.

Our web host keeps standard access logs for jbrowse.org and genomes.jbrowse.org:
the address, time, file requested and browser of each request. We reduce them to
counts of page visits and of the genomes and file types opened, and the logs
themselves are deleted after 400 days.

To opt out in the apps, set `analytics: { enabled: false }` in your config, or
`disableAnalytics: true` before v5
([details](/docs/config_guides/disable_analytics)). On Windows, the JBrowse
Desktop installer offers the same choice as a checkbox, which holds for that
install whatever you open in it. Anywhere, you can block `google-analytics.com`,
`googletagmanager.com` and `analytics.jbrowse.org`, or install the
[Google Analytics opt-out add-on](https://tools.google.com/dlpage/gaoptout).

Questions: [contact us](/contact/).
