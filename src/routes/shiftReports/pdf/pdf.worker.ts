import { PDFDocument } from 'pdf-lib'

/*  EL PDF, ARMADO FUERA DEL HILO DE LA PÁGINA (Web Worker)
 *
 *  Recibe las hojas ya rasterizadas en JPEG y pega cada una a página completa en un A4 apaisado, como el PDF de
 *  reportes365 (app/lib/file/pdf.worker.ts). El JPEG entra tal cual (pdf-lib lo guarda con DCTDecode, sin descomprimirlo
 *  ni volver a comprimirlo): por eso es rápido y el PDF pesa lo mismo que las imágenes.
 *  pdf-lib solo vive en este worker: no entra en ningún paquete de la página y se descarga al crear el primer PDF.
 *
 *  Entrada: { pages: ArrayBuffer[], title }. Salida: { ok: true, bytes } o { ok: false, error }.
 */

// A4 apaisado en puntos (72 por pulgada). La hoja es de 1000×700 (10:7) y el A4 de 1:1,414: queda un 1 % más alta,
// igual que en los PDF que ya reciben los locales
const PAGE_W = 841.89
const PAGE_H = 595.28

export type PdfRequest = { pages: ArrayBuffer[]; title: string }
export type PdfResponse = { ok: true; bytes: ArrayBuffer } | { ok: false; error: string }

addEventListener('message', async (event: MessageEvent<PdfRequest>) => {
  try {
    const doc = await PDFDocument.create()
    doc.setTitle(event.data.title)
    doc.setCreator('insights365')
    doc.setProducer('insights365')
    for (const bytes of event.data.pages) {
      const image = await doc.embedJpg(bytes)
      doc.addPage([PAGE_W, PAGE_H]).drawImage(image, { x: 0, y: 0, width: PAGE_W, height: PAGE_H })
    }
    const saved = await doc.save()
    const bytes = saved.byteOffset === 0 && saved.byteLength === saved.buffer.byteLength ? saved.buffer as ArrayBuffer : saved.slice().buffer
    postMessage({ ok: true, bytes } satisfies PdfResponse, { transfer: [bytes] })
  } catch (error) {
    postMessage({ ok: false, error: error instanceof Error ? error.message : String(error) } satisfies PdfResponse)
  }
})
