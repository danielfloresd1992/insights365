import { http } from '@/libs/http'

/*  LA ANALÍTICA DE LAS ROTACIONES, CONTRA LA API (api_jarvis365, rotationAnalytics)
 *
 *  Cinco lecturas, todas con sesión y filtradas por el acceso de quien entra (pedir un local que no puede ver: 403):
 *  - GET /rotation/analytics          el tablero de un rango: totales, días, mapa de calor, duraciones, locales, platos…
 *  - GET /rotation/analytics/history  cada mes de varios años, desde los informes diarios y desde las rotaciones
 *  - GET /rotation/analytics/forecast las predicciones: próximos días, cómo acaban este mes y el siguiente
 *  - GET /rotation/analytics/alerts   las alertas aprobadas del rango, por categoría, alerta, local, día y hora
 *  - GET /rotation/analytics/query    la consulta a medida
 *  Los días son operativos (08:00 a 07:00), AAAA-MM-DD. Las duraciones llegan en segundos. Un año de rotaciones de
 *  muchos locales tarda: estas peticiones esperan más que las demás (TIMEOUT_MS).
 */

const TIMEOUT_MS = 90_000

export type Shift = 'day' | 'night'

// AnalyticsScope = «de qué locales y días se pregunta»: sin locales (null), todos los de quien entra
export type AnalyticsScope = { establishments: string[] | null; from: string; to: string; shift: Shift | null }

const scopeParams = ({ establishments, from, to, shift }: AnalyticsScope) => ({
  establishments: establishments?.length ? establishments.join(',') : undefined,
  from,
  to,
  shift: shift ?? undefined,
})

// DurationStats = «el resumen de unas duraciones», en segundos (null sin datos)
export type DurationStats = { n: number; avg: number | null; median: number | null; p90: number | null; min?: number | null; max?: number | null }

export type IncidentCounts = {
  firstAttention: number
  cleaning: number
  preparation: number
  earlyMark: number
  firstAttentionWarning: number
  cleaningWarning: number
}

// EstablishmentAnalytics = «un local en el rango»; `daily` va alineado con AnalyticsData.daily
export type EstablishmentAnalytics = {
  _id: string
  name: string
  franchise: string
  rotations: number
  takeOut: number
  processes: number
  activeDays: number
  perActiveDay: number | null
  daily: number[]
  firstAttention: DurationStats
  cleaning: DurationStats
  occupancy: DurationStats
  preparation: DurationStats
  processesPerRotation: number | null
  touches: number
  touchesPerRotation: number | null
  firstTouchRate: number | null
  otherTouchRate: number | null
  incidents: IncidentCounts
  delayRate: number | null
  abandoned: number
  recovered: number
  peakHour: number | null
}

export type DishAnalytics = {
  dishType: string
  processes: number
  preparation: DurationStats
  kitchen: DurationStats
  delivery: DurationStats
  total: DurationStats
  preparationDelays: number
  earlyMarks: number
  preparationDelayRate: number | null
}

// ReportVolume = «las rotaciones según el resumen de los informes diarios» (api_jarvis365, reportVolume). `daily` va
// alineado con AnalyticsData.daily: null = ese día no hay informe (no se sabe; no es cero), y `reports` dice cuántos
// informes hubo cada día. Con turno, solo los informes de ese turno
export type ReportVolume = {
  daily: (number | null)[]
  reports: number[]
  rotations: number
  activeDays: number
  perActiveDay: number | null
  peakDay: { day: string; rotations: number } | null
  previous: { rotations: number; activeDays: number }
}

export type AnalyticsData = {
  from: string
  to: string
  days: number
  shift: Shift | null
  scope: { establishments: number }
  totals: {
    rotations: number
    takeOut: number
    processes: number
    touches: number
    firstTouches: number
    otherTouches: number
    open: number
    delayedRotations: number
    activeDays: number
    perDay: number
    perActiveDay: number | null
    firstTouchRate: number | null
    otherTouchRate: number | null
    processesPerRotation: number | null
    delayRate: number | null
  }
  previous: { from: string; to: string; rotations: number; firstTouches: number; delayed: number; activeDays: number }
  daily: { day: string; rotations: number; takeOut: number }[]
  heatmap: number[][]
  hourly: number[]
  weekday: number[]
  weekdayAverage: (number | null)[]
  peak: { hour: number | null; weekday: number | null; day: { day: string; rotations: number } | null }
  shifts: { day: number; night: number; none: number }
  durations: { firstAttention: DurationStats; cleaning: DurationStats; occupancy: DurationStats }
  stages: { preparation: DurationStats; kitchen: DurationStats; delivery: DurationStats; total: DurationStats }
  dishes: DishAnalytics[]
  incidents: {
    totals: IncidentCounts & { abandoned: number; recovered: number }
    rates: { firstAttention: number | null; cleaning: number | null; preparation: number | null; earlyMark: number | null }
    daily: ({ day: string } & IncidentCounts)[]
  }
  establishments: EstablishmentAnalytics[]
  tables: { establishment: string; establishmentName: string; table: string; rotations: number; occupancy: DurationStats }[]
  managers: { establishment: string; establishmentName: string; name: string; touches: number; rotations: number }[]
  // reports = «las rotaciones del resumen de los informes»: null si la API no pudo leerlos; falta en una API anterior
  reports?: ReportVolume | null
}

