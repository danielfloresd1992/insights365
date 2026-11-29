import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react'
import { DESKTOP } from '@/libs/device'
import type { Arrow, Block, CoverData, MetricKpi, MetricRow, Sheet, SheetImage, SheetStyle, SummaryLine, SummarySection } from './sheetModel'

/*  UNA HOJA DEL INFORME, COMO EN REPORTES365. Solo pinta.
 *
 *  Dos formas de la misma hoja:
 *  - 'landscape': la hoja del PDF, 1000×700 (app/components/layaut/LayautPage.tsx de reportes365): el título arriba,
 *    la caja del 85 %×75 % con el borde y el fondo del local, y el pie con el icono de Amazonas 365 y el logo de
 *    Jarvis. Se encoge con `zoom` para caber en la columna. Lo de dentro de la caja se ajusta solo (FitBox): si no
 *    cabe (un resumen con muchos gerentes, una tabla larga), se encoge entero en vez de cortarse como en el PDF.
 *  - 'portrait': la misma hoja a lo alto para el teléfono, con la misma identidad (hoja, título, caja con borde y
 *    pie con los logos), pero con el contenido apilado para leerse sin hacer zoom.
 *  Las fotos van siempre al tamaño que tienen en el PDF y se encogen enteras: así la flecha roja, que reportes365
 *  guarda en píxeles respecto de la foto, sigue apuntando al mismo sitio.
 *  La portada es la excepción: no copia la del PDF, sino la propuesta B del lienzo «Portada de los reportes por
 *  turno» (la imagen de portada del local arriba y una banda oscura con el local, la fecha y el turno: CoverLandscape
 *  y CoverPortrait, más abajo).
 */

type SheetViewProps = { sheet: Sheet; style: SheetStyle; mode: 'landscape' | 'portrait'; zoom: number; width: number }

const FONT = "Inter, 'Noto Sans', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', sans-serif"
const ICON = '/brand/reporte/icono-amazonas365.png'
const JARVIS = '/brand/reporte/jarvis.png'
const WORDMARK = '/brand/amazonas365-logo.png'
const ARROW = '/brand/reporte/flecha.png'
// INNER = «el ancho útil de la caja en el PDF»: 850 menos el borde (5+5) y el relleno (8+8)
const INNER = 824
// INNER_HEIGHT = «el alto útil de la caja»: 525 (el 75 % de 700) menos el borde y el relleno. NOVELTY_PHOTO = «la foto
// de una novedad de una sola foto»: el 80 % de ese alto (pedido del usuario) y el ancho del PDF. NOVELTY_PDF = «esa
// misma foto en el PDF de reportes365», 800 × 300: es sobre ella donde el operador colocó la flecha, y desde ella se
// recoloca (Photo, origin). Con varias fotos se quedan al tamaño del PDF: a lo alto, cada una casi cuadrada, una
// captura apaisada se recortaría tanto por los lados que lo que señala la flecha podría quedar fuera
const INNER_HEIGHT = 499
const NOVELTY_PHOTO = { width: 800, height: Math.round(INNER_HEIGHT * 0.8) }
const NOVELTY_PDF = { width: 800, height: 300 }
// Los tonos de lo que pasa del límite (ámbar) y de lo que está bien (verde), legibles sobre blanco
const WARN = '#b45309'
const WARN_BG = '#fef3c7'
const OK = '#15803d'

