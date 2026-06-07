/**
 * Turn an arbitrary string into a url-friendly kebab-case slug: lowercased,
 * diacritics stripped, apostrophes dropped, runs of other characters collapsed
 * to single hyphens, and truncated at a word boundary within `maxLength`.
 */
export function slugify(input: string, maxLength = 60): string {
  const ascii = input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '') // strip combining diacritics
    .replace(/['‘’`´]/g, '') // drop apostrophes (straight + typographic) outright, don't hyphenate

  const base = ascii
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')

  if (base.length <= maxLength) return base || 'untitled'

  // Truncate at a word (hyphen) boundary if there is one within the budget.
  const truncated = base.slice(0, maxLength)
  const lastHyphen = truncated.lastIndexOf('-')
  return (lastHyphen > maxLength / 2 ? truncated.slice(0, lastHyphen) : truncated).replace(
    /-+$/,
    '',
  )
}
