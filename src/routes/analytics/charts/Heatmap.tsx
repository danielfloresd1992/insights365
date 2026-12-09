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
 *  @param margins        en los bordes, una barra por columna (arriba) y otra por fila (a la derecha), con su cifra:
 *                        { columns, rows, format, columnName, rowName }. Son otra medida que las casillas (el total de
 *                        cada hora, el promedio de cada día), por eso van en gris y no en la rampa del mapa.
 *  @param mark           [fila, columna] de la casilla que se señala (la más llena), con un aro
 */
type HeatmapMargins = { columns: number[]; rows: (number | null)[]; format: (value: number) => string; columnName: string; rowName: string }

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
  margins?: HeatmapMargins
  mark?: [number, number] | null
}

// SIDE = «el ancho de la barra de cada fila, a la derecha»; TOP = «el alto de la barra de cada columna, arriba»
const SIDE = 84
const TOP = 48

export default function Heatmap({ rows, columns, values, cellLabel, format, label, legend, showValues = false, columnTick = () => true, margins, mark = null }: HeatmapProps) {
  const dark = useAppSelector(state => state.preferences.theme) === 'dark'
  const [active, setActive] = useState<[number, number] | null>(null)
  const titleId = useId()
  const max = Math.max(0, ...values.flat())
  const side = margins ? SIDE : 0
  const columnMax = margins ? Math.max(0, ...margins.columns) : 0
  const rowMax = margins ? Math.max(0, ...margins.rows.map(value => value ?? 0)) : 0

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
          className={`relative grid gap-[2px] rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-portal-ink ${margins ? 'min-w-[720px]' : 'min-w-[640px]'}`}
          style={{ gridTemplateColumns: `52px repeat(${columns.length}, minmax(0, 1fr))${margins ? ` ${SIDE}px` : ''}` }}
        >
          {/* Arriba, la barra de cada columna (el total de cada hora) */}
          {margins && (
            <>
              <span aria-hidden='true' />
              {columns.map((column, index) => {
                const value = margins.columns[index] ?? 0
                return (
                  <span key={column} className='flex items-end' style={{ height: TOP }} title={`${margins.columnName} ${column}: ${margins.format(value)}`}>
                    <span aria-hidden='true' className='w-full rounded-t-[3px] bg-portal-ring' style={{ height: columnMax ? `${Math.max(4, (value / columnMax) * 100)}%` : 0 }} />
                  </span>
                )
              })}
              <span aria-hidden='true' />
            </>
          )}
          <span aria-hidden='true' />
          {columns.map((column, index) => (
            <span key={column} aria-hidden='true' className='pb-1 text-center font-plex-mono text-[10.5px] text-portal-muted'>
              {columnTick(index) ? column : ''}
            </span>
          ))}
          {margins && <span aria-hidden='true' />}
          {rows.map((row, rowIndex) => {
            const total = margins?.rows[rowIndex] ?? null
            return (
              <div key={row} className='contents'>
                <span aria-hidden='true' className='flex items-center pr-2 text-[12px] font-medium text-portal-muted'>{row}</span>
                {columns.map((column, columnIndex) => {
                  const value = values[rowIndex]?.[columnIndex] ?? 0
                  const step = heatStep(value, max)
                  const on = active?.[0] === rowIndex && active?.[1] === columnIndex
                  const marked = !on && mark?.[0] === rowIndex && mark?.[1] === columnIndex
                  return (
                    <span
                      key={column}
                      aria-hidden='true'
                      onPointerEnter={() => setActive([rowIndex, columnIndex])}
                      className={`relative flex h-8 items-center justify-center rounded-[4px] font-plex-mono text-[10px] tabular-nums ${on ? 'z-10 outline-2 outline-offset-1 outline-portal-ink' : ''} ${marked ? 'z-[5] shadow-[inset_0_0_0_2px_var(--color-portal-ink)]' : ''}`}
                      style={{ background: heatColor(step), color: heatInk(step, dark) }}
                    >
                      {showValues && value > 0 ? format(value) : ''}
                    </span>
                  )
                })}
                {/* A la derecha, la barra de cada fila (el promedio de cada día) */}
                {margins && (
                  <span className='flex min-w-0 items-center gap-1.5 pl-2' title={total === null ? undefined : `${margins.rowName} ${row}: ${margins.format(total)}`}>
                    <span aria-hidden='true' className='h-2.5 flex-none rounded-r-[3px] bg-portal-ring' style={{ width: rowMax && total ? Math.max(3, (total / rowMax) * 36) : 0 }} />
                    <span aria-hidden='true' className='truncate font-plex-mono text-[10.5px] text-portal-muted'>{total === null ? '—' : margins.format(total)}</span>
                  </span>
                )}
              </div>
            )
          })}

          {active && (
            <div
              role='status'
              className='pointer-events-none absolute z-20 w-max max-w-[240px] -translate-x-1/2 rounded-lg bg-portal-ink px-2.5 py-1.5 text-xs text-portal-page shadow-lg'
              style={{
                left: `calc(52px + (100% - 52px - ${side}px) * ${(active[1] + 0.5) / columns.length})`,
                top: `${(active[0] + 1) * 34 + 22 + (margins ? TOP + 2 : 0)}px`,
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