export default function SheetView({ sheet, style, mode, zoom, width }: SheetViewProps) {
  if (sheet.cover) return mode === 'landscape' ? <CoverLandscape cover={sheet.cover} style={style} zoom={zoom} /> : <CoverPortrait cover={sheet.cover} style={style} />
  if (mode === 'landscape') {
    return (
      <div style={{ zoom, width: 1000, height: 700, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'space-evenly', background: style.page, fontFamily: FONT, color: '#1f2937', overflow: 'hidden' }}>
        {sheet.title !== null && <div style={{ minHeight: 28, fontSize: '1.2rem', fontWeight: 700, textAlign: 'center' }}>{sheet.title}</div>}
        <div style={{ width: '85%', height: '75%', boxSizing: 'border-box', border: `5px solid ${style.border}`, background: style.bg, padding: 8, display: 'flex', overflow: 'hidden' }}>
          <FitBox fill={sheet.blocks.some(block => block.type === 'metrics' || block.type === 'summary' || (block.type === 'novelty' && !block.side && block.images.length === 1))}>{sheet.blocks.map((block, index) => <BlockLandscape key={index} block={block} style={style} />)}</FitBox>
        </div>
        <Footer size='landscape' />
      </div>
    )
  }
  // A lo alto: lo que cabe en la columna, menos el borde y el relleno de la caja
  const inner = Math.max(200, width - 20 - 8 - 20)
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', alignItems: 'center', background: style.page, fontFamily: FONT, color: '#1f2937' }}>
      {sheet.title !== null && <div style={{ padding: '14px 12px 10px', fontSize: 16, fontWeight: 700, textAlign: 'center' }}>{sheet.title || ' '}</div>}
      <div style={{ width: 'calc(100% - 20px)', boxSizing: 'border-box', border: `4px solid ${style.border}`, background: style.bg, padding: 10, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {sheet.blocks.map((block, index) => <BlockPortrait key={index} block={block} style={style} inner={inner} />)}
      </div>
      <Footer size='portrait' />
    </div>
  )
}

// FitBox = «lo de dentro de la caja, encogido entero si no cabe»: mide el alto que pide y, si pasa del de la caja,
// lo escala (y lo ensancha en proporción para que siga ocupando todo el ancho). Con fill, lo de dentro ocupa al menos
// todo el alto de la caja (las métricas reparten ese alto entre sus filas; la novedad de una foto empieza arriba) en
// vez de quedar centrado.
// La escala NO se saca del alto que tiene lo de dentro ahora (ya ensanchado por la escala anterior): así dependía de sí
// misma (más ancho, las líneas y las etiquetas se acomodan de otra forma y el alto salta) y en algunos resúmenes
// saltaba entre dos valores sin parar, un parpadeo infinito. Se busca en cada medida, antes de pintar: la más grande con
// la que lo de dentro, ensanchado a esa escala, cabe (fitScale). Depende solo de lo de dentro y de la caja, así que una
// medida nueva da la misma y no hay bucle
function FitBox({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(1)

  useLayoutEffect(() => {
    const measure = () => {
      const box = outer.current
      const content = inner.current
      if (!box || !content) return
      const next = fitScale(content, box.clientHeight)
      if (next !== null) setScale(previous => (Math.abs(previous - next) > 0.005 ? next : previous))
    }
    measure()
    const observer = new ResizeObserver(measure)
    if (outer.current) observer.observe(outer.current)
    if (inner.current) observer.observe(inner.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={outer} style={{ position: 'relative', flex: 1, minWidth: 0, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <div ref={inner} style={{ flex: 'none', width: `${100 / scale}%`, minHeight: fill ? '100%' : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, transform: scale < 1 ? `scale(${scale})` : undefined, transformOrigin: 'center' }}>
        {children}
      </div>
    </div>
  )
}

// FIT_STEPS = «cuántas veces se parte el intervalo al buscar la escala»: con 7, el error queda por debajo del 0,5 %
const FIT_STEPS = 7

// fitScale = «la escala más grande (hasta 1) con la que lo de dentro, ensanchado a 100/escala %, cabe en `room` de
// alto», o null si aún no mide nada. A escala room/alto-a-todo-el-ancho cabe seguro (ensanchado solo puede quedar igual
// o más bajo); desde ahí se busca por bisección hacia 1. Prueba anchos de verdad y los lee al momento, todo antes de
// pintar, y deja el ancho como estaba
function fitScale(content: HTMLElement, room: number): number | null {
  const widened = content.style.width
  const heightAt = (scale: number) => {
    content.style.width = `${100 / scale}%`
    return content.scrollHeight
  }
  const natural = heightAt(1)
  let best = 1
  if (natural > room) {
    let low = room / natural
    let high = 1
    for (let step = 0; step < FIT_STEPS; step++) {
      const middle = (low + high) / 2
      if (middle * heightAt(middle) <= room) low = middle
      else high = middle
    }
    best = low
  }
  content.style.width = widened
  return natural === 0 ? null : best
}

function Footer({ size }: { size: 'landscape' | 'portrait' }) {
  const landscape = size === 'landscape'
  return (
    <div style={{ width: '100%', height: landscape ? 50 : 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between', overflow: 'hidden' }}>
      <img src={ICON} alt='Amazonas 365' style={{ width: landscape ? 100 : 76, height: landscape ? 100 : 76, objectFit: 'contain' }} />
      <img src={JARVIS} alt='Jarvis' style={{ width: landscape ? 50 : 26, height: landscape ? 50 : 26, objectFit: 'contain', marginRight: landscape ? 28 : 14 }} />
    </div>
  )
}

// ── La portada (propuesta B del lienzo «Portada de los reportes por turno», elegida por el usuario) ──
//
// Arriba, a todo lo ancho, la imagen de portada del local (config_report.urlImgFront), como en el PDF, sin los
// degradados que la oscurecían, con la píldora «Reporte de novedades». Debajo, una banda oscura que empieza con una
// raya del color del local (style.border): el local y su franquicia, la fecha en palabras y el turno con su icono. Al
// pie, el logo de Amazonas 365, la fecha como la escribe el PDF y el de Jarvis.
// A lo ancho, la hoja de 1000×700 con la banda en tres columnas; a lo alto (el teléfono), una tarjeta con la imagen
// en 4:3 y la banda debajo, con el turno y la franquicia en dos fichas.

const BAND = '#14120e'
const BAND_FOOT = '#100e0b'
const BAND_LINE = '#2f2a21'
const BAND_INK = '#f5f0e3'
const BAND_MUTED = '#a79e8a'
const BAND_SOFT = '#c8bfa9'
const MONO = "'IBM Plex Mono', ui-monospace, monospace"
const DOC_ICON = 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h5'
const SUN_ICON = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4'
const MOON_ICON = 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'
const CLOCK_ICON = 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z'
const STORE_ICON = 'M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6'

// shiftLook = «el icono y los colores del turno»: ámbar con sol de día, azul con luna de noche, reloj en el diario
function shiftLook(cover: CoverData) {
  if (cover.shiftKey === 'night') return { icon: MOON_ICON, background: '#2a3557', color: '#b9c9f6' }
  return { icon: cover.shiftKey === 'day' ? SUN_ICON : CLOCK_ICON, background: '#4a3b12', color: '#f3c75a' }
}

const capitalized = (value: string) => value.charAt(0).toUpperCase() + value.slice(1)

function Glyph({ d, size, strokeWidth = 2 }: { d: string; size: number; strokeWidth?: number }) {
  return (
    <svg aria-hidden='true' width={size} height={size} viewBox='0 0 24 24' fill='none' stroke='currentColor' strokeWidth={strokeWidth} strokeLinecap='round' strokeLinejoin='round'>
      <path d={d} />
    </svg>
  )
}

// ReportPill = «la píldora "Reporte de novedades" sobre la imagen»
function ReportPill({ big }: { big: boolean }) {
  return (
    <span style={{ position: 'absolute', left: big ? 24 : 12, top: big ? 22 : 12, display: 'inline-flex', alignItems: 'center', gap: big ? 8 : 6, height: big ? 34 : 28, padding: big ? '0 14px' : '0 11px', borderRadius: 99, background: BAND, color: BAND_INK, fontSize: big ? 13.5 : 11.5, fontWeight: 700, letterSpacing: '0.03em' }}>
      <Glyph d={DOC_ICON} size={big ? 15 : 13} strokeWidth={2.2} />
      Reporte de novedades
    </span>
  )
}

// Wordmark = «el logo de Amazonas 365 sobre una ficha blanca»: la imagen trae mucho margen y se recorta a las letras
function Wordmark({ width }: { width: number }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', padding: '6px 12px', borderRadius: 8, background: '#ffffff' }}>
      <span style={{ display: 'block', width, aspectRatio: '2310 / 322', overflow: 'hidden' }}>
        {/* maxWidth none: el reset de Tailwind topa las imágenes al 100 % y deshacía el recorte */}
        <img src={WORDMARK} alt='Amazonas 365' style={{ display: 'block', width: '155.8%', maxWidth: 'none', margin: '-28.2% 0 0 -27.9%' }} />
      </span>
    </span>
  )
}

const bandLabel: CSSProperties = { fontSize: 12, fontWeight: 600, letterSpacing: '0.14em', color: BAND_MUTED }

function CoverLandscape({ cover, style, zoom }: { cover: CoverData; style: SheetStyle; zoom: number }) {
  const when = cover.when
  const shift = shiftLook(cover)
  return (
    <div style={{ zoom, width: 1000, height: 700, boxSizing: 'border-box', display: 'flex', flexDirection: 'column', overflow: 'hidden', background: BAND, fontFamily: FONT }}>
      <div style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden', background: '#ffffff' }}>
        <CoverImage src={cover.image} />
        <ReportPill big />
      </div>
      <div style={{ flex: 'none', display: 'grid', gridTemplateColumns: 'minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1fr)', borderTop: `6px solid ${style.border}`, color: BAND_INK }}>
        <div style={{ display: 'flex', minWidth: 0, flexDirection: 'column', justifyContent: 'center', gap: 6, padding: '24px 32px' }}>
          <span style={bandLabel}>LOCAL</span>
          <span style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.05, overflowWrap: 'anywhere' }}>{cover.name}</span>
          {cover.franchise && <span style={{ fontSize: 15, color: BAND_SOFT }}>{cover.franchise}</span>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '24px 28px', borderLeft: `1px solid ${BAND_LINE}` }}>
          {when ? (
            <>
              <span style={{ fontSize: 72, fontWeight: 800, lineHeight: 0.9, letterSpacing: '-0.04em' }}>{when.day}</span>
              <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <span style={bandLabel}>FECHA</span>
                <b style={{ fontSize: 17 }}>{when.weekday}</b>
                <span style={{ fontSize: 15, color: BAND_SOFT }}>{when.month} {when.year}</span>
              </span>
            </>
          ) : (
            <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span style={bandLabel}>FECHA</span>
              <b style={{ fontSize: 22 }}>{cover.date}</b>
            </span>
          )}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '24px 28px', borderLeft: `1px solid ${BAND_LINE}` }}>
          <span style={{ display: 'grid', placeItems: 'center', width: 60, height: 60, flex: 'none', borderRadius: 18, background: shift.background, color: shift.color }}>
            <Glyph d={shift.icon} size={30} />
          </span>
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={bandLabel}>TURNO</span>
            <b style={{ fontSize: 22 }}>{capitalized(cover.shift)}</b>
          </span>
        </div>
        <div style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'center', gap: 14, padding: '12px 32px', borderTop: `1px solid ${BAND_LINE}`, background: BAND_FOOT }}>
          <Wordmark width={132} />
          <span style={{ marginLeft: 'auto', fontFamily: MONO, fontSize: 12.5, color: BAND_MUTED }}>{cover.date}</span>
          <img src={JARVIS} alt='Jarvis' style={{ width: 28, height: 28, objectFit: 'contain', filter: 'invert(1) brightness(1.4)', opacity: 0.85 }} />
        </div>
      </div>
    </div>
  )
}

