/*  LAS SEIS FAMILIAS DE ALERTAS DE «LO QUE SE VIGILA»
 *
 *  El catálogo de alertas que usan los operadores (Jarvis-express365) tiene doce categorías. Aquí van agrupadas en
 *  seis, con ejemplos que salen tal cual de ese catálogo, el color de cada grupo (de la paleta de Amazonas) y su icono.
 */

// WatchIcon = «el dibujo de cada grupo»
export type WatchIcon = 'clock' | 'guest' | 'staff' | 'dish' | 'checklist' | 'camera'

// WatchTile = «el color del icono de la tarjeta de un grupo en la portada» (pedido del usuario: el resto de la tarjeta
// lleva el mismo esquema en las seis —marfil, el degradado de Client365 abajo, verde lima claro y óxido, en el CSS de
// watch-card—, pero cada icono su propio color). De la paleta de la casa, la de Amazonas que comparten Jarvis365,
// Client365 e insights365: main (relleno y anillo), light (su brillo, para el degradado) y side (su grosor)
export type WatchTile = { main: string; light: string; side: string }

// color es el de la familia en el resto del portal (muro de alertas, secciones)
export type WatchGroup = {
  id: string
  name: string
  examples: string
  color: string
  icon: WatchIcon
  // alerts = «las alertas de la frase de ejemplos, una por una»: las que pasan en vivo por la tarjeta
  alerts: string[]
  tile: WatchTile
}

// WATCH_GROUPS = «los seis grupos de alertas, con ejemplos del catálogo real»
export const WATCH_GROUPS: WatchGroup[] = [
  {
    id: 'demoras',
    name: 'Demoras',
    examples: 'Primera atención, limpieza de mesa, servicio, preparación del plato y entrega.',
    color: '#d03b3b',
    icon: 'clock',
    alerts: ['Primera atención', 'Limpieza de mesa', 'Servicio', 'Preparación del plato', 'Entrega'],
    // el rojo crítico de las alertas (--color-jx-critico)
    tile: { main: '#d03b3b', light: '#e46a5f', side: '#a52a26' },
  },
  {
    id: 'clientes',
    name: 'Clientes',
    examples: 'Cliente sin ser ubicado por el host, cliente que pide atención, posible reclamo.',
    color: '#d9a441',
    icon: 'guest',
    alerts: ['Cliente sin ser ubicado por el host', 'Cliente que pide atención', 'Posible reclamo'],
    // el ocre de la casa (--color-jx-ocre)
    tile: { main: '#d9a441', light: '#eac46f', side: '#a87a22' },
  },
  {
    id: 'personal',
    name: 'Personal',
    examples: 'Empleado sin uniforme, sin actividad, conversando o fuera de su área.',
    color: '#2f2a1e',
    icon: 'staff',
    alerts: ['Empleado sin uniforme', 'Sin actividad', 'Conversando o fuera de su área'],
    // el salvia de la casa (PALETTE.sage): en el portal la familia va en la tinta, que no tiene color
    tile: { main: '#4f6b57', light: '#7c9884', side: '#34483a' },
  },
  {
    id: 'comida',
    name: 'Comida y devoluciones',
    examples: 'Alimento expuesto, manipulación sin guantes, platos y pedidos devueltos.',
    color: '#b5763b',
    icon: 'dish',
    alerts: ['Alimento expuesto', 'Manipulación sin guantes', 'Platos devueltos', 'Pedidos devueltos'],
    // el tabaco de la casa (--color-jx-tabaco)
    tile: { main: '#b5763b', light: '#cf9a62', side: '#83521f' },
  },
  {
    id: 'protocolo',
    name: 'Protocolo',
    examples: 'Mesa ocupada sin limpiar, orden tomada antes de tiempo, valet parking.',
    color: '#88847f',
    icon: 'checklist',
    alerts: ['Mesa ocupada sin limpiar', 'Orden tomada antes de tiempo', 'Valet parking'],
    // el verde de la marca (--color-jx-verde, con su verde de barra): en el portal la familia va en gris
    tile: { main: '#29c50c', light: '#5bd640', side: '#1c8c08' },
  },
  {
    id: 'local',
    name: 'Local y cámaras',
    examples: 'Puerta de cava abierta, área de host sola, basura acumulada, DVR sin conexión.',
    color: '#7d621b',
    icon: 'camera',
    alerts: ['Puerta de cava abierta', 'Área de host sola', 'Basura acumulada', 'DVR sin conexión'],
    // el chocolate de la casa (PALETTE.chocolate): en el portal la familia va en un oliva apagado
    tile: { main: '#9a4a26', light: '#bd6c45', side: '#6b2f15' },
  },
]

// ICON_PATHS = «el trazo de cada icono, en una caja de 24»
export const ICON_PATHS: Record<WatchIcon, string> = {
  clock: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  guest: 'M15 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM5 20a7 7 0 0 1 14 0',
  staff: 'M9 7a3 3 0 1 0 6 0 3 3 0 0 0-6 0ZM4 21v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1M12 15v6',
  dish: 'M4 15h16M6 15a6 6 0 0 1 12 0M12 7v2M3 19h18',
  checklist: 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  camera: 'M3 8a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8Zm12 3 6-3v8l-6-3',
}
