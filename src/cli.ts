#!/usr/bin/env node
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { extractPdf, type ExtractPdfOptions } from './lib/extract-pdf'
import { createProgressSpinner } from './lib/spinner'
import type { ProgressCallback } from './lib/text'

interface ParsedArgs {
  pdfs: string[]
  images: boolean
  urlFriendly: boolean
  outDir?: string
}

function usage(): void {
  console.error('cajupdf — crack open a PDF, get clean markdown and its pictures. 🥜')
  console.error('')
  console.error('Usage: cajupdf <pdf> [<pdf> ...] [options]')
  console.error('')
  console.error('Options:')
  console.error('  --no-images        Skip image extraction (images are extracted by default).')
  console.error('  --url-friendly     Slugify output names to kebab-case (default: verbatim).')
  console.error('  --out-dir <dir>    Where to write outputs (default: current directory).')
  console.error('  -h, --help         Show this help.')
  console.error('  -v, --version      Show version.')
}

function version(): string {
  const here = path.dirname(fileURLToPath(import.meta.url))
  const pkg = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf-8'))
  return pkg.version as string
}

// Hand-rolled, dependency-light arg parser. Returns null on a usage error so
// the caller can exit(2).
function parseArgs(argv: string[]): ParsedArgs | null {
  const pdfs: string[] = []
  let images = true
  let urlFriendly = false
  let outDir: string | undefined

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    switch (arg) {
      case '--no-images':
        images = false
        break
      case '--url-friendly':
        urlFriendly = true
        break
      case '--out-dir': {
        const next = argv[++i]
        if (!next) return null
        outDir = next
        break
      }
      default:
        if (arg && arg.startsWith('-')) return null // unknown flag
        if (arg) pdfs.push(arg)
    }
  }

  if (pdfs.length === 0) return null
  return { pdfs, images, urlFriendly, outDir }
}

async function extractOne(pdfArg: string, options: ExtractPdfOptions): Promise<boolean> {
  const pdfPath = path.resolve(pdfArg)
  const filename = path.basename(pdfPath)

  if (!fs.existsSync(pdfPath)) {
    console.error(`✗ File not found: ${pdfArg}`)
    return false
  }
  if (path.extname(pdfPath).toLowerCase() !== '.pdf') {
    console.error(`✗ Not a PDF: ${pdfArg}`)
    return false
  }

  const spinner = createProgressSpinner(`Extracting ${filename}`)
  const onProgress: ProgressCallback = progress => {
    switch (progress.stage) {
      case 'loading':
        spinner.update(`Loading ${filename}`)
        break
      case 'parsing':
        spinner.update(`Parsing text ${filename}`)
        spinner.setProgress(progress.current, progress.total)
        break
      case 'ocr':
        spinner.update(`OCR (Vision) ${filename}`)
        spinner.setProgress(progress.current, progress.total)
        break
      case 'images':
        spinner.update(`Extracting images ${filename}`)
        if (progress.total > 0) spinner.setProgress(progress.current, progress.total)
        break
      case 'done':
        break
    }
  }

  try {
    const result = await extractPdf(pdfPath, { ...options, onProgress })
    const mdName = path.basename(result.mdPath)
    spinner.succeed(
      `${filename} → ${mdName} (${result.pageCount} pages, ${result.imageCount} images)`,
    )
    return true
  } catch (error) {
    spinner.fail(`Failed: ${filename}`)
    console.error(error instanceof Error ? error.message : error)
    return false
  }
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2)

  if (argv[0] === '-h' || argv[0] === '--help') {
    usage()
    process.exit(0)
  }
  if (argv[0] === '-v' || argv[0] === '--version') {
    console.log(version())
    process.exit(0)
  }

  const args = parseArgs(argv)
  if (!args) {
    usage()
    process.exit(2)
  }

  const options: ExtractPdfOptions = {
    images: args.images,
    urlFriendly: args.urlFriendly,
    outDir: args.outDir,
  }

  let anyFailed = false
  for (const pdf of args.pdfs) {
    const ok = await extractOne(pdf, options)
    if (!ok) anyFailed = true
  }

  process.exit(anyFailed ? 1 : 0)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
