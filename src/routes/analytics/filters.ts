import { addDays, daysBetween, monthEnd, monthStart } from './format'

/*  LOS RANGOS DE DÍAS DE LA ANALÍTICA (sin React)
 *
 *  Los atajos («últimos 30 días», «este mes»…) se resuelven contra el día operativo de hoy. La API acepta hasta
 *  MAX_RANGE_DAYS de una vez.
 */

export const MAX_RANGE_DAYS = 400

export const RANGE_PRESETS = ['7d', '30d', '90d', 'month', 'lastMonth', 'year', '12m'] as const
export type RangePreset = (typeof RANGE_PRESETS)[number] | 'custom'

export function presetRange(preset: Exclude<RangePreset, 'custom'>, today: string): { from: string; to: string } {
  switch (preset) {
    case '7d': return { from: addDays(today, -6), to: today }
    case '30d': return { from: addDays(today, -29), to: today }
    case '90d': return { from: addDays(today, -89), to: today }
    case 'month': return { from: monthStart(today), to: today }
    case 'lastMonth': {
      const last = addDays(monthStart(today), -1)
      return { from: monthStart(last), to: monthEnd(last.slice(0, 7)) }
    }
    case 'year': return { from: `${today.slice(0, 4)}-01-01`, to: today }
    case '12m': return { from: addDays(today, -364), to: today }
  }
}

// presetOf = «qué atajo es ese rango», o 'custom'
export function presetOf(from: string, to: string, today: string): RangePreset {
  return RANGE_PRESETS.find(preset => {
    const range = presetRange(preset, today)
    return range.from === from && range.to === to
  }) ?? 'custom'
}

// validRange = «el rango se puede pedir»: en orden y dentro del tope
export const validRange = (from: string, to: string) => from <= to && daysBetween(from, to) <= MAX_RANGE_DAYS
