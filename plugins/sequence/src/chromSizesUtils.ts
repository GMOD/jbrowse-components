export function parseChromSizes(data: string) {
  const result: Record<string, number> = {}
  for (const [i, line] of data.split(/\r?\n|\r/).entries()) {
    if (line.trim() && !line.startsWith('#')) {
      const [name, length = ''] = line.split('\t')
      const size = length.trim() ? Number(length) : Number.NaN
      if (!name || !Number.isInteger(size) || size < 0) {
        throw new Error(
          `chrom.sizes line ${i + 1} is ${JSON.stringify(line.slice(0, 80))}, where a sequence name, a tab and its length as a whole number are expected`,
        )
      }
      result[name] = size
    }
  }
  return result
}

export function refSizesToRegions(refSizes: Record<string, number>) {
  return Object.entries(refSizes).map(([refName, end]) => ({
    refName,
    start: 0,
    end,
  }))
}
