import { getFontEmbedCSS, toCanvas } from 'html-to-image'
import { SAFARI } from '@/libs/device'
import type { Block, Sheet } from '../sheets/sheetModel'
import type { PdfRequest, PdfResponse } from './pdf.worker'

/*  DE LAS HOJAS AL PDF, EN TRES PASOS
 *
 *  1. inlineImages: las fotos de todas las hojas se descargan de una vez (de a FETCH_POOL en paralelo) y pasan a data
 *     URL. html-to-image no vuelve a pedir una imagen que ya es data URL, así que no descarga hoja por hoja, y se sabe
 *     qué fotos no llegaron: esas quedan «sin foto», como en el PDF.
 *  2. rasterize: cada hoja de 1000×700 a JPEG con html-to-image (toCanvas a PIXEL_RATIO, como se ve en el escritorio).
 *     Las fuentes se embeben una sola vez para todas las hojas (getFontEmbedCSS), que es lo que más tarda.
 *  3. buildPdf: el worker (pdf.worker.ts) pega los JPEG en un A4 apaisado con pdf-lib.
 */

// PIXEL_RATIO = «cuántos píxeles por píxel de la hoja»: 2 da 2000×1400, unos 170 ppp en un A4
const PIXEL_RATIO = 2
// JPEG_QUALITY = «calidad del JPEG de cada hoja»: 0,92 no deja marcas visibles en el texto
const JPEG_QUALITY = 0.92
// FETCH_POOL = «cuántas fotos se descargan a la vez»
const FETCH_POOL = 6

export class ExportCancelled extends Error {
  constructor() {
    super('cancelled')
  }
}

const checkSignal = (signal: AbortSignal) => {
  if (signal.aborted) throw new ExportCancelled()
}

// sourcesOf = «las direcciones de las fotos de las hojas», sin repetir (la portada incluida)
function sourcesOf(sheets: Sheet[]): string[] {
  const all = sheets.flatMap(sheet => [
    ...(sheet.cover?.image ? [sheet.cover.image] : []),
    ...sheet.blocks.flatMap(block => ('images' in block ? block.images.map(image => image.src) : [])),
  ])
  return [...new Set(all.filter((src): src is string => Boolean(src) && !src?.startsWith('data:')))]
}

const asDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(String(reader.result))
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

// fetchImage = «una foto como data URL»; null si no llega. Si falla, se pide otra vez sin caché: la copia guardada al
// pintarla en la página pudo quedar sin cabeceras CORS
async function fetchImage(src: string, signal: AbortSignal): Promise<string | null> {
  for (const cache of ['default', 'reload'] as const) {
    try {
      const response = await fetch(src, { mode: 'cors', cache, signal })
      if (!response.ok) continue
      const blob = await response.blob()
      if (!blob.type.startsWith('image/')) continue
      return await asDataUrl(blob)
    } catch (error) {
      if (signal.aborted) throw new ExportCancelled()
      void error
    }
  }
  return null
}

const swapImages = (block: Block, found: Map<string, string | null>): Block =>
  'images' in block ? { ...block, images: block.images.map(image => (image.src && found.has(image.src) ? { ...image, src: found.get(image.src) ?? null } : image)) } as Block : block

// inlineImages = «las hojas con sus fotos ya descargadas»; missing = cuántas fotos no llegaron
export async function inlineImages(sheets: Sheet[], signal: AbortSignal, onProgress: (done: number, total: number) => void): Promise<{ sheets: Sheet[]; missing: number }> {
  const sources = sourcesOf(sheets)
  const found = new Map<string, string | null>()
  let next = 0
  let done = 0
  onProgress(0, sources.length)
  const worker = async () => {
    while (next < sources.length) {
      const src = sources[next++]
      found.set(src, await fetchImage(src, signal))
      onProgress(++done, sources.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(FETCH_POOL, sources.length) }, worker))
  checkSignal(signal)
  const missing = [...found.values()].filter(value => value === null).length
  return {
    missing,
    sheets: sheets.map(sheet => ({
      ...sheet,
      cover: sheet.cover && sheet.cover.image && found.has(sheet.cover.image) ? { ...sheet.cover, image: found.get(sheet.cover.image) ?? null } : sheet.cover,
      blocks: sheet.blocks.map(block => swapImages(block, found)),
    })),
  }
}

const nextFrame = () => new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
const wait = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms))

// settle = «la hoja lista para la foto»: fuentes cargadas, imágenes decodificadas (sin esperar más de DECODE_MS por
// ellas) y dos cuadros para que FitBox mida
const DECODE_MS = 4000
export async function settle(stage: HTMLElement) {
  await document.fonts.ready
  await Promise.race([Promise.all(Array.from(stage.querySelectorAll('img')).map(image => image.decode().catch(() => undefined))), wait(DECODE_MS)])
  await nextFrame()
  await nextFrame()
}

const jpegOf = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => {
  canvas.toBlob(blob => (blob ? resolve(blob) : reject(new Error('toBlob'))), 'image/jpeg', JPEG_QUALITY)
})

// rasterize = «cada hoja del escenario, en JPEG», en orden
export async function rasterize(nodes: HTMLElement[], signal: AbortSignal, onProgress: (done: number, total: number) => void): Promise<ArrayBuffer[]> {
  const options = {
    pixelRatio: PIXEL_RATIO,
    width: 1000,
    height: 700,
    backgroundColor: '#ffffff',
    skipAutoScale: true,
    fontEmbedCSS: await getFontEmbedCSS(nodes[0].parentElement ?? nodes[0]),
  }
  const pages: ArrayBuffer[] = []
  onProgress(0, nodes.length)
  for (const node of nodes) {
    checkSignal(signal)
    // Safari pinta la primera pasada sin las imágenes de dentro del SVG: se tira y se usa la segunda
    if (SAFARI) await toCanvas(node, options)
    const canvas = await toCanvas(node, options)
    pages.push(await (await jpegOf(canvas)).arrayBuffer())
    canvas.width = 0
    canvas.height = 0
    onProgress(pages.length, nodes.length)
  }
  return pages
}

// buildPdf = «el PDF con esas hojas», armado en el worker
export function buildPdf(pages: ArrayBuffer[], title: string, signal: AbortSignal): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./pdf.worker.ts', import.meta.url), { type: 'module' })
    const stop = () => {
      worker.terminate()
      reject(new ExportCancelled())
    }
    signal.addEventListener('abort', stop, { once: true })
    worker.onmessage = (event: MessageEvent<PdfResponse>) => {
      signal.removeEventListener('abort', stop)
      worker.terminate()
      if (event.data.ok) resolve(new Blob([event.data.bytes], { type: 'application/pdf' }))
      else reject(new Error(event.data.error))
    }
    worker.onerror = event => {
      signal.removeEventListener('abort', stop)
      worker.terminate()
      reject(new Error(event.message || 'worker'))
    }
    worker.postMessage({ pages, title } satisfies PdfRequest, pages)
  })
}

// download = «guarda el archivo con ese nombre», con un enlace de un solo uso
export function download(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
