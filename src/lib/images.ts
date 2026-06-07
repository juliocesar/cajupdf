import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { ProgressCallback } from './text'

const execFileAsync = promisify(execFile)

export interface ExtractedImage {
  page: number
  index: number // 1-based index within the page
  filename: string // basename only
  path: string // absolute path on disk
}

/**
 * Extract embedded images from a PDF using Poppler's `pdfimages`.
 *
 * Requires `pdfimages` on PATH (install via `brew install poppler` on macOS).
 *
 * Files are written as `<outDir>/<prefix>-<page>-<n>.<ext>` where the page
 * number is zero-padded by pdfimages. `-all` preserves original encodings
 * (JPEGs stay JPEGs, etc.) for highest fidelity.
 */
export async function extractImages(
  pdfPath: string,
  outDir: string,
  prefix = 'img',
  onProgress?: ProgressCallback,
): Promise<ExtractedImage[]> {
  // Verify pdfimages is available
  try {
    await execFileAsync('pdfimages', ['-v'])
  } catch (error: unknown) {
    const err = error as NodeJS.ErrnoException
    if (err.code === 'ENOENT') {
      throw new Error(
        'pdfimages not found on PATH. Install Poppler: `brew install poppler` (macOS) or your distro equivalent.',
      )
    }
    // pdfimages -v exits non-zero on some builds; that's fine — only ENOENT is fatal here.
  }

  fs.mkdirSync(outDir, { recursive: true })

  onProgress?.({ stage: 'images', current: 0, total: 0 })

  const outPrefix = path.join(outDir, prefix)
  await execFileAsync('pdfimages', ['-p', '-all', pdfPath, outPrefix], {
    maxBuffer: 100 * 1024 * 1024,
  })

  // pdfimages writes files like: <prefix>-<page>-<n>.<ext>
  // Page and image numbers are zero-padded to 3 digits.
  const filenamePattern = new RegExp(`^${escapeRegex(prefix)}-(\\d+)-(\\d+)\\.([A-Za-z0-9]+)$`)

  const entries = fs.readdirSync(outDir)
  const images: ExtractedImage[] = []

  for (const filename of entries) {
    const match = filename.match(filenamePattern)
    if (!match?.[1] || !match[2]) continue
    images.push({
      page: parseInt(match[1], 10),
      index: parseInt(match[2], 10),
      filename,
      path: path.join(outDir, filename),
    })
  }

  // Sort by page, then by index within page
  images.sort((a, b) => a.page - b.page || a.index - b.index)

  onProgress?.({ stage: 'images', current: images.length, total: images.length })

  return images
}

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
