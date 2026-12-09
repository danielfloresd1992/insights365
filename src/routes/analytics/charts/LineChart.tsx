import { useId, useMemo, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { niceMax } from '@/routes/weeklyReport/assets/chartScale'
import { useElementWidth } from '@/routes/shiftReports/sheets/useElementWidth'
import { dayAxis } from '../format'

/*  UNA GRÁFICA DE LÍNEAS (SVG, sin librería). Solo pinta.
 *
 *  Una o varias series sobre el mismo eje (una sola medida: nunca dos escalas), con una banda opcional (la de la
 *  predicción) y una raya vertical opcional (hoy). Líneas de 2 px, rejilla de una línea fina y el eje desde cero.
 *  Al pasar el ratón —o con las flechas, con la gráfica enfocada— sale una línea vertical con el valor de cada serie
 *  en ese punto. Con dos series o más lleva leyenda arriba y, si son cuatro o menos, el nombre al final de cada línea.
 *  Una serie `dashed` es una proyección o una línea de tendencia (la única raya discontinua permitida).
 *
 *  @param labels    el título de cada punto, para el detalle
 *  @param tick      el rótulo del eje para el punto i, o null para dejarlo sin rótulo; sin él, se reparten solos
 *  @param days      si cada punto es un día, sus 'AAAA-MM-DD': el eje elige solo el paso que cabe en su ancho (días,
 *                   semanas, quincenas, meses, trimestres…) y pone el año donde cambia (dayAxis). Manda sobre `tick`
 *  @param series    { key, name, color, values (null = sin dato), dashed? }
 *  @param band      { low, high, name }: el área entre dos series (la banda del 80 %)
 *  @param marker    { index, label }: una raya vertical (hoy)
 *  @param highlight { index, label }: un punto de la primera serie señalado con su rótulo (el mejor día); se aparta
 *                   mientras se lee el detalle, para no taparlo
 *  @param format   cómo se escribe un valor en el detalle; axisFormat, en el eje (por defecto, el mismo)
 *  @param label     qué enseña, para lectores de pantalla
 */
export type LineSeries = { key: string; name: string; color: string; values: (number | null)[]; dashed?: boolean }

type LineChartProps = {
  labels: string[]
  tick?: (index: number) => string | null
  days?: string[]
  series: LineSeries[]
  band?: { low: (number | null)[]; high: (number | null)[]; name: string }
  marker?: { index: number; label: string }
  highlight?: { index: number; label: string }
  format: (value: number) => string
  axisFormat?: (value: number) => string
  label: string
  height?: number
}

const PAD = { top: 14, bottom: 28, left: 46 }
// END_NAME_CHARS = «cuántas letras del nombre caben al final de una línea»: «Media de 7 días» entero
const END_NAME_CHARS = 17
// endLabelWidth = «el margen derecho para los rótulos del final de cada línea»: el nombre y su último valor
// (pedido del usuario, 2026-12-09: «este número varía según los datos»), medidos a ojo con la letra de 11,5 px
// (unos 6,3 px por letra; la del valor, de máquina, 7). Entre 124 y 190 px.
const endLabelWidth = (labels: { name: string; value: string }[]) =>
  Math.min(190, Math.max(124, ...labels.map(item => 24 + Math.min(item.name.length, END_NAME_CHARS) * 6.3 + item.value.length * 7)))
const MIN_TICK_GAP = 58

// lastOf = «el último punto con dato de una serie»: { index, value }, o null si no tiene ninguno
const lastOf = (values: (number | null)[]) => {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    const value = values[index]
    if (value !== null && Number.isFinite(value)) return { index, value }
  }
  return null
}

// pathOf = «el trazo de una serie», cortado donde falta el dato
function pathOf(values: (number | null)[], x: (index: number) => number, y: (value: number) => number) {
  let path = ''
  let open = false
  values.forEach((value, index) => {
    if (value === null || !Number.isFinite(value)) {
      open = false
      return
    }
    path += `${open ? 'L' : 'M'}${x(index).toFixed(1)},${y(value).toFixed(1)}`
    open = true
  })
  return path
}

