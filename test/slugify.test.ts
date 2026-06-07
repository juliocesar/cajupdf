import { describe, expect, it } from 'vitest'
import { slugify } from '../src/lib/slugify'

describe('slugify', () => {
  it('lowercases and hyphenates spaces', () => {
    expect(slugify('My Book')).toBe('my-book')
  })

  it('strips combining diacritics rather than mangling them', () => {
    expect(slugify('Café Society')).toBe('cafe-society')
    expect(slugify('Łódź')).toBe('odz') // ł has no NFKD ascii form, gets dropped
  })

  it('drops apostrophes outright instead of turning them into hyphens', () => {
    expect(slugify("Mother's Day")).toBe('mothers-day')
    expect(slugify('don’t')).toBe('dont')
  })

  it('collapses runs of non-alphanumerics into a single hyphen', () => {
    expect(slugify('a  --  b!!c')).toBe('a-b-c')
  })

  it('trims leading and trailing hyphens', () => {
    expect(slugify('  Hello, World!  ')).toBe('hello-world')
  })

  it('falls back to "untitled" when nothing survives', () => {
    expect(slugify('')).toBe('untitled')
    expect(slugify('!!!')).toBe('untitled')
  })

  it('truncates at a word boundary when one exists past the halfway mark', () => {
    // base = "one-two-three-four-five" (23 chars); budget 12 → "one-two-thre",
    // last hyphen at index 7 (> 6) so we cut back to the word boundary.
    expect(slugify('one two three four five', 12)).toBe('one-two')
  })

  it('hard-truncates when there is no usable word boundary', () => {
    // No hyphen before the halfway point, so the budget cut stands.
    expect(slugify('supercalifragilistic', 6)).toBe('superc')
  })

  it('does not exceed the length budget', () => {
    const out = slugify('the quick brown fox jumps over the lazy dog', 20)
    expect(out.length).toBeLessThanOrEqual(20)
  })
})
