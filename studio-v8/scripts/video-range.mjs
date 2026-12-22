// Single byte range, inclusive. Ignore unknown units or multipart requests.
// null = full representation, false = unsatisfiable, object = partial.
export function videoRange(header,size) {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(header?.trim() || '')
  if (!match || (!match[1] && !match[2])) return null
  const start = match[1] ? Number(match[1]) : Math.max(0,size-Number(match[2]))
  const end = match[1] && match[2] ? Math.min(size-1,Number(match[2])) : size-1
  if (start >= size || start > end) return false
  return {start,end}
}
