/*  LOS DOS TIPOS DE AVISO DE LA CAMPANA: la demora y la incidencia
 *
 *  Cada uno con su icono y su color: la demora con su reloj, en el rojo de la familia «Demoras»; la incidencia con su
 *  triángulo, en azul (--alert-incident, index.css), para que no se confundan aunque no se distinga el color. Lo usan
 *  la campana (Inbox) y el recuadro de la alerta en el croquis (TablesViewer).
 */

export type AlertKind = { icon: string; color: string; labelKey: string }

export const ALERT_KINDS: Record<'delay' | 'incident', AlertKind> = {
  delay: { icon: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z', color: 'var(--family-demoras)', labelKey: 'inbox.category.delay' },
  incident: {
    icon: 'M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z',
    color: 'var(--alert-incident)',
    labelKey: 'inbox.category.incident',
  },
}

// alertKindOf = «el tipo de un aviso por su categoría»: lo que no es una incidencia, como demora
export const alertKindOf = (category: string | null | undefined): AlertKind => (category === 'incident' ? ALERT_KINDS.incident : ALERT_KINDS.delay)
