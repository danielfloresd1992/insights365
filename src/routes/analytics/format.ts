/*  CÓMO SE ESCRIBE CADA COSA EN LA ANALÍTICA (sin React)
 *
 *  Los días son operativos (de 08:00 a 07:00, en Caracas) y van como 'AAAA-MM-DD'; las semanas empiezan el lunes y el
 *  día de la semana va de 0 (lunes) a 6 (domingo), como en la API. Los nombres de días y meses los pone Intl en el
 *  idioma del portal: no hace falta traducirlos. Las duraciones llegan en segundos.
 */

const DAY_MS = 86_400_000

// OPERATIONAL_HOURS = «las horas en el orden del día operativo»: de las 08 a las 07 del día siguiente
export const OPERATIONAL_HOURS = [...Array.from({ length: 16 }, (_, index) => index + 8), ...Array.from({ length: 8 }, (_, index) => index)]

const dayDate = (day: string) => new Date(`${day}T12:00:00Z`)
const toKey = (date: Date) => date.toISOString().slice(0, 10)

export const addDays = (day: string, days: number) => toKey(new Date(dayDate(day).getTime() + days * DAY_MS))

export function listDays(from: string, to: string): string[] {
  const days: string[] = []
  for (let day = from; day <= to; day = addDays(day, 1)) days.push(day)
  return days
}

export const daysBetween = (from: string, to: string) => Math.round((dayDate(to).getTime() - dayDate(from).getTime()) / DAY_MS) + 1

// weekdayOf = «0 lunes … 6 domingo»
export const weekdayOf = (day: string) => (dayDate(day).getUTCDay() + 6) % 7

// operationalToday = «el día operativo de ahora»: en Caracas, y antes de las 08:00 todavía es el de ayer
export function operationalToday(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now)
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? ''
  const day = `${part('year')}-${part('month')}-${part('day')}`
  return Number(part('hour')) < 8 ? addDays(day, -1) : day
}

export const monthStart = (day: string) => `${day.slice(0, 7)}-01`
export const monthEnd = (month: string) => {
  const [year, number] = month.split('-').map(Number)
  return `${month}-${String(new Date(Date.UTC(year, number, 0)).getUTCDate()).padStart(2, '0')}`
}

export const isDay = (value: string | null): value is string =>
  !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && toKey(dayDate(value)) === value


// ── Nombres ──

