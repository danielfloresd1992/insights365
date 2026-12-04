import { isAxiosError } from 'axios'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/*  PEDIR ALGO A LA API Y RECORDARLO UN RATO
 *
 *  Cada pestaña de la analítica pide lo suyo con una clave (los locales, los días, el turno…). Lo que llega se guarda en
 *  memoria CACHE_TTL_MS: pasar de «Resumen» a «Locales» y volver no pide nada otra vez, porque las dos leen lo mismo.
 *  Mientras llega lo nuevo se sigue enseñando lo de antes (stale = true): la pantalla lo atenúa en vez de quedarse en
 *  blanco. Un cambio de clave cancela la petición en curso.
 *
 *  @param key   qué se pide; null = nada todavía
 *  @param load  cómo se pide (con la señal para cancelarlo)
 */

const CACHE_TTL_MS = 3 * 60 * 1000
const CACHE_MAX = 40
const CACHE = new Map<string, { at: number; data: unknown }>()

const fresh = (key: string) => {
  const hit = CACHE.get(key)
  return hit && Date.now() - hit.at < CACHE_TTL_MS ? hit : null
}

// State = «lo último que llegó, y de qué clave», y «el último fallo, y de qué clave»
type State<T> = { key: string | null; data: T | null; failed: { key: string; message: string } | null }

// Resource = «lo que devuelve useResource», para pasarlo a una vista
export type Resource<T> = { data: T | null; stale: boolean; loading: boolean; error: string | null; reload: () => void }

export function useResource<T>(key: string | null, load: (signal: AbortSignal) => Promise<T>): Resource<T> {
  const { t } = useTranslation()
  const [state, setState] = useState<State<T>>({ key: null, data: null, failed: null })
  const [attempt, setAttempt] = useState(0)
  const loadRef = useRef(load)
  useEffect(() => {
    loadRef.current = load
  })

  // hit = «lo que ya estaba en memoria para esta clave»: se enseña sin esperar ni pedir nada. Se mira una vez por clave
  // (y por reintento), para que no caduque a media pantalla
  const hit = useMemo(() => (key && attempt >= 0 ? fresh(key) : null), [key, attempt])

  useEffect(() => {
    if (!key || hit) return
    const controller = new AbortController()
    loadRef.current(controller.signal)
      .then(data => {
        if (CACHE.size >= CACHE_MAX) CACHE.delete(CACHE.keys().next().value as string)
        CACHE.set(key, { at: Date.now(), data })
        setState({ key, data, failed: null })
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return
        let message = t('analytics.error.unknown')
        if (isAxiosError(error)) {
          const status = error.response?.status
          const apiMessage = (error.response?.data as { message?: string } | undefined)?.message
          if (!error.response) message = error.code === 'ECONNABORTED' ? t('analytics.error.timeout') : t('analytics.error.network')
          else if (status === 401) message = t('analytics.error.session')
          else if (status === 403) message = t('analytics.error.forbidden')
          else if (status === 404) message = t('analytics.error.notDeployed')
          else if (status === 400 && apiMessage) message = apiMessage
          else message = t('analytics.error.status', { status })
        }
        setState(previous => ({ ...previous, failed: { key, message } }))
      })
    return () => controller.abort()
  }, [key, hit, attempt, t])

  const reload = useCallback(() => {
    if (key) CACHE.delete(key)
    setState(previous => ({ ...previous, failed: null }))
    setAttempt(value => value + 1)
  }, [key])

  const data = hit ? (hit.data as T) : state.data
  const error = key && state.failed?.key === key ? state.failed.message : null
  return {
    data,
    // stale = «lo que se ve es de otra pregunta»: llega lo nuevo
    stale: !hit && data !== null && state.key !== key,
    loading: !!key && !hit && state.key !== key && !error,
    error,
    reload,
  }
}