// BandChip = «una ficha de la banda en el teléfono»: el icono en su cuadro, el rótulo y el valor
function BandChip({ icon, background, color, label, value }: { icon: string; background: string; color: string; label: string; value: string }) {
  return (
    <span style={{ display: 'flex', minWidth: 0, alignItems: 'center', gap: 10, padding: '10px 12px', borderRadius: 12, background: '#24211b' }}>
      <span style={{ display: 'grid', placeItems: 'center', width: 32, height: 32, flex: 'none', borderRadius: 10, background, color }}>
        <Glyph d={icon} size={17} strokeWidth={2.2} />
      </span>
      <span style={{ display: 'flex', minWidth: 0, flexDirection: 'column' }}>
        <span style={{ fontSize: 11, color: BAND_MUTED }}>{label}</span>
        <b style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{value}</b>
      </span>
    </span>
  )
}

function CoverPortrait({ cover, style }: { cover: CoverData; style: SheetStyle }) {
  const when = cover.when
  const shift = shiftLook(cover)
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', overflow: 'hidden', borderRadius: 18, background: BAND, fontFamily: FONT, color: BAND_INK }}>
      <div style={{ position: 'relative', aspectRatio: '4 / 3', overflow: 'hidden', background: '#ffffff' }}>
        <CoverImage src={cover.image} />
        <ReportPill big={false} />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '18px 18px 16px', borderTop: `5px solid ${style.border}` }}>
        <span style={{ fontFamily: MONO, fontSize: 12.5, fontWeight: 600, letterSpacing: '0.08em', color: BAND_SOFT }}>
          {when ? `${when.weekdayShort} · ${when.day} ${when.monthShort} ${when.year}` : cover.date}
        </span>
        <span style={{ fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em', lineHeight: 1.1, overflowWrap: 'anywhere' }}>{cover.name}</span>
        <div style={{ display: 'grid', gridTemplateColumns: cover.franchise ? 'repeat(2, minmax(0, 1fr))' : 'minmax(0, 1fr)', gap: 8 }}>
          <BandChip icon={shift.icon} background={shift.background} color={shift.color} label='Turno' value={capitalized(cover.shift)} />
          {cover.franchise && <BandChip icon={STORE_ICON} background={BAND_LINE} color='#e6dcc6' label='Franquicia' value={cover.franchise} />}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, paddingTop: 12, borderTop: `1px solid ${BAND_LINE}` }}>
          <Wordmark width={104} />
          <img src={JARVIS} alt='Jarvis' style={{ marginLeft: 'auto', width: 24, height: 24, objectFit: 'contain', filter: 'invert(1) brightness(1.4)', opacity: 0.85 }} />
        </div>
      </div>
    </div>
  )
}

// CoverImage = «la imagen de portada del local, entera»: sea un logo ancho o una foto, se ve completa (contain) sobre el
// blanco del hueco, sin recortarla por los lados en el teléfono. (Rellenar el hueco con la misma imagen difuminada
// dejaba un halo detrás de los logos con fondo transparente.) Sin imagen, un fondo oscuro
function CoverImage({ src }: { src: string | null }) {
  return src
    ? <img src={src} alt='' style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
    : <div aria-hidden='true' style={{ position: 'absolute', inset: 0, background: 'linear-gradient(160deg, #3b3a36 0%, #24231f 55%, #151411 100%)' }} />
}

// ── Las fotos, con su rótulo y su flecha (image_for_page/image.jsx) ──

// Size = «un ancho y un alto, en píxeles de la hoja»
type Size = { width: number; height: number }

// Photo = «una foto de la hoja». Con origin (la caja de la foto en el PDF de reportes365, si aquí se pinta más grande),
// la flecha no se pone donde diga el PDF respecto de esta caja, sino que se lleva al mismo punto de la foto: hace falta
// saber cuánto mide la foto de verdad, así que esa flecha sale cuando la foto carga
function Photo({ image, style, width, height, scale = 1, fit = 'cover', origin }: { image: SheetImage; style: SheetStyle; width: number | string; height: number; scale?: number; fit?: 'cover' | 'contain'; origin?: Size }) {
  // natural = «lo que mide la foto de verdad», al cargar
  const [natural, setNatural] = useState<Size | null>(null)
  const moved = Boolean(origin && fit === 'cover' && typeof width === 'number' && (origin.width !== width || origin.height !== height))
  const box: CSSProperties = { position: 'relative', overflow: 'hidden', width, height, flex: '0 0 auto', background: fit === 'contain' ? '#f4f4f4' : '#bdbdbd' }
  const loaded = (event: SyntheticEvent<HTMLImageElement>) => {
    const { naturalWidth, naturalHeight } = event.currentTarget
    if (naturalWidth && naturalHeight) setNatural(previous => (previous?.width === naturalWidth && previous.height === naturalHeight ? previous : { width: naturalWidth, height: naturalHeight }))
  }
  return (
    <div style={scale === 1 ? box : { ...box, zoom: scale }}>
      {image.src
        ? <img src={image.src} alt={image.caption ?? ''} loading={DESKTOP ? 'eager' : 'lazy'} onLoad={moved ? loaded : undefined} style={{ display: 'block', width: '100%', height: '100%', objectFit: fit }} />
        : <div style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', color: '#6b6b6b', fontSize: 14, fontWeight: 600 }}>Sin foto</div>}
      {image.src && image.arrow && !moved && <ArrowMark arrow={image.arrow} />}
      {image.src && image.arrow && moved && origin && natural && <ArrowAt arrow={image.arrow} from={origin} to={{ width: width as number, height }} natural={natural} />}
      {image.caption && (
        <div style={{ position: 'absolute', bottom: 0, minWidth: 100, padding: '.2rem .5rem', boxSizing: 'border-box', background: style.boxBg, border: `2px solid ${style.boxBorder}`, color: style.boxText, fontWeight: 600, textAlign: 'center', fontSize: 15 }}>
          {image.caption}
        </div>
      )}
    </div>
  )
}

// ArrowMark = «la flecha de reportes365» (hook/draggable_element.jsx): 65 px, subida 150 px y corrida un 10 % desde
// debajo de la foto, más el desplazamiento y el giro que guardó el operador
function ArrowMark({ arrow }: { arrow: Arrow }) {
  return (
    <div aria-hidden='true' style={{ position: 'relative', width: 65, top: -150, left: '10%', transform: `translate(${arrow.x}px, ${arrow.y}px)`, pointerEvents: 'none' }}>
      <img src={ARROW} alt='' style={{ display: 'block', width: '100%', filter: 'drop-shadow(2px 0px 10px white)', transform: `rotate(${arrow.rotate}deg)` }} />
    </div>
  )
}

// ARROW_SIZE = «lo que mide la flecha en la hoja» (flecha.png es cuadrada: 100 × 100, pintada a 65)
const ARROW_SIZE = 65

// coverBox = «cómo queda una foto de `natural` dentro de una caja de `box` con object-fit: cover»: su tamaño pintado y
// lo que se recorta a cada lado
function coverBox(box: Size, natural: Size) {
  const zoom = Math.max(box.width / natural.width, box.height / natural.height)
  const width = natural.width * zoom
  const height = natural.height * zoom
  return { width, height, left: (width - box.width) / 2, top: (height - box.height) / 2 }
}

// ArrowAt = «la flecha del PDF, llevada a una caja de otro tamaño»: su centro en la caja del PDF (from), donde la pone
// ArrowMark, se pasa a un punto de la foto y ese punto se busca en esta caja (to). Mide y gira lo mismo
function ArrowAt({ arrow, from, to, natural }: { arrow: Arrow; from: Size; to: Size; natural: Size }) {
  const before = coverBox(from, natural)
  const after = coverBox(to, natural)
  const x = ((from.width * 0.1 + arrow.x + ARROW_SIZE / 2 + before.left) / before.width) * after.width - after.left
  const y = ((from.height - 150 + arrow.y + ARROW_SIZE / 2 + before.top) / before.height) * after.height - after.top
  return (
    <div aria-hidden='true' style={{ position: 'absolute', left: x - ARROW_SIZE / 2, top: y - ARROW_SIZE / 2, width: ARROW_SIZE, pointerEvents: 'none' }}>
      <img src={ARROW} alt='' style={{ display: 'block', width: '100%', filter: 'drop-shadow(2px 0px 10px white)', transform: `rotate(${arrow.rotate}deg)` }} />
    </div>
  )
}

// pxOf = «el ancho en píxeles de una foto en el PDF» (un % del ancho útil de la caja)
const pxOf = (width: string) => (width.endsWith('%') ? (parseFloat(width) / 100) * INNER : parseFloat(width) || INNER)

// Photos en el teléfono: cada foto a su tamaño del PDF, encogida para caber
function PhotosPortrait({ images, style, width, height, inner, columns = 1, fit }: { images: SheetImage[]; style: SheetStyle; width: string; height: number; inner: number; columns?: number; fit?: 'cover' | 'contain' }) {
  const real = pxOf(width)
  const scale = Math.min(1, (inner - (columns - 1) * 8) / columns / real)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, gap: 8, justifyItems: 'center' }}>
      {images.map((item, index) => <Photo key={index} image={item} style={style} width={real} height={height} scale={scale} fit={fit} />)}
    </div>
  )
}

