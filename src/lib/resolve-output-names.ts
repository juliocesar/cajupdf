import path from 'node:path'
import { slugify } from './slugify'

export interface OutputNames {
  /** Markdown stem (source filename without extension; slugified if url-friendly). */
  baseName: string
  /** Absolute path of the markdown file to write. */
  mdPath: string
  /** Absolute path of the image directory (`<baseName>-images`). */
  imageDir: string
  /** Image directory name relative to the markdown file, for use in image links. */
  imageDirName: string
}

export interface ResolveOutputNamesOptions {
  /** Slugify names to kebab-case instead of keeping them verbatim. */
  urlFriendly?: boolean
  /** Directory to place outputs in. Defaults to the current working directory. */
  outDir?: string
}

/**
 * Decide where a PDF's outputs land. The markdown is `<baseName>.md` and its
 * images go in a sibling `<baseName>-images/` directory. Default keeps the
 * source filename verbatim; `--url-friendly` slugifies it.
 */
export function resolveOutputNames(
  pdfPath: string,
  options: ResolveOutputNamesOptions = {},
): OutputNames {
  const outDir = path.resolve(options.outDir ?? process.cwd())
  const stem = path.basename(pdfPath, path.extname(pdfPath))
  const baseName = options.urlFriendly ? slugify(stem) : stem
  const imageDirName = `${baseName}-images`

  return {
    baseName,
    mdPath: path.join(outDir, `${baseName}.md`),
    imageDir: path.join(outDir, imageDirName),
    imageDirName,
  }
}
