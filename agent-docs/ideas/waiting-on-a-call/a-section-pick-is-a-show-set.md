---
name: a-section-pick-is-a-show-set
description: A grouped feature track's `facet.hidden` is layout-only, so a narrowed combined track still fetches and density-counts every source; a worker-read `facet.kept` show-set fixes that but strands unfetched sections. Read before adding a show-set to `facet`, or when "Too many features" survives a narrowed pick.
---

# A section pick is a show-set

`facet.hidden` applies at layout only, so hidden sections are still fetched and
counted toward `maxFeatureScreenDensity`: UniProt (combined) over
chr17:1-10,000,000 is 45 features/px, Domains alone 0.6, and hiding the rest still
says "Too many features". Mappability (combined) opens all 12 bigBeds.

A prototype (2026-11-20, not kept) put `facet.kept` in the fetch args and
`buildFeatureAdmission`; narrowed, the window drew 1,242 features. Parked because:

- An unpicked section is never fetched, so it leaves the checklist unless `sort`
  lists it. The fix is a source listing before data loads
  ([a-row-listing-carries-its-rows-attributes](../ready/a-row-listing-carries-its-rows-attributes.md)).
- `kept` and `hidden` on one facet need a rule amending ADR-232.
- Skipping `MultiWiggleAdapter` members needs `sources` in `BaseOptions`, a plugin
  API change.

The call, once the listing exists: should a narrowed pick outlive a source UCSC
adds later (show-set) or let it in (hide-set)?
