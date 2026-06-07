import fs from 'node:fs'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { getDocumentProxy, extractText } from 'unpdf'

export interface ParsedPDF {
  text: string
  pageCount: number
  pages: string[] // text per page
  metadata: {
    title?: string
    author?: string
  }
}

export interface ParseProgress {
  stage: 'loading' | 'parsing' | 'ocr' | 'images' | 'done'
  current: number
  total: number
}

export type ProgressCallback = (progress: ParseProgress) => void

// Yield to event loop to allow spinner animation
const yieldToEventLoop = () => new Promise(resolve => setTimeout(resolve, 10))

export async function parsePDF(
  filePath: string,
  onProgress?: ProgressCallback,
): Promise<ParsedPDF> {
  const buffer = fs.readFileSync(filePath)

  onProgress?.({ stage: 'loading', current: 0, total: 0 })
  await yieldToEventLoop()

  const pdf = await getDocumentProxy(new Uint8Array(buffer))
  const pageCount = pdf.numPages

  // Extract metadata
  let title: string | undefined
  let author: string | undefined
  try {
    const metadata = await pdf.getMetadata()
    const info = metadata?.info as Record<string, string> | undefined
    title = info?.Title
    author = info?.Author
  } catch {
    // Metadata extraction is optional
  }

  onProgress?.({ stage: 'parsing', current: 0, total: pageCount })
  await yieldToEventLoop()

  // Extract text page by page
  const { text: pageTexts } = await extractText(pdf, { mergePages: false })

  // Report progress for each page
  for (let i = 0; i < pageTexts.length; i++) {
    if (i % 10 === 0) {
      onProgress?.({ stage: 'parsing', current: i + 1, total: pageCount })
      await yieldToEventLoop()
    }
  }

  let pages = pageTexts.map(p => p.trim())

  // Check if we got any text at all
  const hasText = pages.some(p => p.length > 0)

  if (!hasText && process.platform === 'darwin') {
    // PDF is likely scanned images — fall back to macOS Vision OCR
    onProgress?.({ stage: 'ocr', current: 0, total: pageCount })
    await yieldToEventLoop()
    pages = await ocrPDF(filePath, pageCount, onProgress)
  }

  onProgress?.({ stage: 'done', current: pageCount, total: pageCount })

  return {
    text: pages.join('\n\n'),
    pageCount,
    pages,
    metadata: {
      title: title || path.basename(filePath, '.pdf'),
      author,
    },
  }
}

// macOS Vision framework OCR via Swift subprocess
const SWIFT_OCR_SCRIPT = `
import Foundation
import PDFKit
import Vision

guard CommandLine.arguments.count > 1 else {
  fputs("Usage: ocr-pdf <path>\\n", stderr)
  exit(1)
}

let pdfPath = CommandLine.arguments[1]
guard let doc = PDFDocument(url: URL(fileURLWithPath: pdfPath)) else {
  fputs("Failed to open PDF\\n", stderr)
  exit(1)
}

var result: [[String: Any]] = []

for i in 0..<doc.pageCount {
  guard let page = doc.page(at: i) else {
    result.append(["page": i + 1, "text": ""])
    continue
  }

  // Render page to CGImage for Vision OCR
  let bounds = page.bounds(for: .mediaBox)
  let scale: CGFloat = 2.0  // 2x for better OCR accuracy
  let width = Int(bounds.width * scale)
  let height = Int(bounds.height * scale)

  guard let ctx = CGContext(
    data: nil,
    width: width,
    height: height,
    bitsPerComponent: 8,
    bytesPerRow: 0,
    space: CGColorSpaceCreateDeviceRGB(),
    bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue
  ) else {
    result.append(["page": i + 1, "text": ""])
    continue
  }

  ctx.setFillColor(CGColor.white)
  ctx.fill(CGRect(x: 0, y: 0, width: width, height: height))
  ctx.scaleBy(x: scale, y: scale)

  // PDFKit renders in a flipped coordinate space
  NSGraphicsContext.saveGraphicsState()
  let nsCtx = NSGraphicsContext(cgContext: ctx, flipped: false)
  NSGraphicsContext.current = nsCtx
  page.draw(with: .mediaBox, to: ctx)
  NSGraphicsContext.restoreGraphicsState()

  guard let cgImage = ctx.makeImage() else {
    result.append(["page": i + 1, "text": ""])
    continue
  }

  let semaphore = DispatchSemaphore(value: 0)
  var pageText = ""

  let request = VNRecognizeTextRequest { request, error in
    if let observations = request.results as? [VNRecognizedTextObservation] {
      pageText = observations
        .compactMap { $0.topCandidates(1).first?.string }
        .joined(separator: "\\n")
    }
    semaphore.signal()
  }
  request.recognitionLevel = .accurate
  request.usesLanguageCorrection = true

  let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
  try? handler.perform([request])
  semaphore.wait()

  result.append(["page": i + 1, "text": pageText])

  // Progress: write page number to stderr so the caller can track it
  fputs("PAGE:\\(i + 1)\\n", stderr)
}

let jsonData = try! JSONSerialization.data(withJSONObject: result)
print(String(data: jsonData, encoding: .utf8)!)
`

async function ocrPDF(
  filePath: string,
  pageCount: number,
  onProgress?: ProgressCallback,
): Promise<string[]> {
  // Write the Swift script to a temp file
  const tmpDir = process.env.TMPDIR || '/tmp'
  const scriptPath = path.join(tmpDir, '.ocr-script-' + process.pid + '.swift')

  try {
    fs.writeFileSync(scriptPath, SWIFT_OCR_SCRIPT)

    return await new Promise<string[]>((resolve, reject) => {
      const proc = execFile(
        '/usr/bin/swift',
        [scriptPath, filePath],
        { maxBuffer: 100 * 1024 * 1024, timeout: 10 * 60 * 1000 },
        (error, stdout) => {
          if (error) {
            reject(new Error(`OCR failed: ${error.message}`))
            return
          }

          try {
            const pages = JSON.parse(stdout) as { page: number; text: string }[]
            resolve(pages.map(p => p.text.trim()))
          } catch (parseError) {
            reject(new Error(`Failed to parse OCR output: ${parseError}`))
          }
        },
      )

      // Track progress from stderr
      proc.stderr?.on('data', (data: Buffer) => {
        const lines = data.toString().split('\n')
        for (const line of lines) {
          const match = line.match(/^PAGE:(\d+)$/)
          if (match?.[1]) {
            const pageNum = parseInt(match[1], 10)
            onProgress?.({ stage: 'ocr', current: pageNum, total: pageCount })
          }
        }
      })
    })
  } finally {
    try {
      fs.unlinkSync(scriptPath)
    } catch {
      // Ignore cleanup errors
    }
  }
}
