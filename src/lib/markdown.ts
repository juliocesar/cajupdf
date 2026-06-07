import type { ParsedPDF } from './text'
import type { ExtractedImage } from './images'

export interface ToMarkdownOptions {
  /** Directory (relative to the .md file) where images live. e.g. "My Book" */
  imageDir: string
  /** Optional title override; defaults to parsed metadata title. */
  title?: string
}

export function toMarkdown(
  parsed: ParsedPDF,
  images: ExtractedImage[],
  options: ToMarkdownOptions,
): string {
  const title = options.title ?? parsed.metadata.title ?? 'Untitled'
  const author = parsed.metadata.author

  // Group images by page
  const imagesByPage = new Map<number, ExtractedImage[]>()
  for (const img of images) {
    const list = imagesByPage.get(img.page) ?? []
    list.push(img)
    imagesByPage.set(img.page, list)
  }

  const lines: string[] = []

  // Front matter
  lines.push('---')
  lines.push(`title: ${yamlString(title)}`)
  if (author) lines.push(`author: ${yamlString(author)}`)
  lines.push(`pages: ${parsed.pageCount}`)
  lines.push(`images: ${images.length}`)
  lines.push('---')
  lines.push('')

  for (let i = 0; i < parsed.pages.length; i++) {
    const pageNum = i + 1
    const text = parsed.pages[i]?.trim() ?? ''
    const pageImages = imagesByPage.get(pageNum) ?? []

    if (!text && pageImages.length === 0) continue

    lines.push(`## Page ${pageNum}`)
    lines.push('')

    if (text) {
      lines.push(text)
      lines.push('')
    }

    for (const img of pageImages) {
      lines.push(`![](${encodeImagePath(options.imageDir, img.filename)})`)
    }

    if (pageImages.length > 0) lines.push('')
  }

  return lines.join('\n')
}

/**
 * Build a safe markdown image target from an image directory + filename.
 *
 * A clean path (slug-style names, no spaces or parens) is emitted bare so output
 * stays tidy: `![](my-book-images/img-001-000.jpg)`. Anything a bare CommonMark
 * destination can't hold — spaces, control chars, parentheses — is percent-encoded
 * and wrapped in angle brackets: `![](<My Book-images/img-001-000.jpg>)`.
 */
function encodeImagePath(imageDir: string, filename: string): string {
  const target = `${imageDir}/${filename}`
  // encodeURI preserves `/` (directory structure survives) and only escapes chars
  // that aren't already URI-safe. It leaves parens alone, so check those too —
  // they'd break a bare destination but are fine inside angle brackets.
  const encoded = encodeURI(target)
  if (encoded === target && !/[()]/.test(target)) return target
  return `<${encoded}>`
}

function yamlString(s: string): string {
  // Quote if it contains characters that would confuse YAML parsers.
  if (/[:#\n"'\\]/.test(s)) {
    return JSON.stringify(s)
  }
  return s
}
