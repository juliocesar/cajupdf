import { describe, expect, it } from 'vitest'
import { toMarkdown } from '../src/lib/markdown'
import type { ParsedPDF } from '../src/lib/text'
import type { ExtractedImage } from '../src/lib/images'

function parsed(overrides: Partial<ParsedPDF> = {}): ParsedPDF {
  return {
    text: '',
    pageCount: 2,
    pages: ['First page text.', 'Second page text.'],
    metadata: { title: 'My Book', author: 'Ada' },
    ...overrides,
  }
}

function image(page: number, filename: string): ExtractedImage {
  return { page, index: 0, filename, path: `/abs/${filename}` }
}

describe('toMarkdown', () => {
  it('emits YAML front matter with title, author, and counts', () => {
    const md = toMarkdown(parsed(), [], { imageDir: 'My Book' })
    expect(md).toMatch(/^---\ntitle: My Book\nauthor: Ada\npages: 2\nimages: 0\n---/)
  })

  it('omits the author line when there is no author', () => {
    const md = toMarkdown(parsed({ metadata: { title: 'Solo' } }), [], { imageDir: 'Solo' })
    expect(md).not.toMatch(/^author:/m)
  })

  it('quotes YAML-hostile titles', () => {
    const md = toMarkdown(parsed({ metadata: { title: 'A: B #1' } }), [], { imageDir: 'x' })
    expect(md).toContain('title: "A: B #1"')
  })

  it('lets the options title override the parsed metadata title', () => {
    const md = toMarkdown(parsed(), [], { imageDir: 'x', title: 'Override' })
    expect(md).toContain('title: Override')
  })

  it('renders one section per non-empty page', () => {
    const md = toMarkdown(parsed(), [], { imageDir: 'x' })
    expect(md).toContain('## Page 1')
    expect(md).toContain('First page text.')
    expect(md).toContain('## Page 2')
    expect(md).toContain('Second page text.')
  })

  it('skips pages that have neither text nor images', () => {
    const md = toMarkdown(parsed({ pages: ['only this', '', '   '] }), [], { imageDir: 'x' })
    expect(md).toContain('## Page 1')
    expect(md).not.toContain('## Page 2')
    expect(md).not.toContain('## Page 3')
  })

  it('still renders a page that has images but no text', () => {
    const md = toMarkdown(parsed({ pages: ['', ''] }), [image(2, 'img-002-000.jpg')], {
      imageDir: 'x',
    })
    expect(md).not.toContain('## Page 1')
    expect(md).toContain('## Page 2')
  })

  it('percent-encodes and angle-bracket-wraps verbatim (spacey) image paths', () => {
    const md = toMarkdown(parsed({ pages: ['hi'] }), [image(1, 'img-001-000.jpg')], {
      imageDir: 'My Book-images',
    })
    expect(md).toContain('![](<My%20Book-images/img-001-000.jpg>)')
  })

  it('emits clean slug paths bare, with no angle brackets or escaping', () => {
    const md = toMarkdown(parsed({ pages: ['hi'] }), [image(1, 'img-001-000.jpg')], {
      imageDir: 'my-book-images',
    })
    expect(md).toContain('![](my-book-images/img-001-000.jpg)')
    expect(md).not.toContain('<my-book-images')
  })

  it('wraps paths containing parentheses even without spaces', () => {
    const md = toMarkdown(parsed({ pages: ['hi'] }), [image(1, 'img-001-000.jpg')], {
      imageDir: 'Report (final)-images',
    })
    expect(md).toContain('![](<Report%20(final)-images/img-001-000.jpg>)')
  })

  it('groups images under the page they belong to, in order', () => {
    const images = [image(1, 'img-001-001.jpg'), image(2, 'img-002-000.jpg')]
    const md = toMarkdown(parsed({ pages: ['p1', 'p2'] }), images, { imageDir: 'd' })
    const page1 = md.slice(md.indexOf('## Page 1'), md.indexOf('## Page 2'))
    const page2 = md.slice(md.indexOf('## Page 2'))
    expect(page1).toContain('img-001-001.jpg')
    expect(page1).not.toContain('img-002-000.jpg')
    expect(page2).toContain('img-002-000.jpg')
  })
})
