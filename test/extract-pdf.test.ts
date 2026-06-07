import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { extractPdf } from '../src/lib/extract-pdf'

const SAMPLE = fileURLToPath(new URL('./fixtures/sample.pdf', import.meta.url))

// End-to-end through parsePDF → toMarkdown → write, with images disabled so the
// test has no hard dependency on Poppler. (Image extraction is intentionally
// opt-outable for exactly this reason.)
describe('extractPdf (integration, --no-images)', () => {
  let outDir: string

  beforeEach(() => {
    outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cajupdf-test-'))
  })

  afterEach(() => {
    fs.rmSync(outDir, { recursive: true, force: true })
  })

  it('writes a markdown file and reports where it landed', async () => {
    const result = await extractPdf(SAMPLE, { images: false, outDir })

    expect(result.mdPath).toBe(path.join(outDir, 'sample.md'))
    expect(result.imageDir).toBeNull()
    expect(result.imageCount).toBe(0)
    expect(result.pageCount).toBeGreaterThan(0)
    expect(fs.existsSync(result.mdPath)).toBe(true)
  })

  it('produces well-formed markdown with front matter and page sections', async () => {
    const result = await extractPdf(SAMPLE, { images: false, outDir })
    const md = fs.readFileSync(result.mdPath, 'utf-8')

    expect(md.startsWith('---\n')).toBe(true)
    expect(md).toMatch(/^pages: \d+$/m)
    expect(md).toMatch(/^images: 0$/m)
    expect(md).toContain('## Page 1')
  })

  it('never creates an image directory when images are disabled', async () => {
    await extractPdf(SAMPLE, { images: false, outDir })
    expect(fs.existsSync(path.join(outDir, 'sample'))).toBe(false)
  })

  it('applies url-friendly naming', async () => {
    const named = fs.mkdtempSync(path.join(os.tmpdir(), 'cajupdf-named-'))
    try {
      const src = path.join(named, 'My Report.pdf')
      fs.copyFileSync(SAMPLE, src)
      const result = await extractPdf(src, { images: false, urlFriendly: true, outDir })
      expect(path.basename(result.mdPath)).toBe('my-report.md')
    } finally {
      fs.rmSync(named, { recursive: true, force: true })
    }
  })

  it('reports parse progress through the callback', async () => {
    const stages = new Set<string>()
    await extractPdf(SAMPLE, {
      images: false,
      outDir,
      onProgress: p => stages.add(p.stage),
    })
    expect(stages.has('loading')).toBe(true)
    expect(stages.has('done')).toBe(true)
  })
})
