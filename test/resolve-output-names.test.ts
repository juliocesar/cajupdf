import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveOutputNames } from '../src/lib/resolve-output-names'

describe('resolveOutputNames', () => {
  it('keeps the source filename verbatim by default', () => {
    const out = resolveOutputNames('My Book.pdf', { outDir: '/out' })
    expect(out.baseName).toBe('My Book')
    expect(out.mdPath).toBe(path.join('/out', 'My Book.md'))
    expect(out.imageDir).toBe(path.join('/out', 'My Book-images'))
    expect(out.imageDirName).toBe('My Book-images')
  })

  it('slugifies names in url-friendly mode', () => {
    const out = resolveOutputNames('My Book.pdf', { urlFriendly: true, outDir: '/out' })
    expect(out.baseName).toBe('my-book')
    expect(out.mdPath).toBe(path.join('/out', 'my-book.md'))
    expect(out.imageDir).toBe(path.join('/out', 'my-book-images'))
    expect(out.imageDirName).toBe('my-book-images')
  })

  it('names the image dir <baseName>-images alongside the markdown', () => {
    const out = resolveOutputNames('Notes.pdf', { outDir: '/out' })
    expect(out.imageDirName).toBe(`${path.basename(out.mdPath, '.md')}-images`)
    expect(out.imageDir).toBe(path.join('/out', 'Notes-images'))
  })

  it('strips only the final extension and ignores directory components', () => {
    const out = resolveOutputNames('/deep/nested/Report.final.PDF', { outDir: '/out' })
    expect(out.baseName).toBe('Report.final')
    expect(out.mdPath).toBe(path.join('/out', 'Report.final.md'))
  })

  it('defaults the output directory to the current working directory', () => {
    const out = resolveOutputNames('doc.pdf')
    expect(out.mdPath).toBe(path.join(process.cwd(), 'doc.md'))
    expect(out.imageDir).toBe(path.join(process.cwd(), 'doc-images'))
  })

  it('produces absolute paths even for a relative outDir', () => {
    const out = resolveOutputNames('doc.pdf', { outDir: 'sub/dir' })
    expect(path.isAbsolute(out.mdPath)).toBe(true)
    expect(out.mdPath).toBe(path.join(process.cwd(), 'sub/dir', 'doc.md'))
  })
})
