import type { CSSProperties } from 'react'
import { PALETTE } from '../landing.content'
import { ICON_PATHS, type WatchGroup } from './watchGroups'

/*  UNA TARJETA DE «LO QUE SE VIGILA», CON SUS ALERTAS EN VIVO (propuesta C del lienzo «Lo que vigilamos en 3D», elegida
 *  por el usuario: «Alertas en vivo sobre la mesa»)
 *
 *  Las seis con el mismo esquema (pedido del usuario): la cara en marfil con un borde fino, y el degradado de Client365
 *  (el de su cabecera, de verde lima a naranja) solo abajo, en el canto que hace de grosor; «En vivo» en verde lima
 *  claro con su punto que parpadea; y dentro, una ventana por la que pasan, una tras otra, alertas de la familia con
 *  su mesa y su hora (de ejemplo, como las de la tarjeta de novedades del hero), marcadas en óxido. Debajo, la frase
 *  del catálogo. Solo el icono lleva el color de su familia (group.tile), en relieve y con un anillo que late. Con
 *  dorso, lleva detrás la marca, para la baraja de la opción C del scroll. Los colores, las capas, la mesa inclinada y
 *  las animaciones están en el CSS de watch-card (index.css). Solo pinta.
 */

// BACK_BARS = «las tres barras de la marca, en el dorso»
const BACK_BARS = [
  { height: 16, color: PALETTE.green },
  { height: 26, color: PALETTE.ochre },
  { height: 36, color: PALETTE.clay },
]

// FEED_PLACES, FEED_AGO = «dónde y cuándo de las alertas que pasan por la ventana»: de ejemplo
const FEED_PLACES = ['Mesa 4', 'Mesa 9', 'Barra', 'Mesa 12', 'Terraza', 'Mesa 2']
const FEED_AGO = ['ahora', 'hace 1 min', 'hace 3 min', 'hace 6 min', 'ahora']
// FEED_STEPS = «las alertas que pasan por la ventana»: cuatro y la primera otra vez, para que la vuelta empalme sin salto
const FEED_STEPS = [0, 1, 2, 3, 0]

type WatchCardProps = {
  group: WatchGroup
  // index = «su puesto en la rejilla»: desfasa su ventana de alertas y su anillo respecto de las demás
  index: number
  // withBack = «lleva dorso: la tarjeta empieza boca abajo en la baraja»
  withBack: boolean
}

export default function WatchCard({ group, index, withBack }: WatchCardProps) {
  const rows = FEED_STEPS.map((step, position) => ({
    text: group.alerts[step % group.alerts.length],
    meta: `${FEED_PLACES[(index + step) % FEED_PLACES.length]} · ${FEED_AGO[position]}`,
  }))
  // Cada tarjeta, con los colores de su icono (group.tile) y su ventana de alertas y su anillo desfasados de las demás
  const slotStyle = {
    ['--tile-main' as string]: group.tile.main,
    ['--tile-light' as string]: group.tile.light,
    ['--tile-side' as string]: group.tile.side,
    ['--feed-delay' as string]: `${-index * 1.3}s`,
    ['--ring-delay' as string]: `${-index * 0.4}s`,
  } as CSSProperties

  return (
    <li className='watch-slot' style={slotStyle}>
      <div className='watch-card'>
        <span className='watch-card__edge' aria-hidden='true' />
        {withBack && (
          <span className='watch-card__back' aria-hidden='true'>
            <span className='flex h-9 items-end gap-1'>
              {BACK_BARS.map(bar => (
                <span key={bar.height} className='w-2 rounded-[3px]' style={{ height: bar.height, background: bar.color }} />
              ))}
            </span>
          </span>
        )}
        <div className='watch-card__face flex flex-col gap-4 p-5 sm:p-6'>
          <div className='flex items-center gap-3'>
            <span className='watch-card__icon' aria-hidden='true'>
              <span className='watch-card__ring' />
              <svg width='24' height='24' viewBox='0 0 24 24' fill='none' stroke='#ffffff' strokeWidth='1.9' strokeLinecap='round' strokeLinejoin='round'>
                <path d={ICON_PATHS[group.icon]} />
              </svg>
            </span>
            <h3 className='watch-card__title text-lg font-semibold leading-tight tracking-[-0.01em] text-[#2f2a1e]'>{group.name}</h3>
            <span className='watch-card__live ml-auto'>
              <span className='watch-card__dot' aria-hidden='true' />
              En vivo
            </span>
          </div>
          {/* Las alertas de ejemplo: adorno, lo que dice la tarjeta está en la frase de debajo */}
          <div className='watch-card__feed' aria-hidden='true'>
            <div className='watch-card__rows'>
              {rows.map((row, position) => (
                <div key={position} className='watch-card__row'>
                  <span className='watch-card__bar' />
                  <span className='min-w-0'>
                    <b className='block truncate text-sm font-semibold leading-tight text-[#2f2a1e]'>{row.text}</b>
                    <small className='block font-plex-mono text-[11.5px] text-[#564e40]'>{row.meta}</small>
                  </span>
                </div>
              ))}
            </div>
          </div>
          <p className='relative text-sm leading-relaxed text-[#564e40]'>{group.examples}</p>
        </div>
      </div>
    </li>
  )
}
