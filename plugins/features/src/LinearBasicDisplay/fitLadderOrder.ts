// Names before isoforms, then names before body height: `thinned` shortens
// the bodies under a full set of names, and `decimated` keeps that floor
// for every name but a gene's. Body height goes before isoforms too: in fit
// mode `isoforms` solves its count over bodies at that floor while any text
// draws, and at the squeeze floor with none, so rows squash before any is cut.
// `bare` sits below `bodies` because subfeature labels are a config choice,
// given up only where the alternative squeezes bodies under rows the squeeze
// would hide anyway. Declined for gene names: the squeeze floor only when no
// name survives, or the larger of two solves; each lost names as the track
// grew.
export const FIT_LADDER = [
  'full',
  'descriptions',
  'labels',
  'isoforms',
  'thinned',
  'decimated',
  'bodies',
  'bare',
] as const

export type FitLevel = (typeof FIT_LADDER)[number]
