import type { TextPage, TextWord } from '@repo/import'
import { transfer, wrap } from 'comlink'
import type { PDFPageProxy } from 'pdfjs-dist/legacy/build/pdf.mjs'
import type { TextReader } from './ocr/ocr.worker'

// IMP-04, IMP-05, IMP-07, IMP-11: turning PDFs and pictures into words with their
// places, for packages/import to read. Everything happens here on the device: a text
// PDF's words come straight from the file, and pictures and scanned pages are read by
// the text recognition worker. No file or picture is sent anywhere.

/**
 * pdf.js is large, so it loads the first time a PDF is read rather than with the app.
 * The legacy build carries polyfills (such as Math.sumPrecise) that phone browsers a
 * year or two old still need to draw a page.
 */
async function loadPdfJs() {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  return pdfjs
}

/** Why a file couldn't be read, for the message the person sees. */
export class ReadingError extends Error {
  constructor(readonly reason: 'unreadable' | 'unavailable') {
    super(reason)
  }
}

export interface ReadPage extends TextPage {
  /** A picture of the page, for the boxes over the statement (IMP-40). */
  image: string | null
}

export function isPdf(file: File) {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

export function isPicture(file: File) {
  return file.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name)
}

let reader: TextReader | null = null

/** The text recognition worker, started the first time a picture is read. */
function textReader() {
  reader ??= wrap<TextReader>(
    new Worker(new URL('./ocr/ocr.worker.ts', import.meta.url), { type: 'module' }),
  )
  return reader
}

/** The words on a picture, read on this device. */
async function readText(picture: ImageBitmap): Promise<TextPage> {
  let page: TextPage | null
  try {
    page = await textReader().read(transfer(picture, [picture]))
  } catch {
    throw new ReadingError('unreadable')
  }
  // The models couldn't load, which needs a connection the first time.
  if (!page) throw new ReadingError('unavailable')
  return page
}

/**
 * A photo, a screenshot or a scan: one page. The browser decodes it, so a HEIC photo
 * works wherever the browser shows HEIC (Safari), and the picture shown next to a row
 * to check is the file itself.
 */
export async function readPicture(file: Blob): Promise<ReadPage> {
  const picture = await createImageBitmap(file).catch(() => {
    throw new ReadingError('unreadable')
  })
  const page = await readText(picture)
  return { ...page, image: URL.createObjectURL(file) }
}

type PdfPage = PDFPageProxy

/** A page of a PDF as a JPEG, drawn here on the device. */
async function drawPage(page: PdfPage, scale: number) {
  const scaled = page.getViewport({ scale })
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(scaled.width)
  canvas.height = Math.round(scaled.height)
  const context = canvas.getContext('2d')
  if (!context) throw new ReadingError('unreadable')
  await page.render({ canvas, canvasContext: context, viewport: scaled }).promise
  const picture = await toJpeg(canvas)
  canvas.width = 0
  return picture
}

function toJpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result)
        else reject(new ReadingError('unreadable'))
      },
      'image/jpeg',
      0.9,
    )
  })
}

/**
 * IMP-04: a text PDF's words straight from the file. Only a scan, where no page has
 * text, is drawn and read like a picture (IMP-05): a bank's PDF often has a page that
 * is mostly a logo or a chart, and that page needs no text recognition.
 */
export async function readPdf(file: Blob, onPage?: (done: number, total: number) => void) {
  const data = new Uint8Array(await file.arrayBuffer())
  const { getDocument } = await loadPdfJs()
  const task = getDocument({ data })
  const pdf = await task.promise.catch(() => {
    throw new ReadingError('unreadable')
  })
  try {
    const read: { page: PdfPage; width: number; height: number; words: TextWord[] }[] = []
    for (let number = 1; number <= pdf.numPages; number += 1) {
      const page = await pdf.getPage(number)
      const viewport = page.getViewport({ scale: 1 })
      const content = await page.getTextContent()
      const words = content.items.flatMap((item) => {
        if (!('str' in item) || item.str.trim() === '') return []
        const [, , , , left = 0, baseline = 0] = item.transform as number[]
        const [x, y] = viewport.convertToViewportPoint(left, baseline) as [number, number]
        // The box covers the letters as drawn: from the top of the capitals to the
        // bottom of the descenders, not the font size above the baseline, so a box
        // drawn round a row on the page never runs through its letters.
        const size = item.height || 10
        return [
          { text: item.str, x, y: y - size * 0.8, width: item.width, height: size, confidence: 1 },
        ]
      })
      read.push({ page, width: viewport.width, height: viewport.height, words })
    }
    const scanned = read.every(({ words }) => words.length < 5)
    const pages: ReadPage[] = []
    for (const [index, { page, width, height, words }] of read.entries()) {
      if (scanned) {
        // Drawn at twice its size so small print stays readable.
        pages.push(await readPicture(await drawPage(page, 2)))
      } else {
        // IMP-40: drawn too, so the review can box each row on the page itself.
        const picture = await drawPage(page, 1.5)
        pages.push({ width, height, words, image: URL.createObjectURL(picture) })
      }
      onPage?.(index + 1, read.length)
    }
    return pages
  } finally {
    void task.destroy()
  }
}
