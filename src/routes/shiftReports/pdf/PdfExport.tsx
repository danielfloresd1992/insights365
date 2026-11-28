import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import SheetView from '../sheets/SheetView'
import type { Sheet, SheetStyle } from '../sheets/sheetModel'
import { ExportCancelled, buildPdf, download, inlineImages, rasterize, settle } from './exportPdf'

/*  EL BOTÓN «DESCARGAR PDF» DEL INFORME (solo en el computador: ReportViewer lo carga con lazy si DESKTOP)
 *
 *  El PDF lleva TODAS las hojas, también las novedades que la pantalla aún no enseña y las fotos que aún no se han
 *  pedido: no depende de lo que se haya visto ni del ancho de la columna. Para eso pinta un escenario fuera de la
 *  pantalla con cada hoja a su tamaño del escritorio (1000×700, sin zoom), con las fotos ya descargadas, y lo pasa a
 *  JPEG hoja por hoja (exportPdf). Al terminar el escenario se quita.
 *  Mientras trabaja, el botón dice en qué va y se puede cancelar. Si alguna foto no llega, la hoja sale con «Sin foto»
 *  y se avisa debajo del botón.
 *
 *  @param sheets    todas las hojas del informe, en orden
 *  @param style     los colores del informe del local
 *  @param fileName  el nombre del archivo, sin «.pdf»
 */
type PdfExportProps = { sheets: Sheet[]; style: SheetStyle; fileName: string }

type Phase = 'idle' | 'photos' | 'pages' | 'building' | 'done' | 'failed'

// PHASE_SPAN = «qué tramo de la barra ocupa cada paso»: las fotos y el armado van rápido, las hojas son lo que tarda
const PHASE_SPAN: Record<'photos' | 'pages' | 'building', [number, number]> = { photos: [0, 0.25], pages: [0.25, 0.95], building: [0.95, 1] }

export default function PdfExport({ sheets, style, fileName }: PdfExportProps) {
  const { t } = useTranslation()
  const [phase, setPhase] = useState<Phase>('idle')
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [missing, setMissing] = useState(0)
  const [stage, setStage] = useState<Sheet[] | null>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const stageMounted = useRef<(() => void) | null>(null)
  const abort = useRef<AbortController | null>(null)

  // El escenario ya está en la página: sigue la exportación
  useEffect(() => {
    if (!stage) return
    stageMounted.current?.()
    stageMounted.current = null
  }, [stage])

  // Si se cambia de informe a medias, se cancela
  useEffect(() => () => abort.current?.abort(), [])

  const busy = phase === 'photos' || phase === 'pages' || phase === 'building'

  const start = async () => {
    const controller = new AbortController()
    abort.current = controller
    const report = (next: Phase) => (done: number, total: number) => {
      setPhase(next)
      setProgress({ done, total })
    }
    setMissing(0)
    try {
      const ready = await inlineImages(sheets, controller.signal, report('photos'))
      setMissing(ready.missing)
      await new Promise<void>(resolve => {
        stageMounted.current = resolve
        setStage(ready.sheets)
      })
      const root = stageRef.current
      if (!root) throw new Error('stage')
      await settle(root)
      const nodes = Array.from(root.querySelectorAll<HTMLElement>('[data-pdf-sheet]'))
      const pages = await rasterize(nodes, controller.signal, report('pages'))
      setStage(null)
      report('building')(0, 1)
      const blob = await buildPdf(pages, fileName, controller.signal)
      download(blob, `${fileName}.pdf`)
      setPhase('done')
    } catch (error) {
      if (error instanceof ExportCancelled || controller.signal.aborted) setPhase('idle')
      else {
        console.error('[pdf]', error)
        setPhase('failed')
      }
    } finally {
      setStage(null)
      if (abort.current === controller) abort.current = null
    }
  }

  const span = busy ? PHASE_SPAN[phase] : [0, 0]
  const fraction = busy ? span[0] + (span[1] - span[0]) * (progress.total ? progress.done / progress.total : 0) : 0
  const busyLabel = phase === 'photos'
    ? t('shiftReports.pdf.photos', { done: progress.done, total: progress.total })
    : phase === 'pages'
      // la hoja que se está haciendo, no las ya hechas
      ? t('shiftReports.pdf.pages', { done: Math.min(progress.done + 1, progress.total), total: progress.total })
      : t('shiftReports.pdf.building')

  return (
    <div className='mt-3 flex flex-col'>
      <button
        type='button'
        onClick={() => void start()}
        disabled={busy}
        aria-busy={busy}
        className='relative flex h-10 items-center justify-center gap-2 overflow-hidden rounded-xl bg-portal-ink px-3 text-[13.5px] font-semibold text-portal-page hover:opacity-90 disabled:cursor-progress disabled:opacity-100'
      >
        {busy ? (
          <>
            <span aria-hidden='true' className='absolute inset-y-0 left-0 bg-[#29c50c]/30 transition-[width] duration-300' style={{ width: `${fraction * 100}%` }} />
            <span aria-hidden='true' className='relative h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none' />
            <span className='relative tabular-nums'>{busyLabel}</span>
          </>
        ) : (
          <>
            <svg aria-hidden='true' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
              <path d='M12 4v11M7 10l5 5 5-5M5 20h14' />
            </svg>
            {t('shiftReports.pdf.download')}
          </>
        )}
      </button>

      <p aria-live='polite' className='m-0 mt-1.5 text-[12px] leading-snug text-portal-muted empty:mt-0'>
        {busy && (
          <button type='button' onClick={() => abort.current?.abort()} className='font-semibold text-portal-ink underline underline-offset-2'>
            {t('shiftReports.pdf.cancel')}
          </button>
        )}
        {phase === 'done' && t('shiftReports.pdf.done', { count: sheets.length })}
        {phase === 'failed' && t('shiftReports.pdf.failed')}
        {(phase === 'done' || busy) && missing > 0 && <span className='block text-[#b45309] dark:text-[#f5b453]'>{t('shiftReports.pdf.missing', { count: missing })}</span>}
      </p>

      {/* El escenario: las hojas a 1000×700, fuera de la pantalla, solo mientras se crea el PDF */}
      {stage && createPortal(
        <div ref={stageRef} aria-hidden='true' inert style={{ position: 'fixed', top: 0, left: -20000, width: 1000, pointerEvents: 'none' }}>
          {stage.map(sheet => (
            <div key={sheet.key} data-pdf-sheet='' style={{ width: 1000, height: 700, overflow: 'hidden', background: '#ffffff' }}>
              <SheetView sheet={sheet} style={style} mode='landscape' zoom={1} width={1000} />
            </div>
          ))}
        </div>,
        document.body,
      )}
    </div>
  )
}
