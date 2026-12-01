---
name: swizzlable-ui-seams
description: Six named UI seams is not a plugin API, it is six holes. Which parts of the app should get a name now that naming one costs a line, and the two gaps in the mechanism to settle first.
---

# Which UI should be swizzlable

A plugin can wrap or replace six components, add panels to two lists and elements
to six overlays; everything else is unreachable. Naming a seam costs one line and
`<PluggableComponent name="…" component={Foo} props={props}/>`, so the question is
a list. By how often someone has wanted it: the track label and its menu button; a
display's body; the LGV header and search box; the import form per view type; the
hierarchical selector's row; the drawer widget header.

Settle first:

- **A seam's props are the contract**: `PluggableComponent` hands the default's
  through, so a whole MST model becomes API. A display seam wants a hand-written
  props interface.
- **A deliberate replacement is silent**: a wrapper ignoring `DefaultComponent`
  counts as composition, so two replacing one seam no longer warns. At twenty
  seams that needs a render-time check that the default mounted.

Docusaurus swizzling is the prior art, its `--danger` gate the analogue of a seam
declaring itself unstable.
