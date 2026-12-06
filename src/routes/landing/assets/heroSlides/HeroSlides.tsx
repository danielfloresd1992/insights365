import type { CSSProperties, ReactNode } from 'react'
import type { SceneSlot } from '../../hook/useThreeScene'
import ScenePoster from '../ScenePoster'
import { AMAZONAS_NIGHT, POSTERS } from '../landing.content'

/*  LA ESCENA DEL HERO DE '/': LA SALA Y LA SEMANA
 *
 *  Antes era un carrusel de tres escenas 3D (la sala, las hojas del informe y las sucursales, 10 segundos cada una). El
 *  usuario pidió (2026-12-06) dejar solo la animación de las mesas: queda la sala, quieta en su sitio, sobre el
 *  escenario de noche con retícula de puntos (el hero va en oscuro), con su rótulo arriba y, encima, lo que le pase el controlador (la tarjeta de
 *  novedades). La escena la monta el controlador, porque su reloj lleva las novedades de la portada.
 */
type HeroSlidesProps = {
  liveScene: SceneSlot
  liveOverlay?: ReactNode
}

// CAPTION = «el rótulo de la escena»
const CAPTION = { title: 'La sala y la semana', text: 'Cada demora se enciende en su mesa y suma en las barras de la semana.' }

// STAGE_STYLE = «el escenario detrás de la escena»: una retícula de puntos sobre la superficie de noche, un poco más
// clara arriba, con su canto y una sombra larga que lo despega del fondo del hero
const STAGE_STYLE: CSSProperties = {
  backgroundImage: [
    'radial-gradient(circle at 1px 1px, rgba(245, 240, 227, 0.08) 1px, transparent 1.6px)',
    `linear-gradient(160deg, ${AMAZONAS_NIGHT.soft} 0%, ${AMAZONAS_NIGHT.surface} 55%, #211d16 100%)`,
  ].join(', '),
  backgroundSize: '22px 22px, 100% 100%',
  boxShadow: `inset 0 0 0 1px ${AMAZONAS_NIGHT.line}, inset 0 1px 0 rgba(245, 240, 227, 0.06), 0 48px 90px -50px rgba(0, 0, 0, 0.75)`,
}

// CAPTION_STYLE = «el fondo del rótulo»: la página de noche, algo transparente, con su canto
const CAPTION_STYLE: CSSProperties = { background: 'rgba(28, 25, 19, 0.82)', boxShadow: `inset 0 0 0 1px ${AMAZONAS_NIGHT.line}` }

export default function HeroSlides({ liveScene, liveOverlay = null }: HeroSlidesProps) {
  const { containerRef, ready, failed } = liveScene
  return (
    <div className='absolute inset-0'>
      {/* el escenario, corrido hacia el centro de la página (pedido del usuario): se mueve el dibujo, no la columna,
          porque una columna más ancha agranda la escena (la cámara llena el ancho) */}
      <div className='absolute inset-0 overflow-hidden rounded-[28px] lg:-translate-x-24' style={STAGE_STYLE}>
        <ScenePoster poster={POSTERS.d} ready={ready} failed={failed} />
        <div ref={containerRef} className={`absolute inset-0 ${failed ? 'invisible' : ''}`} aria-hidden='true' />

        <div className='pointer-events-none absolute left-4 top-4 max-w-[17rem] sm:left-5 sm:top-5'>
          <div className='rounded-2xl px-3.5 py-2.5 backdrop-blur-sm' style={CAPTION_STYLE}>
            <p className='text-sm font-semibold' style={{ color: AMAZONAS_NIGHT.ink }}>
              {CAPTION.title}
            </p>
            <p className='mt-0.5 hidden text-xs leading-snug sm:block' style={{ color: AMAZONAS_NIGHT.muted }}>
              {CAPTION.text}
            </p>
          </div>
        </div>
      </div>

      {liveOverlay && <div className='pointer-events-none absolute inset-0'>{liveOverlay}</div>}
    </div>
  )
}