/** El tablero de un rango de días. */
export async function getAnalytics(scope: AnalyticsScope, signal?: AbortSignal): Promise<AnalyticsData> {
  const response = await http.get<AnalyticsData>('/rotation/analytics', { params: scopeParams(scope), signal, timeout: TIMEOUT_MS })
  return response.data
}


// Monthly = «12 meses por año», con las claves de año como texto
export type Monthly = {
  years: string[]
  total: Record<string, number[]>
  reports: Record<string, number[]>
  byEstablishment: { _id: string; years: Record<string, number[]> }[]
}

export type HistoryData = {
  years: number[]
  reports: Monthly
  rotations: Monthly
  establishments: { _id: string; name: string; franchise: string }[]
}

/** Cada mes de esos años, desde los informes diarios y desde las rotaciones. */
export async function getHistory(establishments: string[] | null, years: number[], signal?: AbortSignal): Promise<HistoryData> {
  const response = await http.get<HistoryData>('/rotation/analytics/history', {
    params: { establishments: establishments?.length ? establishments.join(',') : undefined, years: years.join(',') },
    signal,
    timeout: TIMEOUT_MS,
  })
  return response.data
}


export type ForecastPoint = { day: string; value: number; low: number; high: number; peakHours?: { hour: number; share: number; expected: number }[] }
export type MonthProjection = { month: string; daysInMonth: number; elapsed: number; actual: number; projected: number; low: number; high: number }
export type ForecastUnavailable = 'empty' | 'history' | 'stale'

export type ForecastData = {
  today: string
  horizon: number
  available: boolean
  reason?: ForecastUnavailable
  days?: number
  history: { day: string; value: number; partial?: boolean }[]
  model?: { window: number; lastDay: string; level: number; trendPerWeek: number; weekdayFactors: number[]; sd: number; points: ForecastPoint[] }
  month?: MonthProjection
  nextMonth?: MonthProjection
  previousMonth: { month: string; total: number } | null
  nextWeek?: number
  backtest?: { days: number; wape: number; accuracy: number; coverage: number } | null
  hourProfile: number[][]
  establishments: {
    _id: string
    name: string
    franchise: string
    available: boolean
    reason: ForecastUnavailable | null
    month: MonthProjection | null
    nextMonth: MonthProjection | null
    previousMonth: { month: string; total: number } | null
    nextWeek: number | null
    trendPerWeek: number | null
    accuracy: number | null
  }[]
}

/** Las predicciones de esos locales (todos juntos y cada uno). */
export async function getForecast(establishments: string[] | null, horizon: number, signal?: AbortSignal): Promise<ForecastData> {
  const response = await http.get<ForecastData>('/rotation/analytics/forecast', {
    params: { establishments: establishments?.length ? establishments.join(',') : undefined, horizon },
    signal,
    timeout: TIMEOUT_MS,
  })
  return response.data
}


export type AlertsData = {
  from: string
  to: string
  total: number
  daily: { day: string; n: number }[]
  hourly: number[]
  categories: { category: string; n: number }[]
  alerts: { _id: string | null; name: string | null; nameEn: string | null; category: string; n: number }[]
  establishments: { _id: string; name: string; franchise: string; n: number; categories: Record<string, number> }[]
}

/** Las alertas aprobadas del rango. */
export async function getAlerts(scope: AnalyticsScope, signal?: AbortSignal): Promise<AlertsData> {
  const response = await http.get<AlertsData>('/rotation/analytics/alerts', { params: scopeParams(scope), signal, timeout: TIMEOUT_MS })
  return response.data
}