const formatters = new Map<string, Intl.DateTimeFormat>()
const dateFormat = (language: string, options: Intl.DateTimeFormatOptions) => {
  const key = `${language}|${JSON.stringify(options)}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' })
    formatters.set(key, formatter)
  }
  return formatter
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1)

// weekdayName = «el nombre del día de la semana», 0 lunes (el 30 de noviembre de 2026 es lunes)
export const weekdayName = (index: number, language: string, width: 'long' | 'short' = 'long') =>
  capitalize(dateFormat(language, { weekday: width }).format(new Date(Date.UTC(2026, 10, 30 + index, 12))))

// monthName = «el nombre del mes», 0 enero
export const monthName = (index: number, language: string, width: 'long' | 'short' = 'short') =>
  capitalize(dateFormat(language, { month: width }).format(new Date(Date.UTC(2026, index, 15, 12))).replace('.', ''))

// dayLabel = «4 dic»; con weekday, «vie 4 dic»; con year, «4 dic 2025»
export const dayLabel = (day: string, language: string, weekday = false, year = false) =>
  dateFormat(language, { ...(weekday ? { weekday: 'short' } : {}), day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).format(dayDate(day)).replace(/\./g, '')

// yearMatters = «hace falta decir el año»: el rango cruza de un año a otro, o no es el año de hoy
export const yearMatters = (from: string, to: string) => from.slice(0, 4) !== to.slice(0, 4) || to.slice(0, 4) !== operationalToday().slice(0, 4)

// rangeParts = «los dos extremos de un rango, como se leen»: «1 ene» y «9 dic» dentro del año de hoy; «1 ene» y
// «9 dic 2025» en otro año; «10 dic 2025» y «9 dic 2026» si cruza de año (sin el año en los dos, «10 dic – 9 dic» no
// dice cuál va primero)
export function rangeParts(from: string, to: string, language: string) {
  const crosses = from.slice(0, 4) !== to.slice(0, 4)
  return { from: dayLabel(from, language, false, crosses), to: dayLabel(to, language, false, yearMatters(from, to)) }
}

// AXIS_STEPS = «los pasos posibles de un eje de días», del más fino al más grueso: qué día abre cada tramo (weekdayOf
// 0 es lunes) y si su rótulo es el día («4 dic») o el mes («Dic»)
const AXIS_STEPS: { starts: (day: string) => boolean; month: boolean }[] = [
  { starts: () => true, month: false },
  { starts: day => weekdayOf(day) === 0, month: false },
  { starts: day => day.endsWith('-01') || day.endsWith('-16'), month: false },
  { starts: day => day.endsWith('-01'), month: true },
  { starts: day => day.endsWith('-01') && Number(day.slice(5, 7)) % 2 === 1, month: true },
  { starts: day => day.endsWith('-01') && Number(day.slice(5, 7)) % 3 === 1, month: true },
  { starts: day => day.endsWith('-01') && Number(day.slice(5, 7)) % 6 === 1, month: true },
  { starts: day => day.endsWith('-01-01'), month: true },
]
// AXIS_CHAR_PX, AXIS_GAP_PX = «lo que mide una letra del eje (11 px) y el aire mínimo entre dos rótulos»
const AXIS_CHAR_PX = 6.4
const AXIS_GAP_PX = 14

// dayAxis = «los rótulos de un eje de días que caben en `width` px»: prueba los pasos de AXIS_STEPS (cada día, cada
// lunes, quincenas, meses, cada dos meses, trimestres, semestres, años) y se queda con el más fino cuyos rótulos no se
// pisan. El año va en el primer rótulo y donde cambia, si importa (yearMatters). Devuelve uno por día (null = sin rótulo)
export function dayAxis(days: string[], language: string, width: number): (string | null)[] {
  const count = days.length
  if (count === 0) return []
  const withYear = yearMatters(days[0], days[count - 1])
  const x = (index: number) => (count <= 1 ? width / 2 : (index * width) / (count - 1))
  const fits = (marks: { index: number; text: string }[]) =>
    marks.every((mark, order) => order === 0 || x(mark.index) - x(marks[order - 1].index) >= ((marks[order - 1].text.length + mark.text.length) * AXIS_CHAR_PX) / 2 + AXIS_GAP_PX)

  const labelled = (step: (typeof AXIS_STEPS)[number]) => {
    let year = ''
    return days.flatMap((day, index) => {
      if (!step.starts(day)) return []
      const showYear = withYear && day.slice(0, 4) !== year
      year = day.slice(0, 4)
      const text = step.month ? `${monthName(Number(day.slice(5, 7)) - 1, language)}${showYear ? ` ${year}` : ''}` : dayLabel(day, language, false, showYear)
      return [{ index, text }]
    })
  }

  // El más fino que cabe con al menos dos rótulos; si ninguno (unos pocos días en muy poco ancho), el primero y el último
  const marks = AXIS_STEPS.map(labelled).find(list => list.length >= 2 && fits(list)) ?? [
    { index: 0, text: dayLabel(days[0], language, false, withYear) },
    ...(count > 1 ? [{ index: count - 1, text: dayLabel(days[count - 1], language, false, withYear) }] : []),
  ]
  const ticks: (string | null)[] = new Array(count).fill(null)
  marks.forEach(mark => { ticks[mark.index] = mark.text })
  return ticks
}

// monthKeyLabel = «nov 2026» de '2026-11'
export const monthKeyLabel = (key: string, language: string) => `${monthName(Number(key.slice(5, 7)) - 1, language)} ${key.slice(0, 4)}`

// hourLabel = «08:00»; hourRange = «08:00–09:00»
export const hourLabel = (hour: number) => `${String(hour).padStart(2, '0')}:00`
export const hourRange = (hour: number) => `${hourLabel(hour)}–${hourLabel((hour + 1) % 24)}`


// ── Números ──

const numberFormats = new Map<string, Intl.NumberFormat>()
export function formatNumber(value: number | null | undefined, language: string, digits = 0): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const key = `${language}|${digits}`
  let formatter = numberFormats.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(language, { maximumFractionDigits: digits, minimumFractionDigits: 0 })
    numberFormats.set(key, formatter)
  }
  return formatter.format(value)
}

// formatPercent = «55,6 %», con espacio duro: el % no se queda solo en otra línea
export const formatPercent = (value: number | null | undefined, language: string) => (value === null || value === undefined ? '—' : `${formatNumber(value, language, 1)} %`)

// formatSeconds = «45 s», «2 min 05 s», «1 h 05 min»; null es «—»
export function formatSeconds(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—'
  const total = Math.round(value)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (hours > 0) return `${hours} h ${String(minutes).padStart(2, '0')} min`
  if (minutes > 0) return seconds > 0 ? `${minutes} min ${String(seconds).padStart(2, '0')} s` : `${minutes} min`
  return `${seconds} s`
}

// formatClock = «2:05» (minutos:segundos) o «1:05:00», para los ejes de duraciones
export function formatClock(value: number): string {
  const total = Math.round(value)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}` : `${minutes}:${String(seconds).padStart(2, '0')}`
}

