import { useEffect, useRef, useState, type FocusEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { PathIcon } from '@/components/PortalIcons'

/*  LA REGLA DE DÍAS DEL MURO, EN EL MÓVIL (propuesta C del lienzo «Muro móvil: cargar más alertas», elegida por el
 *  usuario). Solo pinta.
 *
 *  Una regla fina fija al borde derecho, entre la barra del portal y las pestañas de abajo, con un tramo por cada día
 *  cargado, más largo cuantas más alertas tiene. El día que está arriba de la pantalla va en verde.
 *  - Mientras se desplaza el muro (y un momento después) se ensancha y enseña los días, y una burbuja a su lado dice
 *    dónde se está: «Ayer · jueves, 26 de noviembre · 3 alertas».
 *  - También se abre al tocarla (un rato), al pasarle el ratón o al llegar a ella con el teclado.
 *  - Tocar un tramo lleva a ese día. El último tramo, punteado, trae las alertas anteriores (aunque llegan solas al
 *    acercarse al final: AlertWall); mientras llegan, gira, y cuando ya no hay más, lleva una marca.
 *
 *  @param days       los días cargados, del más nuevo al más viejo: su rótulo, el texto corto del tramo (arriba y
 *                    abajo, «Ayer» / «26») y cuántas alertas tiene
 *  @param current    el índice del día que está arriba de la pantalla
 *  @param scrolling  el muro se está desplazando
 *  @param loading    llegan las alertas anteriores
 *  @param ended      no hay alertas anteriores
 *  @param onGo       ir a un día (su índice)
 *  @param onMore     traer las alertas anteriores
 */
export type RulerDay = { key: string; label: string; top: string; bottom: string; count: number }

type DayRulerProps = {
  days: RulerDay[]
  current: number
  scrolling: boolean
  loading: boolean
  ended: boolean
  onGo: (index: number) => void
  onMore: () => void
}

// PIN_MS = «lo que se queda abierta tras tocarla»; LABEL_MIN = «el alto que necesita un tramo para llevar su texto»
const PIN_MS = 2500
const LABEL_MIN = 28
// RAIL_RESERVED = «lo que en la regla no es de los días»: el relleno y el tramo punteado de abajo
const RAIL_RESERVED = 52

const CHEVRON = 'M6 9l6 6 6-6'
const CHECK = 'M5 12l5 5L20 7'

export default function DayRuler({ days, current, scrolling, loading, ended, onGo, onMore }: DayRulerProps) {
  const { t } = useTranslation()
  const [pinned, setPinned] = useState(false)
  const pinTimer = useRef<number | undefined>(undefined)
  const rail = useRef<HTMLDivElement>(null)
  const [railHeight, setRailHeight] = useState(0)

  useEffect(() => {
    const element = rail.current
    if (!element) return
    const observer = new ResizeObserver(() => setRailHeight(element.clientHeight))
    observer.observe(element)
    return () => observer.disconnect()
  }, [])
  useEffect(() => () => window.clearTimeout(pinTimer.current), [])

  if (days.length === 0) return null

  const open = scrolling || pinned
  const index = Math.min(current, days.length - 1)
  const total = days.reduce((sum, day) => sum + day.count, 0) || 1
  const before = days.slice(0, index).reduce((sum, day) => sum + day.count, 0)
  const usable = Math.max(0, railHeight - RAIL_RESERVED)
  // La burbuja, a la altura del tramo del día de arriba
  const bubbleTop = 4 + ((before + days[index].count / 2) / total) * usable

  // Tocarla la abre un rato; el ratón, mientras esté encima
  const pinForAWhile = () => {
    setPinned(true)
    window.clearTimeout(pinTimer.current)
    pinTimer.current = window.setTimeout(() => setPinned(false), PIN_MS)
  }
  const onPointerEnter = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') setPinned(true)
  }
  const onPointerLeave = (event: PointerEvent) => {
    if (event.pointerType === 'mouse') setPinned(false)
  }
  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setPinned(false)
  }

  const moreLabel = ended ? t('wall.ruler.none') : loading ? t('wall.ruler.loading') : t('wall.ruler.more')

  return (
    <nav
      aria-label={t('wall.ruler.label')}
      onPointerDown={pinForAWhile}
      onPointerEnter={onPointerEnter}
      onPointerLeave={onPointerLeave}
      onFocus={() => setPinned(true)}
      onBlur={onBlur}
      /* Abajo deja sitio a las pestañas del panel (64) y, encima de ellas, a la campana flotante (components/Inbox) */
      className='fixed bottom-[calc(158px+env(safe-area-inset-bottom))] right-1.5 top-[76px] z-20 flex w-12 justify-end'
    >
      {scrolling && (
        <p
          aria-hidden='true'
          className='pointer-events-none absolute right-[52px] m-0 -translate-y-1/2 whitespace-nowrap rounded-xl bg-portal-ink px-3 py-2 text-[13px] font-semibold text-portal-page shadow-[0_10px_26px_rgb(0_0_0/0.3)] transition-[top] duration-150 motion-reduce:transition-none'
          style={{ top: bubbleTop }}
        >
          {days[index].label} · {t('wall.alertCount', { count: days[index].count })}
        </p>
      )}
      <div
        ref={rail}
        className={`flex h-full flex-col gap-[3px] rounded-full bg-portal-surface/90 p-1 ring-1 ring-inset ring-portal-line backdrop-blur-[10px] transition-[width,box-shadow] duration-200 motion-reduce:transition-none ${
          open ? 'w-11 shadow-[0_10px_26px_rgb(0_0_0/0.28)]' : 'w-2.5'
        }`}
      >
        {days.map((day, position) => {
          const on = position === index
          const roomy = usable * (day.count / total) >= LABEL_MIN
          return (
            <button
              key={day.key}
              type='button'
              onClick={() => onGo(position)}
              aria-label={t('wall.ruler.go', { day: day.label, count: day.count })}
              aria-current={on ? 'true' : undefined}
              className={`flex min-h-1 flex-col items-center justify-center overflow-hidden rounded-full text-[10.5px] font-bold leading-[1.1] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-portal-ink ${
                on ? 'bg-[#29c50c] text-[#0d2a06]' : open ? 'bg-portal-ctl text-portal-ink' : 'bg-portal-ring'
              }`}
              style={{ flexGrow: day.count, flexBasis: 0 }}
            >
              {open && roomy && (
                <>
                  <span className='text-[9.5px] font-semibold opacity-80'>{day.top}</span>
                  <span>{day.bottom}</span>
                </>
              )}
            </button>
          )
        })}
        <button
          type='button'
          onClick={onMore}
          disabled={loading || ended}
          aria-label={moreLabel}
          title={moreLabel}
          className='grid h-10 shrink-0 place-items-center rounded-full border-[1.5px] border-dashed border-portal-ring text-portal-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-portal-ink'
        >
          {open &&
            (loading ? (
              <span aria-hidden='true' className='h-3.5 w-3.5 animate-spin rounded-full border-2 border-portal-line border-t-[#29c50c] motion-reduce:animate-none' />
            ) : (
              <PathIcon d={ended ? CHECK : CHEVRON} size={14} strokeWidth={2.6} className={ended ? 'text-[#29c50c]' : ''} />
            ))}
        </button>
      </div>
    </nav>
  )
}
