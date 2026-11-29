// BAM 4-bit encoded sequence lookup table
export const SEQRET = '=ACMGRSVTWYHKDBN'

// Pre-computed char lookup for ASCII codes (avoids String.fromCharCode in hot loops)
export const CHAR_FROM_CODE: string[] = Array.from({ length: 128 }, (_, i) =>
  String.fromCharCode(i),
)
