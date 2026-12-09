import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useThreeScene } from '../../hook/useThreeScene'
import WatchList from '../rootSections/WatchList'
import { ICON_PATHS, WATCH_GROUPS } from '../rootSections/watchGroups'
import { ScrollPosition } from './salaKit'
import { SALA_LOOK as look } from './salaLooks'
import { createSalaScene } from './salaScene'

/*  «LO QUE VIGILAMOS» EN LA SALA, EN 3D (la sección que sigue al hero en '/', en escritorio; elegida por el usuario
 *  entre tres variantes —«la A, pero con gráficos más realistas»— y hecha componente aparte)
 *
 *  La sección mide varias pantallas y lo de dentro se queda fijo mientras se baja: cada tramo trae una familia de
 *  alertas. A la izquierda, las seis familias (se puede saltar a cualquiera) y la que toca, con su frase del catálogo
 *  y sus alertas pasando; a la derecha, el restaurante en 3D (salaScene) con la marca de vigilancia de esa familia
 *  encendida, bajo una capa de monitor: en vivo, la cámara y la hora.
 *  RootSections solo la monta en escritorio y con movimiento; si aun así no hay WebGL, enseña las tarjetas (WatchList).
 *  Los colores, de la sección y de la sala, son los de la noche que sigue al hero (salaLooks).
 */

// SCREENS = «cuántas pantallas mide la sección»: una para entrar y algo más de media por familia
const SCREENS = 4.4

// FEED_PLACES, FEED_AGO, FEED_STEPS = «dónde y cuándo de las alertas que pasan» (de ejemplo, como en las tarjetas)
const FEED_PLACES = ['Mesa 4', 'Mesa 9', 'Barra', 'Mesa 12', 'Terraza', 'Mesa 2']
const FEED_AGO = ['ahora', 'hace 1 min', 'hace 3 min', 'hace 6 min', 'ahora']
const FEED_STEPS = [0, 1, 2, 3, 0]

/** La hora del monitor, que corre segundo a segundo. Aparte, para que solo se redibuje ella. */
function LiveClock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return <>{now.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}</>
}

