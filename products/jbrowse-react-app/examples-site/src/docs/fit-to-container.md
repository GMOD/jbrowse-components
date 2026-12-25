`--jbrowse-app-height` defaults to `100vh`. A percentage resolves only inside a
container with a definite height, which here is the flex child with
`minHeight: 0`.

`menuBar={{ show: false }}` leaves out the app's own bar, for a page with its
own controls. Each view keeps its menu.
