---
title: Disabling analytics
description: Opt out of usage analytics
guide_category: Deployment
---

JBrowse Web and JBrowse Desktop send an anonymous usage report, and a report
when they crash. `analytics: { enabled: false }` in the `configuration` of
`config.json` turns all of it off:

```json
{
  "configuration": {
    "analytics": { "enabled": false }
  }
}
```

Before v5 the setting was `"disableAnalytics": true`, which v5 still reads.

## What is sent

| Report                                            | Goes to                    | Contains                                                                                                                                                                                            |
| ------------------------------------------------- | -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| On load                                           | `analytics.jbrowse.org`    | the JBrowse version, counts of tracks, assemblies and open views, names of track types, view types and plugins, which kinds of URL parameter were used, screen and window size, load time, renderer |
| On load                                           | `www.google-analytics.com` | the JBrowse version, the number of tracks, the names of plugins, load time, and the address of the page and of a page on another site that linked to it, without the query string                   |
| When the tab is hidden or closed, up to ten times | `analytics.jbrowse.org`    | the types of view, track and side panel opened during the session, and how long it lasted                                                                                                           |
| When JBrowse crashes, up to five times            | `api.jbrowse.org`          | the type of error, a description from a fixed list, positions in the code of JBrowse and its plugins, the JBrowse version, and whether it is JBrowse Desktop                                        |

- A random ID that lasts for one page load ties the reports to
  `analytics.jbrowse.org` together.
- **The usage reports hold no file URLs, track names or data.** The browser
  reads your data files directly, and they never pass through a JBrowse server.
- **A crash report never holds the error's own message,** which could name your
  data.
- Embedded components collect nothing.

## JBrowse Desktop on Windows

The Windows installer has a "Send anonymous usage reports" checkbox, after the
privacy policy. With it cleared, the report stays off for that install whatever
config or session you open, and a background update keeps the choice. Run the
installer again to change it.

## See also

- [](/docs/config_guides/intro)
- [JBrowseConfiguration config docs](/docs/config/jbrowseconfiguration)