export default function SalaVigilada() {
  const sectionRef = useRef<HTMLElement>(null)
  // position = «la familia que toca según el scroll, con decimales»: la escena la pregunta en cada fotograma
  const [position] = useState(() => new ScrollPosition())
  const factory = useMemo(() => createSalaScene(position.read, look.scene), [position])
  const { containerRef, failed, ready } = useThreeScene(factory, false)
  // active = «la familia que se enseña a la izquierda»: la más cercana a position
  const [active, setActive] = useState(0)

  // Al bajar (o al cambiar de tamaño) se calcula qué parte de la sección se ha recorrido
  useEffect(() => {
    let frame = 0
    const measure = () => {
      frame = 0
      const section = sectionRef.current
      if (!section) return
      const box = section.getBoundingClientRect()
      const span = box.height - window.innerHeight
      const progress = span > 0 ? Math.min(1, Math.max(0, -box.top / span)) : 0
      const where = progress * (WATCH_GROUPS.length - 1)
      position.set(where)
      setActive(Math.round(where))
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [position])

  // goTo = «baja (o sube) hasta el tramo de esa familia»
  const goTo = (index: number) => {
    const section = sectionRef.current
    if (!section) return
    const top = section.getBoundingClientRect().top + window.scrollY
    const span = section.offsetHeight - window.innerHeight
    window.scrollTo({ top: top + (index / (WATCH_GROUPS.length - 1)) * span, behavior: 'smooth' })
  }

  if (failed) return <WatchList variant='a' />

  const group = WATCH_GROUPS[active]
  const rows = FEED_STEPS.map((step, row) => ({
    text: group.alerts[step % group.alerts.length],
    meta: `${FEED_PLACES[(active + step) % FEED_PLACES.length]} · ${FEED_AGO[row]}`,
  }))

  // Las tintas de la sección, en variables para las clases de abajo
  const sectionStyle = {
    ...look.section,
    height: `${SCREENS * 100}svh`,
    '--sala-ink': look.vars.ink,
    '--sala-muted': look.vars.muted,
    '--sala-kicker': look.vars.kicker,
    '--sala-focus': look.vars.focus,
    '--sala-hover': look.vars.hover,
  } as CSSProperties

  return (
    <section ref={sectionRef} id='que-se-vigila' aria-labelledby='watch-title' className='relative' style={sectionStyle}>
      <div className='sticky top-0 flex h-svh items-center overflow-hidden'>
        <div className='mx-auto grid w-full max-w-[1288px] items-center gap-10 px-6 lg:grid-cols-12'>
          <div className='lg:col-span-5'>
            <p className='text-sm font-semibold text-[var(--sala-kicker)]'>Lo que vigilamos</p>
            <h2 id='watch-title' className='sr-only'>
              Lo que se vigila
            </h2>

            {/* Las seis familias: la que toca, marcada; cualquiera lleva a su tramo */}
            <ol className='mt-5 grid grid-cols-3 gap-2'>
              {WATCH_GROUPS.map((entry, index) => {
                const on = index === active
                return (
                  <li key={entry.id}>
                    <button
                      type='button'
                      onClick={() => goTo(index)}
                      aria-current={on ? 'step' : undefined}
                      style={on ? look.chipOn(entry.tile) : undefined}
                      className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[13px] font-semibold leading-tight transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--sala-focus)] ${
                        on ? '' : 'border-transparent bg-transparent text-[var(--sala-muted)] hover:bg-[var(--sala-hover)]'
                      }`}
                    >
                      <span
                        aria-hidden='true'
                        className='grid h-7 w-7 flex-none place-items-center rounded-lg'
                        style={{ background: `linear-gradient(145deg, ${entry.tile.light}, ${entry.tile.main})`, boxShadow: `0 3px 0 ${entry.tile.side}` }}
                      >
                        <svg width='15' height='15' viewBox='0 0 24 24' fill='none' stroke='#ffffff' strokeWidth='2' strokeLinecap='round' strokeLinejoin='round'>
                          <path d={ICON_PATHS[entry.icon]} />
                        </svg>
                      </span>
                      {entry.name}
                    </button>
                  </li>
                )
              })}
            </ol>

            {/* La familia que toca: su nombre, su frase y sus alertas pasando */}
            <div key={group.id} className='watch-stage-detail mt-8'>
              <p className='font-plex-mono text-xs font-medium tabular-nums text-[var(--sala-muted)]'>
                {String(active + 1).padStart(2, '0')} / {String(WATCH_GROUPS.length).padStart(2, '0')}
              </p>
              <h3 className='mt-1 text-[clamp(1.8rem,3vw,2.6rem)] font-semibold leading-[1.05] tracking-[-0.03em] text-[var(--sala-ink)]'>{group.name}</h3>
              <p className='mt-3 max-w-[30rem] text-[1.02rem] leading-relaxed text-[var(--sala-muted)]'>{group.examples}</p>
              <div
                className='watch-card__feed mt-6 max-w-[26rem]'
                style={{ '--watch-ivory-deep': look.feedRow, '--watch-rust': look.feedBar(group.tile) } as CSSProperties}
                aria-hidden='true'
              >
                <div className='watch-card__rows'>
                  {rows.map((row, index) => (
                    <div key={index} className='watch-card__row'>
                      <span className='watch-card__bar' />
                      <span className='min-w-0'>
                        <b className='block truncate text-sm font-semibold leading-tight text-[var(--sala-ink)]'>{row.text}</b>
                        <small className='block font-plex-mono text-[11.5px] text-[var(--sala-muted)]'>{row.meta}</small>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* La sala en 3D, bajo una capa de monitor */}
          <div className='relative h-[min(78svh,720px)] lg:col-span-7'>
            <div className='absolute inset-0 overflow-hidden rounded-[28px]' style={look.stage}>
              {/* La luz de la familia que toca, detrás de la sala: cambia de color con una transición */}
              <div
                className='pointer-events-none absolute inset-0 transition-[background-color] duration-700'
                style={{ backgroundColor: group.tile.main, opacity: look.glow.opacity, maskImage: look.glow.mask, WebkitMaskImage: look.glow.mask }}
                aria-hidden='true'
              />
              <div ref={containerRef} className={`absolute inset-0 transition-opacity duration-700 ${ready ? 'opacity-100' : 'opacity-0'}`} aria-hidden='true' />
              <div className='pointer-events-none absolute inset-0' style={look.vignette} aria-hidden='true' />
              <div className='pointer-events-none absolute inset-x-4 top-4 flex items-center justify-between font-plex-mono text-[11.5px] font-medium tracking-wide' aria-hidden='true'>
                <span className='flex items-center gap-2 rounded-full px-3 py-1.5 backdrop-blur-sm' style={look.hud}>
                  <span className='h-2 w-2 animate-pulse rounded-full bg-[#e04545]' />
                  EN VIVO · Sala principal
                </span>
                <span className='rounded-full px-3 py-1.5 tabular-nums backdrop-blur-sm' style={look.hud}>
                  CAM {String(active + 1).padStart(2, '0')} · <LiveClock />
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