// ── Las piezas de dentro de la caja ──

const outline = (tone: 'light' | 'dark'): CSSProperties => (tone === 'light'
  ? { color: '#ffffff', textShadow: '-1px -1px 0 #000, 1px -1px 0 #000, -1px 1px 0 #000, 1px 1px 0 #000' }
  : { color: '#000000', textShadow: '-1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff' })

// Table = «una tabla de tiempos», con las filas alternadas para seguirlas a lo ancho
function Table({ header, rows, style, size }: { header: string[]; rows: string[][]; style: SheetStyle; size: 'landscape' | 'portrait' }) {
  const cell: CSSProperties = { padding: size === 'landscape' ? '6px 10px' : '6px 8px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }
  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', background: '#ffffff', fontSize: size === 'landscape' ? 14 : 13 }}>
        <thead>
          <tr>{header.map((name, index) => <th key={index} scope='col' style={{ ...cell, background: style.boxBg === '#ffffff' ? '#e5e7eb' : style.boxBg, color: style.boxText, fontWeight: 700, borderBottom: '2px solid rgba(0,0,0,0.25)' }}>{name}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} style={{ background: index % 2 ? '#f6f7f8' : '#ffffff' }}>
              {row.map((value, column) => <td key={column} style={{ ...cell, fontWeight: column === row.length - 1 ? 800 : 600, whiteSpace: 'nowrap', borderBottom: '1px solid rgba(0,0,0,0.08)' }}>{value}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Box = «una caja con el color del local». Con compact (el título de una novedad, pedido del usuario), del ancho de su
// texto pero al menos el 40 % de la caja, y más baja
function Box({ text, meta, size, style, compact = false }: { text: string; meta?: string | null; size: 'title' | 'line'; style: SheetStyle; compact?: boolean }) {
  const sizing: CSSProperties = compact ? { width: 'auto', minWidth: '40%', maxWidth: '100%', padding: '6px 22px', lineHeight: 1.25 } : { width: '100%', padding: size === 'title' ? '12px 16px' : '8px 14px' }
  return (
    <div style={{ ...sizing, boxSizing: 'border-box', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: '4px 14px', border: `3px solid ${style.boxBorder}`, background: style.boxBg === '#ffffff' ? '#ffffffc9' : style.boxBg, color: style.boxText, fontSize: size === 'title' ? 18 : 15, fontWeight: size === 'title' ? 700 : 600, textAlign: 'center' }}>
      <span>{text}</span>
      {meta && <span style={{ padding: '2px 10px', borderRadius: 999, background: 'rgba(0,0,0,0.08)', fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{meta}</span>}
    </div>
  )
}

// ── El resumen del reporte (propuesta B del lienzo «Resumen del reporte por turno», elegida por el usuario) ──
//
// Las mismas filas del PDF, agrupadas en tarjetas por el momento del servicio, cada una con su icono sutil en la
// cabecera: pre-shift, mesas, primera atención, cocina, barra (si el local la evalúa), limpieza, toques de gerente y
// salón. Los toques (de cada gerente y de los mesoneros) y el pre-shift van en fichas con la cifra grande; los
// gerentes sin ningún toque, en etiquetas punteadas. Un conteo de mesas con demora que pasa de cero se marca en ámbar;
// lo que no tiene dato (N/A), en gris. A lo alto (el teléfono), las tarjetas una debajo de otra (SummaryCards). A lo
// ancho, en bandas (SummaryBands, la propuesta C del lienzo «Resumen sin huecos», elegida por el usuario): en tres
// columnas, cada fila de tarjetas medía lo que la más alta y las cortas dejaban huecos.

const MEETING_ICON = 'M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'
const ROTATION_ICON = 'M20 12a8 8 0 0 1-14.3 4.9M4 12a8 8 0 0 1 14.3-4.9M18.5 3v4.6h-4.6M5.5 21v-4.6h4.6'
const BELL_ICON = 'M4 17h16M5.5 17a6.5 6.5 0 0 1 13 0M12 8V6M10 6h4'
const DISH_ICON = 'M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M17 3c-1.7 1.2-2.5 3.5-2.5 6.5V13H17v8'
const GLASS_ICON = 'M8 22h8M12 15v7M5 3h14l-1.5 7a5.5 5.5 0 0 1-11 0z'
const BROOM_ICON = 'M20 3l-7.4 7.4M9.5 9.2l5.3 5.3M3.5 20.5c.4-4.7 2.5-8.6 6-11.3l5.3 5.3c-2.7 3.5-6.6 5.6-11.3 6z'
const MANAGER_ICON = 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM3 21a6 6 0 0 1 12 0M16 11l2 2 4-4'
const HAND_ICON = 'M9 11V5.5a1.5 1.5 0 0 1 3 0V10M12 9.5a1.5 1.5 0 0 1 3 0V11M15 10.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L3.6 15a1.5 1.5 0 0 1 2.4-1.8L9 16'

// SUMMARY_SECTIONS = «las tarjetas del resumen, en su orden», con su título y su icono
const SUMMARY_SECTIONS: { id: SummarySection; title: string; icon: string }[] = [
  { id: 'preshift', title: 'Reunión pre-shift', icon: MEETING_ICON },
  { id: 'tables', title: 'Mesas', icon: ROTATION_ICON },
  { id: 'firstAttention', title: 'Primera atención', icon: BELL_ICON },
  { id: 'kitchen', title: 'Cocina', icon: DISH_ICON },
  { id: 'bar', title: 'Barra', icon: GLASS_ICON },
  { id: 'cleaning', title: 'Limpieza', icon: BROOM_ICON },
  { id: 'managers', title: 'Toques de gerente', icon: MANAGER_ICON },
  { id: 'floor', title: 'Salón', icon: HAND_ICON },
]

const SUMMARY_LINE = '1px solid #f0f1f3'

// SummaryValue = «la cifra de una fila»: en ámbar si es un conteo de demoras que pasa de cero, en gris si no hay dato
function SummaryValue({ value, delays, size }: { value: string; delays?: boolean; size: number }) {
  if (!value || value === 'N/A') return <b style={{ fontSize: size - 1, fontWeight: 600, color: '#9ca3af', whiteSpace: 'nowrap' }}>{value || 'N/A'}</b>
  if (delays && (Number.parseInt(value, 10) || 0) > 0) {
    return <b style={{ padding: '2px 9px', borderRadius: 99, background: WARN_BG, color: WARN, fontSize: size - 1, fontWeight: 700, whiteSpace: 'nowrap' }}>{value}</b>
  }
  return <b style={{ fontSize: size, fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>{value}</b>
}

// SummaryEntry = «una fila dentro de su tarjeta»: cifra, grupo (en fichas, o en filas si es la barra) o gerentes sin toques
function SummaryEntry({ line, size, text }: { line: SummaryLine; size: 'landscape' | 'portrait'; text: number }) {
  const pad = size === 'landscape' ? '9px 14px 10px' : '9px 12px 10px'
  const labelStyle: CSSProperties = { fontSize: text, fontWeight: 500, lineHeight: 1.35, color: '#374151' }
  const rowLine = (label: string, value: string, delays?: boolean, key?: string) => (
    <div key={key} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: pad, borderTop: SUMMARY_LINE }}>
      <span style={labelStyle}>{label}</span>
      <SummaryValue value={value} delays={delays} size={text + 2.5} />
    </div>
  )
  if (line.kind === 'row') return rowLine(line.label, line.value, line.delays)
  if (line.kind === 'absent') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: pad, borderTop: SUMMARY_LINE }}>
        <span style={{ fontSize: text - 1, color: '#6b7280' }}>Sin toques registrados</span>
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {line.names.map(name => <span key={name} style={{ padding: '3px 9px', borderRadius: 99, border: '1px dashed #d1d5db', fontSize: text - 1, color: '#4b5563' }}>{name}</span>)}
        </span>
      </div>
    )
  }
  // La barra trae tres cifras con su propio rótulo: van en filas, con el título del grupo encima
  if (line.section === 'bar') {
    return (
      <>
        <div style={{ padding: `${pad.split(' ')[0]} ${pad.split(' ')[1]} 2px`, borderTop: SUMMARY_LINE, fontSize: text - 1, color: '#6b7280' }}>{line.title}</div>
        {line.items.map((item, index) => (
          <div key={`${item.label}-${index}`} style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, padding: `5px ${pad.split(' ')[1]} ${index === line.items.length - 1 ? '10px' : '5px'}` }}>
            <span style={labelStyle}>{item.label}</span>
            <SummaryValue value={item.value} size={text + 2.5} />
          </div>
        ))}
      </>
    )
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: pad, borderTop: SUMMARY_LINE }}>
      {line.section !== 'preshift' && <span style={labelStyle}>{line.title}</span>}
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(2, line.items.length)}, minmax(0, 1fr))`, gap: 6 }}>
        {line.items.map((item, index) => (
          <span key={`${item.label}-${index}`} style={{ display: 'flex', flexDirection: 'column', gap: 1, padding: '7px 10px', borderRadius: 9, background: '#f6f7f8' }}>
            <span style={{ fontSize: text - 1.5, color: '#6b7280' }}>{item.label}</span>
            <SummaryValue value={item.value} size={text + 4} />
          </span>
        ))}
      </div>
    </div>
  )
}

// summaryCardsOf = «los momentos del servicio que tienen filas, en su orden, cada uno con las suyas»
const summaryCardsOf = (lines: SummaryLine[]) =>
  SUMMARY_SECTIONS.map(section => ({ ...section, lines: lines.filter(line => line.section === section.id) })).filter(card => card.lines.length > 0)

// BAND_CELL = «una celda de una banda»: al menos 200 px, y si no caben todas pasan a otra línea dentro de la banda. La
// raya de la izquierda y la de arriba son una sombra, para que una celda que empieza línea no lleve una raya suelta
const BAND_CELL: CSSProperties = { flex: '1 1 200px', minWidth: 0, boxSizing: 'border-box', display: 'flex', padding: '8px 16px', boxShadow: '-1px -1px 0 #f0f1f3' }

// bandCells = «las celdas de una fila del resumen en su banda»: una cifra, una por cifra de la barra, un grupo con sus
// cifras en línea, o los gerentes sin toques (más ancha)
function bandCells(line: SummaryLine, text: number, key: number) {
  const labelStyle: CSSProperties = { fontSize: text, fontWeight: 500, lineHeight: 1.35, color: '#374151' }
  const valueCell = (label: string, value: string, delays: boolean | undefined, cellKey: string) => (
    <div key={cellKey} style={{ ...BAND_CELL, alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
      <span style={labelStyle}>{label}</span>
      <SummaryValue value={value} delays={delays} size={text + 3} />
    </div>
  )
  if (line.kind === 'row') return [valueCell(line.label, line.value, line.delays, `${key}`)]
  if (line.kind === 'absent') {
    return [
      <div key={key} style={{ ...BAND_CELL, flex: '1.6 1 260px', flexDirection: 'column', justifyContent: 'center', gap: 5 }}>
        <span style={{ fontSize: text - 1, color: '#6b7280' }}>Sin toques registrados</span>
        <span style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {line.names.map(name => <span key={name} style={{ padding: '3px 9px', borderRadius: 99, border: '1px dashed #d1d5db', fontSize: text - 1, color: '#4b5563' }}>{name}</span>)}
        </span>
      </div>,
    ]
  }
  // La barra: una celda por cifra (su rótulo de grupo va bajo el nombre de la banda)
  if (line.section === 'bar') return line.items.map((item, index) => valueCell(item.label, item.value, undefined, `${key}-${index}`))
  return [
    <div key={key} style={{ ...BAND_CELL, flexDirection: 'column', justifyContent: 'center', gap: 5 }}>
      {line.section !== 'preshift' && <span style={labelStyle}>{line.title}</span>}
      <span style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: '4px 16px' }}>
        {line.items.map((item, index) => (
          <span key={`${item.label}-${index}`} style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, fontSize: text - 1, color: '#6b7280' }}>
            {item.label}
            <SummaryValue value={item.value} size={text + 3} />
          </span>
        ))}
      </span>
    </div>,
  ]
}

// SummaryBands = «el resumen a lo ancho, en bandas»: cada momento del servicio es una franja de lado a lado, con su
// nombre a la izquierda y sus cifras en celdas a la derecha. Las bandas se reparten todo el alto de la caja (FitBox con
// fill), así que no quedan huecos; si no cabe todo (muchos gerentes), FitBox lo encoge entero
function SummaryBands({ lines, simplified }: { lines: SummaryLine[]; simplified: boolean }) {
  const text = simplified ? 15 : 13
  return (
    <div style={{ width: '100%', flex: '1 1 auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
      {summaryCardsOf(lines).map(card => {
        const group = card.id === 'bar' ? card.lines.find(line => line.kind === 'group') : undefined
        return (
          <section key={card.id} aria-label={card.title} style={{ flex: '1 1 auto', display: 'grid', gridTemplateColumns: '178px minmax(0, 1fr)', borderRadius: 12, background: '#ffffff', border: '1px solid #e5e7eb', overflow: 'hidden' }}>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 4, padding: '6px 14px', background: '#f8f9fa', borderRight: '1px solid #eceef1' }}>
              <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 9, fontSize: 11.5, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#6b7280' }}>
                <span style={{ display: 'grid', placeItems: 'center', width: 26, height: 26, flex: 'none', borderRadius: 8, background: '#ffffff', color: '#6b7280' }}>
                  <Glyph d={card.icon} size={14} />
                </span>
                {card.title}
              </h3>
              {group?.kind === 'group' && <span style={{ paddingLeft: 35, fontSize: text - 1.5, lineHeight: 1.3, color: '#6b7280' }}>{group.title}</span>}
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', minWidth: 0 }}>
              {card.lines.flatMap((line, index) => bandCells(line, text, index))}
            </div>
          </section>
        )
      })}
    </div>
  )
}

// SummaryCards = «el resumen del reporte en tarjetas», a lo alto: una por momento del servicio que tenga filas
function SummaryCards({ lines, simplified, size }: { lines: SummaryLine[]; simplified: boolean; size: 'landscape' | 'portrait' }) {
  const landscape = size === 'landscape'
  const text = landscape ? (simplified ? 15 : 13) : 13.5
  const cards = summaryCardsOf(lines)
  return (
    <div style={landscape
      ? { width: '100%', display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, alignItems: 'start' }
      : { width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}
    >
      {cards.map(card => (
        <section key={card.id} aria-label={card.title} style={{ display: 'flex', minWidth: 0, flexDirection: 'column', borderRadius: 12, background: '#ffffff', border: '1px solid #e5e7eb', overflow: 'hidden' }}>
          <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 9, padding: landscape ? '10px 14px 8px' : '10px 12px 8px', fontSize: 11.5, fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase', color: '#6b7280' }}>
            <span style={{ display: 'grid', placeItems: 'center', width: 26, height: 26, flex: 'none', borderRadius: 8, background: '#f1f2f4', color: '#6b7280' }}>
              <Glyph d={card.icon} size={14} />
            </span>
            {card.title}
          </h3>
          {card.lines.map((line, index) => <SummaryEntry key={index} line={line} size={size} text={text} />)}
        </section>
      ))}
    </div>
  )
}

function DynamicTable({ block }: { block: Extract<Block, { type: 'dynamic' }> }) {
  const cell: CSSProperties = { border: '1px solid #000', padding: '6px 10px' }
  return (
    <div style={{ width: '100%', boxSizing: 'border-box', background: '#ffffff', border: '3px solid #000', borderRadius: 8, overflow: 'hidden' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: block.fontSize, fontWeight: 600, textAlign: 'center' }}>
        <tbody>
          {block.nodes.flatMap((node, index) => (node.children.length === 0
            ? [<tr key={index}><td colSpan={2} style={{ ...cell, width: '50%' }}>{node.key}</td><td style={{ ...cell, width: '25%' }}>{node.value}</td></tr>]
            : node.children.map((child, childIndex) => (
              <tr key={`${index}-${childIndex}`}>
                {childIndex === 0 && <td rowSpan={node.children.length} style={cell}>{node.key}</td>}
                <td style={cell}>{child.key}</td>
                <td style={cell}>{child.value}</td>
              </tr>
            ))))}
        </tbody>
      </table>
    </div>
  )
}

// ── El resumen de métricas (propuesta A del lienzo «Métricas del reporte por turno», elegida por el usuario) ──
//
// Arriba, las tres cifras del turno, cada una con su icono sutil (en ámbar si hay demoras). Debajo, la tabla por
// categoría. A lo ancho ocupa todo el alto de la caja y reparte ese alto entre sus filas, con la letra más grande
// cuantas menos categorías haya; en un local con muchas se compacta y, si aun así no cabe, FitBox la encoge entera.
// Una categoría que pasa su límite lo dice en ámbar, con cuánto se pasó. A lo alto (el teléfono), cada categoría en
// una fila apilada con su promedio, sus procesos, sus demoras y su barra.

const PROCESS_ICON = 'M9 3h6v3H9zM8 4.5H6.5A1.5 1.5 0 0 0 5 6v13.5A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5V6a1.5 1.5 0 0 0-1.5-1.5H16M9 13.5l2 2 4-4'
const POT_ICON = 'M4 11h16v1.5A6.5 6.5 0 0 1 13.5 19h-3A6.5 6.5 0 0 1 4 12.5zM2.5 11h19M9.5 4.5c-.8 1 .8 2 0 3M14.5 4.5c-.8 1 .8 2 0 3'
const PLATE_ICON = 'M3 17h18M5 17a7 7 0 0 1 14 0M12 8V6M10.5 6h3M6 20h12'
const METRIC_ICON: Record<MetricKpi['kind'], string> = { processes: PROCESS_ICON, preparation: POT_ICON, delivery: PLATE_ICON }

// METRIC_COLUMNS = «el ancho de las cinco columnas» (categoría, tiempo promedio, procesos, demoras, con demora)
const METRIC_COLUMNS = 'minmax(0, 1.25fr) minmax(0, 1.2fr) minmax(0, 0.75fr) minmax(0, 0.75fr) minmax(0, 1.6fr)'
const METRIC_LINE = '1px solid #eef0f2'

// metricSizes = «la letra de la tabla según cuántas categorías hay»: con pocas, filas altas y cifras grandes; con más
// de 7, filas y cifras de arriba compactas (dense), para que hasta 10 quepan en la caja sin encoger la hoja
function metricSizes(count: number) {
  if (count <= 4) return { name: 17, avg: 24, small: 12.5, num: 20, bar: 10, pad: 6, dense: false }
  if (count <= 7) return { name: 15.5, avg: 19, small: 12, num: 17, bar: 8, pad: 6, dense: false }
  if (count <= 12) return { name: 14.5, avg: 15, small: 11, num: 15, bar: 7, pad: 3, dense: true }
  return { name: 13.5, avg: 14, small: 10.5, num: 14, bar: 6, pad: 2, dense: true }
}

// limitLine = «límite 00:06:00», o «límite 00:16:00 · +00:01:42» si el promedio se pasó
const limitLine = (row: MetricRow) => (row.limit ? `límite ${row.limit}${row.excess ? ` · +${row.excess}` : ''}` : null)

// ShareBar = «la barra del porcentaje de procesos que tuvieron demora»
function ShareBar({ share, height }: { share: number; height: number }) {
  return (
    <span aria-hidden='true' style={{ flex: 1, height, borderRadius: 99, background: '#e5e7eb', overflow: 'hidden' }}>
      <span style={{ display: 'block', height: '100%', width: `${share > 0 ? Math.max(share * 100, 3) : 0}%`, borderRadius: 99, background: '#d97706' }} />
    </span>
  )
}

// MetricTile = «una de las tres cifras de arriba, con su icono»: a lo ancho, el icono a la izquierda (más bajas si la
// tabla es larga: dense); a lo alto, encima
function MetricTile({ kpi, size, dense = false }: { kpi: MetricKpi; size: 'landscape' | 'portrait'; dense?: boolean }) {
  const landscape = size === 'landscape'
  const tile = landscape ? (dense ? 36 : 42) : 30
  const icon = (
    <span style={{ flex: 'none', display: 'grid', placeItems: 'center', width: tile, height: tile, borderRadius: landscape ? 11 : 9, background: kpi.warn ? WARN_BG : '#f1f2f4', color: kpi.warn ? WARN : '#6b7280' }}>
      <Glyph d={METRIC_ICON[kpi.kind]} size={landscape ? (dense ? 18 : 21) : 16} strokeWidth={1.8} />
    </span>
  )
  const value = <b style={{ fontSize: landscape ? (dense ? 26 : 30) : 22, lineHeight: 1.1, fontWeight: 800, letterSpacing: '-0.02em', fontVariantNumeric: 'tabular-nums', color: kpi.warn ? WARN : '#111827' }}>{kpi.value}</b>
  const label = <span style={{ fontSize: landscape ? 12.5 : 11, lineHeight: 1.3, fontWeight: 500, color: '#4b5563' }}>{kpi.label}</span>
  return landscape ? (
    <div style={{ minWidth: 0, display: 'flex', alignItems: 'center', gap: dense ? 12 : 14, padding: dense ? '9px 14px' : '14px 16px', borderRadius: 12, border: '1px solid #e6e8ec', background: '#ffffff' }}>
      {icon}
      <span style={{ display: 'flex', minWidth: 0, flexDirection: 'column', gap: 1 }}>{label}{value}</span>
    </div>
  ) : (
    <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5, padding: 10, borderRadius: 12, border: '1px solid #e6e8ec', background: '#ffffff' }}>
      {icon}{value}{label}
    </div>
  )
}

// Metrics = «el resumen de métricas»: las tres cifras y la tabla por categoría (a lo alto, la lista apilada)
function Metrics({ block, size }: { block: Extract<Block, { type: 'metrics' }>; size: 'landscape' | 'portrait' }) {
  const landscape = size === 'landscape'
  const sz = metricSizes(block.rows.length)
  const tiles = (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: landscape ? 10 : 6 }}>
      {block.kpis.map(kpi => <MetricTile key={kpi.kind} kpi={kpi} size={size} dense={landscape && sz.dense} />)}
    </div>
  )
  if (!landscape) return <MetricsList block={block} tiles={tiles} />
  const head: CSSProperties = { textAlign: 'center' }
  return (
    <div style={{ width: '100%', flex: 1, display: 'flex', flexDirection: 'column', gap: 12 }}>
      {tiles}
      <div role='table' aria-label='Métricas por categoría' style={{ flex: 1, display: 'flex', flexDirection: 'column', borderRadius: 12, border: '1px solid #e5e7eb', background: '#ffffff', overflow: 'hidden' }}>
        <div role='row' style={{ flex: 'none', height: 38, display: 'grid', gridTemplateColumns: METRIC_COLUMNS, alignItems: 'center', gap: 12, padding: '0 18px', background: '#f3f4f6', fontSize: 11.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#4b5563' }}>
          <span role='columnheader'>Categoría</span>
          <span role='columnheader' style={head}>Tiempo promedio</span>
          <span role='columnheader' style={head}>Procesos</span>
          <span role='columnheader' style={head}>Demoras</span>
          <span role='columnheader' style={head}>Con demora</span>
        </div>
        {block.rows.length === 0 ? (
          <p style={{ flex: 1, margin: 0, display: 'grid', placeItems: 'center', fontSize: 15, color: '#6b7280' }}>Sin categorías en este turno.</p>
        ) : (
          // Cada fila mide al menos lo que pide y se reparten el alto que sobra
          <div role='rowgroup' style={{ flex: 1, display: 'grid', gridTemplateRows: `repeat(${block.rows.length}, minmax(min-content, 1fr))` }}>
            {block.rows.map(row => (
              // El interlineado va fijo: el 1,5 de la página haría las filas más altas y encogería la hoja antes de tiempo
              <div role='row' key={row.name} style={{ display: 'grid', gridTemplateColumns: METRIC_COLUMNS, alignItems: 'center', gap: 12, padding: `${sz.pad}px 18px`, borderTop: METRIC_LINE, lineHeight: 1.15, fontVariantNumeric: 'tabular-nums' }}>
                <span role='rowheader' style={{ fontSize: sz.name, fontWeight: 700, color: '#111827', textTransform: 'capitalize' }}>{row.name}</span>
                <span role='cell' style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: sz.dense ? 1 : 2, textAlign: 'center' }}>
                  <b style={{ fontSize: sz.avg, lineHeight: 1.1, fontWeight: 800, color: row.overLimit ? WARN : '#111827' }}>{row.avg || '—'}</b>
                  {row.limit && <span style={{ fontSize: sz.small, fontWeight: 500, color: row.overLimit ? WARN : '#6b7280' }}>{limitLine(row)}</span>}
                </span>
                <b role='cell' style={{ textAlign: 'center', fontSize: sz.num, fontWeight: 700, color: '#111827' }}>{row.tickets}</b>
                <b role='cell' style={{ textAlign: 'center', fontSize: sz.num, fontWeight: 800, color: row.delays > 0 ? WARN : OK }}>{row.delays}</b>
                <span role='cell' style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  {row.share === null ? <span style={{ flex: 1, textAlign: 'right', fontSize: sz.num, color: '#9ca3af' }}>—</span> : (
                    <>
                      <ShareBar share={row.share} height={sz.bar} />
                      <b style={{ minWidth: 44, textAlign: 'right', fontSize: sz.num, fontWeight: 700, color: '#111827' }}>{Math.round(row.share * 100)}%</b>
                    </>
                  )}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// MetricsList = «las métricas en el teléfono»: las tres cifras y una fila apilada por categoría
function MetricsList({ block, tiles }: { block: Extract<Block, { type: 'metrics' }>; tiles: ReactNode }) {
  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {tiles}
      <div style={{ borderRadius: 12, border: '1px solid #e5e7eb', background: '#ffffff', overflow: 'hidden' }}>
        <div aria-hidden='true' style={{ display: 'flex', justifyContent: 'space-between', gap: 10, padding: '9px 12px', background: '#f3f4f6', fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#4b5563' }}>
          <span>Categoría</span>
          <span>Tiempo promedio</span>
        </div>
        {block.rows.length === 0 && <p style={{ margin: 0, padding: '14px 12px', fontSize: 13.5, color: '#6b7280' }}>Sin categorías en este turno.</p>}
        <ul aria-label='Métricas por categoría' style={{ margin: 0, padding: 0, listStyle: 'none' }}>
          {block.rows.map(row => (
            <li key={row.name} style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '11px 12px', borderTop: METRIC_LINE, fontVariantNumeric: 'tabular-nums' }}>
              <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 }}>
                <b style={{ fontSize: 15, fontWeight: 700, color: '#111827', textTransform: 'capitalize' }}>{row.name}</b>
                <b style={{ fontSize: 17, fontWeight: 800, color: row.overLimit ? WARN : '#111827' }}>{row.avg || '—'}</b>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: '2px 10px', fontSize: 12 }}>
                <span style={{ color: '#4b5563' }}>
                  {row.tickets} {row.tickets === 1 ? 'proceso' : 'procesos'} · <b style={{ color: row.delays > 0 ? WARN : OK }}>{row.delays} {row.delays === 1 ? 'demora' : 'demoras'}</b>
                </span>
                {row.limit && <span style={{ color: row.overLimit ? WARN : '#6b7280' }}>{limitLine(row)}</span>}
              </div>
              {row.share !== null && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <ShareBar share={row.share} height={6} />
                  <span style={{ fontSize: 12, fontWeight: 700, color: '#111827' }}>{Math.round(row.share * 100)}% con demora</span>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function TextBlock({ block, size }: { block: Extract<Block, { type: 'text' }>; size: 'landscape' | 'portrait' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 4, textAlign: 'center', fontWeight: 600, ...outline(block.tone) }}>
      {block.heading && <strong style={{ fontSize: size === 'landscape' ? 20 : 16 }}>{block.heading}</strong>}
      {block.line && <span style={{ fontSize: size === 'landscape' ? 16 : 13.5 }}>{block.line}</span>}
    </div>
  )
}

function BlockLandscape({ block, style }: { block: Block; style: SheetStyle }) {
  switch (block.type) {
    case 'table': return <Table header={block.header} rows={block.rows} style={style} size='landscape' />
    case 'text': return <TextBlock block={block} size='landscape' />
    case 'box': return <Box text={block.text} size={block.size} style={style} />
    case 'summary': return <SummaryBands lines={block.lines} simplified={block.simplified} />
    case 'dynamic': return <DynamicTable block={block} />
    case 'metrics': return <Metrics block={block} size='landscape' />
    case 'images':
      return (
        <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
          {block.images.map((item, index) => <Photo key={index} image={item} style={style} width={block.width} height={block.height} fit={block.fit} />)}
        </div>
      )
    case 'preShift':
      return (
        <div style={{ width: '100%', display: 'flex', gap: 12 }}>
          <div style={{ width: '50%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
            <span style={{ fontFamily: "'Dancing Script', cursive", fontSize: '2.5rem', fontWeight: 800, color: '#434343' }}>Reunión pre-shift</span>
            <span style={{ display: 'flex', gap: 10 }}>
              <Chip text={`Inicio ${block.start}`} style={style} />
              <Chip text={`Fin ${block.end}`} style={style} />
            </span>
          </div>
          <div style={{ width: '50%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
            {block.images.map((item, index) => <Photo key={index} image={item} style={style} width='100%' height={235} />)}
          </div>
        </div>
      )
    case 'novelty':
      return block.side ? (
        <div style={{ width: '100%', display: 'flex', gap: 12 }}>
          <div style={{ width: '55%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 8 }}>
            {block.images.map((item, index) => <Photo key={index} image={item} style={style} width='100%' height={235} />)}
          </div>
          <div style={{ width: '45%', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 12 }}>
            <NoveltyInfo block={block} style={style} />
          </div>
        </div>
      ) : (
        //  Arriba, el título en su caja compacta; debajo, la foto con el 80 % del alto de la caja y su flecha llevada al
        //  mismo punto de la foto que en el PDF (origin). Con varias fotos, al tamaño del PDF (ver NOVELTY_PHOTO)
        <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <Box text={block.title} meta={block.meta} size='title' style={style} compact />
          <div style={{ width: '100%', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 8 }}>
            {block.images.length === 1
              ? <Photo image={block.images[0]} style={style} width={NOVELTY_PHOTO.width} height={NOVELTY_PHOTO.height} origin={NOVELTY_PDF} />
              : block.images.map((item, index) => <Photo key={index} image={item} style={style} width='48%' height={200} />)}
          </div>
          {(block.duration || block.note !== null) && (
            <div style={{ width: '100%', display: 'flex', gap: 10 }}>
              {block.duration && <div style={{ flex: '0 0 auto' }}><Box text={block.duration} size='line' style={style} /></div>}
              {block.note !== null && <Note text={block.note} />}
            </div>
          )}
        </div>
      )
  }
}

// TimeRows = «una tabla de tiempos en el teléfono»: una tarjeta por fila (la mesa, de cuándo a cuándo y lo que tardó),
// en vez de cuatro columnas que obligan a desplazarse de lado. Las tablas que no son de tiempos siguen como tabla
function TimeRows({ header, rows }: { header: string[]; rows: string[][] }) {
  const withTable = header.length === 4
  return (
    <ol style={{ margin: 0, padding: 0, listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
      {rows.map((row, index) => {
        const [table, from, to, total] = withTable ? row : ['', ...row]
        return (
          <li key={index} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: '#ffffff', borderRadius: 8, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)' }}>
            {withTable && <strong style={{ minWidth: 58, fontSize: 14, fontWeight: 800 }}>{/^\d+$/.test(table) ? `Mesa ${table}` : table}</strong>}
            <span style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', lineHeight: 1.3 }}>
              <span style={{ fontSize: 13, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{from || '—'} → {to || '—'}</span>
              <span style={{ fontSize: 11, color: '#6b7280' }}>{header[withTable ? 1 : 0]} → {header[withTable ? 2 : 1]}</span>
            </span>
            <span style={{ padding: '3px 8px', borderRadius: 6, background: '#f3f4f6', fontSize: 14, fontWeight: 800, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{total}</span>
          </li>
        )
      })}
    </ol>
  )
}

// isTimeTable = «es una tabla de tiempos» (mesa, desde, hasta, total; o sin la mesa)
const isTimeTable = (header: string[], rows: string[][]) => (header.length === 4 || header.length === 3) && rows.every(row => row.length === header.length)

function BlockPortrait({ block, style, inner }: { block: Block; style: SheetStyle; inner: number }) {
  switch (block.type) {
    case 'table': return isTimeTable(block.header, block.rows) ? <TimeRows header={block.header} rows={block.rows} /> : <Table header={block.header} rows={block.rows} style={style} size='portrait' />
    case 'text': return <TextBlock block={block} size='portrait' />
    case 'box': return <Box text={block.text} size={block.size} style={style} />
    case 'summary': return <SummaryCards lines={block.lines} simplified={block.simplified} size='portrait' />
    case 'dynamic': return <DynamicTable block={block} />
    case 'metrics': return <Metrics block={block} size='portrait' />
    case 'images': return <PhotosPortrait images={block.images} style={style} width={block.width} height={block.height} inner={inner} fit={block.fit} columns={block.width === '48%' && block.images.length > 2 ? 2 : 1} />
    case 'preShift':
      return (
        <>
          <span style={{ fontFamily: "'Dancing Script', cursive", fontSize: 30, fontWeight: 800, color: '#434343', textAlign: 'center' }}>Reunión pre-shift</span>
          <span style={{ display: 'flex', justifyContent: 'center', gap: 8 }}><Chip text={`Inicio ${block.start}`} style={style} /><Chip text={`Fin ${block.end}`} style={style} /></span>
          <PhotosPortrait images={block.images} style={style} width='50%' height={235} inner={inner} />
        </>
      )
    case 'novelty':
      return (
        <>
          <Box text={block.title} meta={block.meta} size='title' style={style} />
          <PhotosPortrait images={block.images} style={style} width={block.side ? '55%' : block.images.length === 1 ? '97%' : '48%'} height={block.side ? 235 : block.images.length === 1 ? 300 : 200} inner={inner} />
          {block.duration && <Box text={block.duration} size='line' style={style} />}
          {block.note !== null && <Note text={block.note} />}
        </>
      )
  }
}

function NoveltyInfo({ block, style }: { block: Extract<Block, { type: 'novelty' }>; style: SheetStyle }) {
  return (
    <>
      <Box text={block.title} meta={block.meta} size='title' style={style} />
      {block.duration && <Box text={block.duration} size='line' style={style} />}
      {block.note !== null && <Note text={block.note} />}
    </>
  )
}

function Note({ text }: { text: string }) {
  return <div style={{ flex: 1, minHeight: 90, boxSizing: 'border-box', padding: '10px 12px', border: '1px solid #b9b9b9', background: '#ffffff', fontSize: 15, lineHeight: 1.5, whiteSpace: 'pre-line' }}>{text}</div>
}

function Chip({ text, style }: { text: string; style: SheetStyle }) {
  return <span style={{ padding: '4px 12px', border: `2px solid ${style.boxBorder}`, background: style.boxBg, color: style.boxText, fontWeight: 600, fontSize: 15 }}>{text}</span>
}

// SheetFrameLabel = «el rótulo sobre cada hoja» (fuera de la hoja: no es del PDF)
export function SheetFrameLabel({ children }: { children: ReactNode }) {
  return <div className='flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-portal-muted'>{children}</div>
}
