export type YMember =
  | 'type'
  | 'zero'
  | 'domainMin'
  | 'domainMax'
  | 'fence'
  | 'constant'
  | 'share'
  | 'title'
  | 'show'
  | 'grid'
  | 'rules'

/**
 * Where each member of a display's y scale lives in its config. `reset` lists
 * the sub-objects a reset rewrites: resetting a whole `encoding.y` would also
 * revert a plotted field that lives beside the scale.
 */
export interface YScalePaths {
  members: Record<YMember, readonly string[]>
  reset: readonly (readonly string[])[]
}

/** The members of a y channel sitting at `y`, as `yChannelSchema` lays it out. */
export function yScaleMembers<const Y extends readonly string[]>(y: Y) {
  return {
    type: [...y, 'scale', 'type'],
    zero: [...y, 'scale', 'zero'],
    domainMin: [...y, 'scale', 'domainMin'],
    domainMax: [...y, 'scale', 'domainMax'],
    fence: [...y, 'scale', 'fenceQuantile'],
    constant: [...y, 'scale', 'constant'],
    share: [...y, 'scale', 'share'],
    title: [...y, 'axis', 'title'],
    show: [...y, 'axis', 'show'],
    grid: [...y, 'axis', 'grid'],
    rules: [...y, 'rules'],
  } as const satisfies Record<YMember, readonly string[]>
}
