`offeredTracks` returns the tracks the view can show, the list the built-in
track selector reads. `view.getTrack` says whether one is open and
`view.toggleTrack` opens or closes it. `useCreateViewState` hands you the engine
to read while rendering, as the checkboxes do, and keeps it across re-renders.
