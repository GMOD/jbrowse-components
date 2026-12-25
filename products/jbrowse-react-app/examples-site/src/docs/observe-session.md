Anything marked `#getter` or `#property` on the
[session model](https://jbrowse.org/jb2/docs/models/basesessionmodel/) or a
[view model](https://jbrowse.org/jb2/docs/models/lineargenomeview/) is reactive.
To save the session, `<JBrowse>` and `createApp` take `onSessionChange`, which
fires with it as plain JSON to pass back as the `session` option, beside
`onLocationChange` and `onFeatureSelect`. A component that renders
`<JBrowseApp>` itself passes all three to `useSessionObservers`.
