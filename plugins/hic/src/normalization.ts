// The fallback order when the selected normalization is not in the file, raw
// counts after them. The genome-wide ones come last, since a file often holds
// them at coarse binsizes alone. Not `ICE`, the weights hictk copies from a
// cooler: its counts are thousandths of a contact, which a log scale, a
// `filter` floor and observed/expected all misread. `hictk balance` adds a
// SCALE in contact counts.
const NORMALIZATION_PREFERENCE = [
  'KR',
  'SCALE',
  'VC_SQRT',
  'VC',
  'GW_KR',
  'GW_SCALE',
]

/** The normalization to ask a file for: the selection where it has it, else the next best it does. */
export function resolveNormalization(
  available: readonly string[],
  selected: string,
) {
  return available.includes(selected)
    ? selected
    : (NORMALIZATION_PREFERENCE.find(n => available.includes(n)) ?? 'NONE')
}
