/*  LOS COLORES DE LAS SERIES Y DEL MAPA DE CALOR (los valores viven en analytics.css, por tema)
 *
 *  seriesColor(i) da el color de la serie i en ORDEN FIJO: el que pinta varias series se lo pide por el puesto de la
 *  entidad en una lista estable (los años en orden, los locales elegidos en su orden), nunca por su valor. Pasada la
 *  octava, no hay más colores: lo que sobra va a «Otros» o a la tabla.
 */

export const MAX_SERIES = 8

export const seriesColor = (index: number) => `var(--an-s${(index % MAX_SERIES) + 1})`

// OTHER_COLOR = «el gris de "Otros"»: no es una serie más
export const OTHER_COLOR = 'var(--color-portal-muted)'

export const HEAT_STEPS = 7

// heatStep = «en qué paso del mapa de calor cae un valor», 0 (nada) a HEAT_STEPS
export const heatStep = (value: number, max: number) => (value <= 0 || max <= 0 ? 0 : Math.max(1, Math.ceil((value / max) * HEAT_STEPS)))

export const heatColor = (step: number) => `var(--an-heat-${step})`

// heatInk = «el color del texto sobre un paso»: oscuro sobre los claros, claro sobre los oscuros (en oscuro, al revés:
// la rampa va de oscuro a claro)
export const heatInk = (step: number, dark: boolean) => {
  const light = dark ? step <= 4 : step >= 4
  return light ? 'var(--an-heat-ink-light)' : 'var(--an-heat-ink-dark)'
}
