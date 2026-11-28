import { useEffect, useState, type RefObject } from 'react'

/*  QUÉ DÍA DEL MURO ESTÁ ARRIBA DE LA PANTALLA, Y SI SE ESTÁ DESPLAZANDO (para la regla de días del móvil: DayRuler)
 *
 *  Mira, al desplazarse la página, los días de la línea de tiempo (los elementos con data-day, que pone WallTimeline)
 *  y se queda con el último cuya cabecera ya pasó por debajo de la barra fija del portal. `scrolling` es true mientras
 *  se desplaza y hasta CALM_MS después: la regla se abre y enseña su burbuja mientras tanto.
 *
 *  @param container  lo que envuelve la línea de tiempo
 *  @param enabled    si se mira (en el móvil y con alertas); si no, no escucha nada
 */

// TOP_OFFSET = «la altura bajo la que un día cuenta como el de arriba»: la barra del portal (64) y un margen
const TOP_OFFSET = 88
// CALM_MS = «cuánto después de parar se da por quieto»
const CALM_MS = 900

export function useDayTracking(container: RefObject<HTMLElement | null>, enabled: boolean) {
  const [current, setCurrent] = useState(0)
  const [scrolling, setScrolling] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let frame = 0
    let calm = 0
    const measure = () => {
      frame = 0
      const element = container.current
      if (!element) return
      let index = 0
      element.querySelectorAll<HTMLElement>('[data-day]').forEach(day => {
        if (day.getBoundingClientRect().top <= TOP_OFFSET) index = Number(day.dataset.day)
      })
      setCurrent(index)
    }
    const onScroll = () => {
      setScrolling(true)
      window.clearTimeout(calm)
      calm = window.setTimeout(() => setScrolling(false), CALM_MS)
      if (!frame) frame = requestAnimationFrame(measure)
    }
    frame = requestAnimationFrame(measure)
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      cancelAnimationFrame(frame)
      window.clearTimeout(calm)
    }
  }, [container, enabled])

  return { current, scrolling }
}