export default function LineChart({ labels, tick, days, series, band, marker, highlight, format, axisFormat = format, label, height = 240 }: LineChartProps) {
  const { i18n } = useTranslation()
  const [ref, width] = useElementWidth()
  const [active, setActive] = useState<number | null>(null)
  const titleId = useId()
  const count = labels.length
  const endLabels = series.length >= 2 && series.length <= 4 && width >= 520
  // Lo que dice el final de cada línea: su nombre y su último valor, que cambia con los datos
  const lasts = series.map(item => {
    const last = lastOf(item.values)
    return last ? { key: item.key, name: item.name, color: item.color, index: last.index, value: last.value, text: format(last.value) } : null
  })
  const padRight = endLabels ? endLabelWidth(lasts.flatMap(item => (item ? [{ name: item.name, value: item.text }] : []))) : 14
  const plotWidth = Math.max(10, width - PAD.left - padRight)
  const plotHeight = height - PAD.top - PAD.bottom

  const top = useMemo(() => {
    const values = [...series.flatMap(item => item.values), ...(band?.high ?? [])].filter((value): value is number => value !== null && Number.isFinite(value))
    return niceMax(Math.max(0, ...values))
  }, [series, band])

  const x = (index: number) => PAD.left + (count <= 1 ? plotWidth / 2 : (index * plotWidth) / (count - 1))
  const y = (value: number) => PAD.top + plotHeight - (Math.max(0, value) / top) * plotHeight

  // Los rótulos del eje: los que pida `tick`, o repartidos para que no se pisen
  // (el hueco crece con el rótulo más largo: «mié, 21 oct» no cabe en lo que cabe «08»)
  // Los que pida `tick` también se aclaran si no caben (doce días en un teléfono se montaban): se queda uno de cada tantos
  const wanted = labels.map((text, index) => (tick ? tick(index) : text))
  const tickGap = Math.max(MIN_TICK_GAP, Math.max(0, ...wanted.map(text => text?.length ?? 0)) * 6.4 + 16)
  const placed = wanted.flatMap((text, index) => (text === null ? [] : [index]))
  const every = Math.max(1, Math.ceil(placed.length / Math.max(1, Math.floor(plotWidth / tickGap))))
  const kept = new Set(placed.filter((_, order) => order % every === 0))
  const ticks = days?.length === count ? dayAxis(days, i18n.language, plotWidth) : wanted.map((text, index) => (kept.has(index) ? text : null))

  // Los nombres al final de cada línea, con su último valor, separados para que no se monten
  type EndLabel = { key: string; name: string; color: string; text: string; x: number; y: number }
  const ends = endLabels
    ? lasts
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .map(item => ({ key: item.key, name: item.name, color: item.color, text: item.text, x: x(item.index), y: y(item.value) }))
        .sort((a, b) => a.y - b.y)
        .reduce<EndLabel[]>((placed, item) => {
          const previous = placed[placed.length - 1]
          placed.push({ ...item, y: previous && item.y - previous.y < 14 ? previous.y + 14 : item.y })
          return placed
        }, [])
        // Si al separarlos se salen por abajo (todas acaban en cero), se suben desde el último, cada uno lo justo
        .reduceRight<EndLabel[]>((fitted, item) => {
          const limit = fitted.length ? fitted[0].y - 14 : PAD.top + plotHeight
          return [{ ...item, y: Math.min(item.y, limit) }, ...fitted]
        }, [])
    : []

  const indexAt = (clientX: number, rect: DOMRect) => {
    if (count === 0) return null
    const relative = clientX - rect.left - PAD.left
    return Math.min(count - 1, Math.max(0, Math.round(count <= 1 ? 0 : (relative / plotWidth) * (count - 1))))
  }
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => setActive(indexAt(event.clientX, event.currentTarget.getBoundingClientRect()))
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') return setActive(null)
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End') return
    event.preventDefault()
    setActive(current => {
      if (event.key === 'Home') return 0
      if (event.key === 'End') return count - 1
      const from = current ?? count - 1
      return Math.min(count - 1, Math.max(0, from + (event.key === 'ArrowRight' ? 1 : -1)))
    })
  }

  const showLegend = series.length > 1 || band
  const tooltipLeft = active === null ? 0 : x(active)
  const highlightValue = highlight && width > 0 ? series[0]?.values[highlight.index] : null
  const highlightPoint = highlight && highlightValue !== null && highlightValue !== undefined && Number.isFinite(highlightValue) ? { x: x(highlight.index), y: y(highlightValue) } : null
  const flip = tooltipLeft > width * 0.6

  return (
    <figure className='m-0 flex min-w-0 flex-col gap-2'>
      <figcaption id={titleId} className='sr-only'>{label}</figcaption>
      {showLegend && (
        <ul className='m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs text-portal-muted' aria-hidden='true'>
          {series.map(item => (
            <li key={item.key} className='inline-flex items-center gap-1.5'>
              <svg width='18' height='8'><line x1='1' y1='4' x2='17' y2='4' stroke={item.color} strokeWidth='2.5' strokeLinecap='round' strokeDasharray={item.dashed ? '4 3' : undefined} /></svg>
              {item.name}
            </li>
          ))}
          {band && (
            <li className='inline-flex items-center gap-1.5'>
              <span className='h-2.5 w-4 rounded-[3px]' style={{ background: 'var(--an-band)' }} />
              {band.name}
            </li>
          )}
        </ul>
      )}
      <div
        ref={ref}
        tabIndex={0}
        role='group'
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
        onBlur={() => setActive(null)}
        className='relative w-full rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-portal-ink'
        style={{ height }}
      >
        {width > 0 && (
          <svg width={width} height={height} className='block touch-pan-y' onPointerMove={onPointerMove} onPointerLeave={() => setActive(null)} aria-hidden='true'>
            {/* La rejilla: cinco líneas finas; rótulo en el cero, la mitad y el tope (la mitad se calla si al escribirla
                repite el tope: en una escala de 0 a 1 sin decimales, «0,5» saldría «1») */}
            {[0, 0.25, 0.5, 0.75, 1].map(fraction => (
              <g key={fraction}>
                <line x1={PAD.left} x2={PAD.left + plotWidth} y1={y(top * fraction)} y2={y(top * fraction)} stroke='var(--color-portal-line)' strokeWidth='1' />
                {fraction % 0.5 === 0 && !(fraction === 0.5 && axisFormat(top / 2) === axisFormat(top)) && (
                  <text x={PAD.left - 8} y={y(top * fraction) + 3.5} textAnchor='end' className='fill-portal-muted font-plex-mono text-[10.5px]'>
                    {axisFormat(top * fraction)}
                  </text>
                )}
              </g>
            ))}

            {ticks.map((text, index) =>
              text === null ? null : (
                <text key={index} x={x(index)} y={height - 8} textAnchor={index === 0 && count > 1 ? 'start' : index === count - 1 && count > 1 ? 'end' : 'middle'} className='fill-portal-muted text-[11px]'>
                  {text}
                </text>
              ),
            )}

            {marker && marker.index >= 0 && marker.index < count && (
              <g>
                <line x1={x(marker.index)} x2={x(marker.index)} y1={PAD.top - 4} y2={PAD.top + plotHeight} stroke='var(--color-portal-ring)' strokeWidth='1.5' />
                {/* El rótulo, a la derecha de la raya; si la raya va al final (hoy), a su izquierda, para que no se corte */}
                <text
                  x={x(marker.index) + (x(marker.index) > width - 110 ? -5 : 5)}
                  y={PAD.top + 6}
                  textAnchor={x(marker.index) > width - 110 ? 'end' : 'start'}
                  className='fill-portal-muted text-[10.5px] font-semibold'
                >
                  {marker.label}
                </text>
              </g>
            )}

            {band && (
              <path
                d={(() => {
                  const points = band.low.map((low, index) => ({ index, low, high: band.high[index] })).filter(point => point.low !== null && point.high !== null)
                  if (!points.length) return ''
                  const upper = points.map(point => `${x(point.index).toFixed(1)},${y(point.high as number).toFixed(1)}`)
                  const lower = [...points].reverse().map(point => `${x(point.index).toFixed(1)},${y(point.low as number).toFixed(1)}`)
                  return `M${upper.join('L')}L${lower.join('L')}Z`
                })()}
                fill='var(--an-band)'
              />
            )}

            {series.map(item => (
              <path
                key={item.key}
                d={pathOf(item.values, x, y)}
                fill='none'
                stroke={item.color}
                strokeWidth='2'
                strokeLinejoin='round'
                strokeLinecap='round'
                strokeDasharray={item.dashed ? '6 5' : undefined}
              />
            ))}

            {/* Un punto suelto (sin vecinos) no se vería como línea: va con su marca */}
            {series.map(item =>
              item.values.map((value, index) => {
                const lonely = value !== null && (index === 0 || item.values[index - 1] === null) && (index === count - 1 || item.values[index + 1] === null)
                return lonely ? <circle key={`${item.key}-${index}`} cx={x(index)} cy={y(value as number)} r='3.5' fill={item.color} /> : null
              }),
            )}

            {ends.map(item => (
              <text key={item.key} x={x(count - 1) + 8} y={item.y + 4} className='fill-portal-ink text-[11.5px] font-medium'>
                <tspan fill={item.color}>● </tspan>
                {item.name.length > END_NAME_CHARS ? `${item.name.slice(0, END_NAME_CHARS - 1)}…` : item.name}
                <tspan dx='6' className='font-plex-mono font-semibold'>{item.text}</tspan>
              </text>
            ))}

            {highlightPoint && (
              <circle cx={highlightPoint.x} cy={highlightPoint.y} r='5.5' fill={series[0].color} stroke='var(--color-portal-surface)' strokeWidth='2.5' />
            )}

            {active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={PAD.top + plotHeight} stroke='var(--color-portal-ink)' strokeOpacity='0.35' strokeWidth='1' />
                {series.map(item => {
                  const value = item.values[active]
                  return value === null || !Number.isFinite(value) ? null : (
                    <circle key={item.key} cx={x(active)} cy={y(value)} r='4.5' fill={item.color} stroke='var(--color-portal-surface)' strokeWidth='2' />
                  )
                })}
              </g>
            )}
          </svg>
        )}

        {/* El rótulo del punto señalado, a su lado (a la izquierda si no cabe a la derecha) */}
        {highlightPoint && active === null && (
          <span
            className='pointer-events-none absolute z-[5] -translate-y-1/2 whitespace-nowrap rounded-lg bg-portal-ink px-2 py-1 text-[11.5px] font-semibold text-portal-page'
            style={highlightPoint.x > width - 190 ? { right: width - highlightPoint.x + 12, top: highlightPoint.y } : { left: highlightPoint.x + 12, top: highlightPoint.y }}
          >
            {highlight?.label}
          </span>
        )}

        {active !== null && width > 0 && (
          <div
            role='status'
            className='pointer-events-none absolute top-1 z-10 w-max max-w-[260px] rounded-lg bg-portal-ink px-2.5 py-1.5 text-xs text-portal-page shadow-lg'
            style={flip ? { right: width - tooltipLeft + 12 } : { left: tooltipLeft + 12 }}
          >
            <span className='block font-semibold'>{labels[active]}</span>
            {series.map(item => (
              <span key={item.key} className='flex items-center gap-1.5 opacity-95'>
                <span aria-hidden='true' className='inline-block h-2 w-2 flex-none rounded-full' style={{ background: item.color }} />
                {series.length > 1 || band ? `${item.name}: ` : ''}
                {item.values[active] === null || item.values[active] === undefined ? '—' : format(item.values[active] as number)}
              </span>
            ))}
            {band && band.low[active] !== null && band.high[active] !== null && (
              <span className='block opacity-80'>{`${band.name}: ${format(band.low[active] as number)} – ${format(band.high[active] as number)}`}</span>
            )}
          </div>
        )}
      </div>
    </figure>
  )
}