// LAS CONSULTAS A MEDIDA: las piezas, las mismas claves que QUERY_METRICS y QUERY_DIMENSIONS de la API
export const QUERY_METRICS = {
  rotations: { unit: 'rotation', kind: 'count' },
  firstAttention: { unit: 'rotation', kind: 'duration' },
  cleaning: { unit: 'rotation', kind: 'duration' },
  occupancy: { unit: 'rotation', kind: 'duration' },
  touchesPerRotation: { unit: 'rotation', kind: 'ratio' },
  firstTouchRate: { unit: 'rotation', kind: 'rate' },
  processesPerRotation: { unit: 'rotation', kind: 'ratio' },
  firstAttentionDelays: { unit: 'rotation', kind: 'count' },
  cleaningDelays: { unit: 'rotation', kind: 'count' },
  warnings: { unit: 'rotation', kind: 'count' },
  delayRate: { unit: 'rotation', kind: 'rate' },
  abandoned: { unit: 'rotation', kind: 'count' },
  recovered: { unit: 'rotation', kind: 'count' },
  processes: { unit: 'process', kind: 'count' },
  preparation: { unit: 'process', kind: 'duration' },
  kitchen: { unit: 'process', kind: 'duration' },
  delivery: { unit: 'process', kind: 'duration' },
  orderToDelivery: { unit: 'process', kind: 'duration' },
  preparationDelays: { unit: 'process', kind: 'count' },
  earlyMarks: { unit: 'process', kind: 'count' },
  preparationDelayRate: { unit: 'process', kind: 'rate' },
  touches: { unit: 'touch', kind: 'count' },
} as const

export type QueryMetric = keyof typeof QUERY_METRICS
export type QueryUnit = 'rotation' | 'process' | 'touch'
export type QueryKind = 'count' | 'duration' | 'ratio' | 'rate'

export const QUERY_DIMENSIONS = ['day', 'week', 'month', 'year', 'weekday', 'hour', 'establishment', 'franchise', 'shift', 'table', 'dishType', 'manager'] as const
export type QueryDimension = (typeof QUERY_DIMENSIONS)[number]

// TIME_DIMENSIONS = «las que son tiempo»: se ordenan y se rellenan con los huecos
export const TIME_DIMENSIONS: QueryDimension[] = ['day', 'week', 'month', 'year', 'weekday', 'hour']

// dimensionFits = «se puede agrupar por esa dimensión esa medida»: por plato solo pedidos, por gerente solo toques
export const dimensionFits = (dimension: QueryDimension, metric: QueryMetric) =>
  dimension === 'dishType' ? QUERY_METRICS[metric].unit === 'process' : dimension === 'manager' ? QUERY_METRICS[metric].unit === 'touch' : true

export const QUERY_STATS: Record<QueryKind, string[]> = {
  count: ['total', 'perDay'],
  duration: ['median', 'avg', 'p90', 'min', 'max'],
  ratio: ['avg'],
  rate: ['pct'],
}

export type QueryTakeOut = 'auto' | 'include' | 'exclude' | 'only'

export type QuerySpec = {
  metric: QueryMetric
  groupBy: QueryDimension
  splitBy: QueryDimension | null
  stat: string | null
  weekdays: number[]
  hourFrom: number | null
  hourTo: number | null
  dishType: string
  takeOut: QueryTakeOut
}

// QueryLabel = «cómo se lee una clave»: un nombre de local, o una mesa / un gerente con su local; null = la escribe la pantalla
export type QueryLabel = string | { name: string; establishment: string } | null

export type QueryResult = {
  from: string
  to: string
  metric: QueryMetric
  unit: QueryUnit
  kind: QueryKind
  stat: string
  groupBy: QueryDimension
  splitBy: QueryDimension | null
  takeOut: QueryTakeOut
  total: { value: number | null; n: number }
  rows: { key: string; label: QueryLabel; value: number | null; n: number }[]
  series: { key: string; label: QueryLabel; values: (number | null)[]; n: number }[] | null
  truncated: { rows: boolean; series: boolean }
}

/** Una consulta a medida. */
export async function runQuery(scope: AnalyticsScope, spec: QuerySpec, signal?: AbortSignal, limit = 25): Promise<QueryResult> {
  const response = await http.get<QueryResult>('/rotation/analytics/query', {
    params: {
      ...scopeParams(scope),
      metric: spec.metric,
      groupBy: spec.groupBy,
      splitBy: spec.splitBy ?? undefined,
      stat: spec.stat ?? undefined,
      weekdays: spec.weekdays.length ? spec.weekdays.join(',') : undefined,
      hourFrom: spec.hourFrom ?? undefined,
      hourTo: spec.hourTo ?? undefined,
      dishType: spec.dishType.trim() || undefined,
      takeOut: spec.takeOut,
      limit,
    },
    signal,
    timeout: TIMEOUT_MS,
  })
  return response.data
}