// Change = «cuánto cambió algo»: en % (o en puntos, para porcentajes) y hacia dónde
export type Change = { value: number; direction: 'up' | 'down' | 'flat' } | null

export function changeOf(current: number | null | undefined, previous: number | null | undefined, points = false): Change {
  if (current === null || current === undefined || previous === null || previous === undefined) return null
  if (!points && previous === 0) return null
  const value = points ? current - previous : ((current - previous) / previous) * 100
  const rounded = Math.round(value * 10) / 10
  return { value: rounded, direction: Math.abs(rounded) < 0.5 ? 'flat' : rounded > 0 ? 'up' : 'down' }
}

// formatChange = «+12,5 %», «−3,4 pts» o, si el periodo anterior casi no tenía nada (de 11 a 3105 es +28.127 %, que
// no dice nada), «×282»: cuántas veces lo de antes. El número y su unidad van con espacio duro, para no partirse.
export function formatChange(change: NonNullable<Change>, points: boolean, language: string) {
  if (!points && change.value >= 900) return `×${formatNumber(1 + change.value / 100, language, 0)}`
  return `${change.value > 0 ? '+' : ''}${formatNumber(change.value, language, 1)} ${points ? 'pts' : '%'}`
}

// linearTrend = «la línea de tendencia», la recta de Excel (mínimos cuadrados) sobre los días que tienen dato: un día
// sin informe (null) no cuenta. Va del primer día con dato al último; antes y después, null. Con menos de `min` días con
// dato no dice nada y devuelve null. Pedido del usuario (2026-12-09), para la gráfica de rotaciones por día
// 📥 Recibe:   [10, 12, null, 16], 2
// 📤 Devuelve: { values: [10, 12, 14, 16], perDay: 2 } (perDay, cuánto sube o baja por día). Nunca baja de cero
export function linearTrend(values: (number | null)[], min = 14) {
  const points = values.flatMap((value, index) => (value !== null && Number.isFinite(value) ? [{ x: index, y: value }] : []))
  if (points.length < Math.max(2, min)) return null
  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length
  const spread = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0)
  if (spread === 0) return null
  const perDay = points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0) / spread
  const first = points[0].x
  const last = points[points.length - 1].x
  return {
    values: values.map((_, index) => (index < first || index > last ? null : Math.max(0, meanY + perDay * (index - meanX)))),
    perDay,
  }
}

// movingAverage = «la media de los `size` días que acaban en cada uno»; null hasta tener `size`. Un día sin dato (null,
// un día sin informe) no cuenta como cero: la media es de los días que lo tienen, si son al menos la mitad
export const movingAverage = (values: (number | null)[], size = 7) =>
  values.map((_, index) => {
    if (index + 1 < size) return null
    const known = values.slice(index + 1 - size, index + 1).filter((value): value is number => value !== null)
    return known.length * 2 >= size ? known.reduce((sum, value) => sum + value, 0) / known.length : null
  })
