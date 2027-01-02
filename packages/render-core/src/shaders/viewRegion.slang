// A displayed region as the view-spanning marks (`link`, `connector`) place a
// bp through it. The table entry is (anchorPx, anchorBpHi, anchorBpLo,
// signedPxPerBp): an anchor bp near the view, split so a foot's offset from it
// stays inside float32 at any chromosome position.
module viewRegion;

import hpmath;

public static const uint VIEW_REGION_MAX = 256u;
// The entries that hold the view's first regions, where an assembly lists its
// chromosomes. In a view of more regions than the table, the rest are a window
// about the drawing region, `shift` regions along.
public static const uint VIEW_REGION_HEAD = 128u;

// The table entry holding displayed region `region`, 0xFFFFFFFF or past the
// entries in use where none does.
public uint viewRegionSlot(uint region, uint shift) {
  if (region < VIEW_REGION_HEAD) { return region; }
  uint slot = region - shift;
  return slot < VIEW_REGION_HEAD ? 0xFFFFFFFFu : slot;
}

public float viewRegionPx(uint bp, float4 r, float hpZero) {
  return r.x - hpViewportOffsetBp(hpSplitUint(bp), float3(r.y, r.z, 0.0), hpZero) * r.w;
}
