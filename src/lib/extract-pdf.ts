import fs from 'node:fs'
import { parsePDF, type ProgressCallback } from './text'
import { extractImages, type ExtractedImage } from './images'
import { toMarkdown } from './markdown'
import { resolveOutputNames } from './resolve-output-names'

export interface ExtractPdfOptions {
  /** Extract embedded images via Poppler. Default: true. */
  images?: boolean
  /** Slugify output names to kebab-case. Default: false (verbatim). */
  urlFriendly?: boolean
  /** Directory to write outputs in. Default: current working directory. */
  outDir?: string
  /** Progress callback for spinner/UI wiring. */
  onProgress?: ProgressCallback
}

export interface ExtractPdfResult {
  /** Absolute path of the markdown file written. */
  mdPath: string
  /** Absolute path of the image directory, or null when images were skipped/empty. */
  imageDir: string | null
  pageCount: number
  imageCount: number
}

/**
 * Run the full PDF → markdown pipeline for a single file: parse text (with macOS
 * OCR fallback), optionally extract images, assemble markdown, and write it to
 * disk. Returns where things landed.
 */
export async function extractPdf(
  pdfPath: string,
  options: ExtractPdfOptions = {},
): Promise<ExtractPdfResult> {
  const { images = true, urlFriendly = false, outDir, onProgress } = options

  const names = resolveOutputNames(pdfPath, { urlFriendly, outDir })

  const parsed = await parsePDF(pdfPath, onProgress)

  let extracted: ExtractedImage[] = []
  if (images) {
    extracted = await extractImages(pdfPath, names.imageDir, 'img', onProgress)

    // Clean up the image dir if nothing came out of it.
    if (extracted.length === 0) {
      try {
        fs.rmdirSync(names.imageDir)
      } catch {
        // ignore — dir may not exist or may not be empty
      }
    }
  }

  const md = toMarkdown(parsed, extracted, { imageDir: names.imageDirName })
  fs.writeFileSync(names.mdPath, md, 'utf-8')

  return {
    mdPath: names.mdPath,
    imageDir: extracted.length > 0 ? names.imageDir : null,
    pageCount: parsed.pageCount,
    imageCount: extracted.length,
  }
}
