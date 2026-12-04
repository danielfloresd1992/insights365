import { useId, useState, type KeyboardEvent } from 'react'
import { useAppSelector } from '@/store/hooks'
import { HEAT_STEPS, heatColor, heatInk, heatStep } from './palette'

/*  UN MAPA DE CALOR (filas × columnas), hecho con una rejilla de CSS. Solo pinta.
 *
 *  Un solo tono de claro a oscuro, en siete pasos; una celda en cero va del color de la superficie, para que «nada» no
 *  parezca «poco». Al pasar el ratón por una celda —o con las flechas, con el mapa enfocado— sale su valor exacto. Con
 *  `showValues` cada celda lleva su cifra (si cabe). Debajo, la escala.
 *
 *  @param rows, columns  los rótulos (filas: días; columnas: horas)
 *  @param values         [fila][columna]
 *  @param cellLabel      el título del detalle de una celda
 *  @param format         cómo se escribe un valor
 */
type HeatmapProps = {
  rows: string[]
  columns: string[]
  values: number[][]
  cellLabel: (row: number, column: number) => string
  format: (value: number) => string
  label: string
  legend: { low: string; high: string }
  showValues?: boolean
  columnTick?: (column: number) => boolean
}

export default function Heatmap({ rows, columns, values, cellLabel, format, label, legend, showValues = false, columnTick = () => true }: HeatmapProps) {
  const dark = useAppSelector(state => state.preferences.theme) === 'dark'
  const [active, setActive] = useState<[number, number] | null>(null)
  const titleId = useId()
  const max = Math.max(0, ...values.flat())

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }
    if (event.key === 'Escape') return setActive(null)
    const move = moves[event.key]
    if (!move) return
    event.preventDefault()
    setActive(current => {
      const [row, column] = current ?? [0, 0]
      if (!current) return [0, 0]
      return [Math.min(rows.length - 1, Math.max(0, row + move[0])), Math.min(columns.length - 1, Math.max(0, column + move[1]))]
    })
  }

  return (
    <figure className='m-0 flex min-w-0 flex-col gap-3'>
      <figcaption id={titleId} className='sr-only'>{label}</figcaption>
      <div className='overflow-x-auto pb-1'>
        <div
          tabIndex={0}
          role='group'
          aria-labelledby={titleId}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className='relative grid min-w-[640px] gap-[2px] rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-portal-ink'
          style={{ gridTemplateColumns: `52px repeat(${columns.length}, minmax(0, 1fr))` }}
        >
          <span aria-hidden='true' />
          {columns.map((column, index) => (
            <span key={column} aria-hidden='true' className='pb-1 text-center font-plex-mono text-[10.5px] text-portal-muted'>
              {columnTick(index) ? column : ''}
            </span>
          ))}
          {rows.map((row, rowIndex) => (
            <div key={row} className='contents'>
              <span aria-hidden='true' className='flex items-center pr-2 text-[12px] font-medium text-portal-muted'>{row}</span>
              {columns.map((column, columnIndex) => {
                const value = values[rowIndex]?.[columnIndex] ?? 0
                const step = heatStep(value, max)
                const on = active?.[0] === rowIndex && active?.[1] === columnIndex
                return (
                  <span
                    key={column}
                    aria-hidden='true'
                    onPointerEnter={() => setActive([rowIndex, columnIndex])}
                    className={`relative flex h-8 items-center justify-center rounded-[4px] font-plex-mono text-[10px] tabular-nums ${on ? 'z-10 outline-2 outline-offset-1 outline-portal-ink' : ''}`}
                    style={{ background: heatColor(step), color: heatInk(step, dark) }}
                  >
                    {showValues && value > 0 ? format(value) : ''}
                  </span>
                )
              })}
            </div>
          ))}

          {active && (
            <div
              role='status'
              className='pointer-events-none absolute z-20 w-max max-w-[240px] -translate-x-1/2 rounded-lg bg-portal-ink px-2.5 py-1.5 text-xs text-portal-page shadow-lg'
              style={{
                left: `calc(52px + (100% - 52px) * ${(active[1] + 0.5) / columns.length})`,
                top: `${(active[0] + 1) * 34 + 22}px`,
              }}
            >
              <span className='block font-semibold'>{cellLabel(active[0], active[1])}</span>
              <span className='block opacity-90'>{format(values[active[0]]?.[active[1]] ?? 0)}</span>
            </div>
          )}
        </div>
      </div>

      {/* La escala: los siete pasos, de lo poco a lo mucho */}
      <div className='flex items-center gap-2 text-[11.5px] text-portal-muted' aria-hidden='true'>
        <span>{legend.low}</span>
        <span className='flex gap-[2px]'>
          {Array.from({ length: HEAT_STEPS + 1 }, (_, step) => (
            <span key={step} className='h-3 w-6 rounded-[3px]' style={{ background: heatColor(step) }} />
          ))}
        </span>
        <span>{legend.high}</span>
      </div>
    </figure>
  )
}
