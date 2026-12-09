import type { CSSProperties } from 'react'
import { AMAZONAS_NIGHT } from '../landing.content'
import type { WatchTile } from '../rootSections/watchGroups'
import { HAIRS, PANTS, SHIRTS, SKINS } from './salaPeople'

/*  LOS COLORES DE «LO QUE VIGILAMOS» EN 3D (salaVigilada/): la Noche (elegida por el usuario el 2026-12-09 entre
 *  tres propuestas «a los estilos de la aplicación»: Noche, Marfil de la casa y Maqueta).
 *  La sección sigue al hero oscuro, en la noche del portal: la sala a última hora, con las lámparas encendidas, el
 *  suelo y el zócalo oscuros, bancos chocolate, la alfombra con filo ocre, y detrás la luz de la familia que toca.
 *  Aquí van juntos los de la escena (ScenePalette: luz, paredes, suelo, muebles, personas y la ficha de la alerta) y
 *  los de alrededor (SalaLook: la sección, el escenario, la capa de monitor, las familias y las alertas que pasan).
 */

// PlankTone = «el tono de las tablas»: cada una toma [mínimo, margen] de matiz, saturación y luz; grain y joint son
// «r, g, b» de la veta y de las juntas
export type PlankTone = {
  hue: [number, number]
  saturation: [number, number]
  lightness: [number, number]
  grain: string
  grainAlpha: number
  joint: string
  jointAlpha: number
}

// RugTone = «la alfombra»: lana, cenefa ancha, filo fino y el rombo apenas marcado
export type RugTone = { base: string; border: string; edge: string; motif: string }

// WindowTone = «lo que se ve por la ventana»: el cielo de arriba abajo, dos tonos de árboles y la acera
export type WindowTone = { sky: [string, string, string]; trees: [string, string]; street: string }

export type ScenePalette = {
  light: {
    exposure: number
    environment: number
    sky: string
    ground: string
    ambient: number
    sun: string
    sunIntensity: number
    // lamps = «cuánto lucen las lámparas de la sala» (1 = la intensidad de cada luz tal como está en salaRoom)
    lamps: number
  }
  floor: PlankTone
  walls: { plaster: string; plasterShade: string; wainscot: string; seam: string; trim: string; cap: string; concrete: string }
  // grain, veins = «cuánto se marcan la veta y las vetas» (1 = tal como se pintan en salaTextures)
  wood: { base: string; grain: number }
  marble: { base: string; veins: number }
  leather: { base: string; pores: [string, string] }
  rug: RugTone
  window: WindowTone
  paintings: { paper: string; line: string; colors: string[] }
  kitchen: { floor: string; wall: string; tile: string; grout: string }
  metals: { brass: string; steel: string; iron: string }
  details: {
    ceramic: string
    terracotta: string
    soil: string
    leaves: [string, string]
    menu: string
    napkin: string
    foods: string[]
    bottles: string[]
    mat: string
    cava: string
    camera: string
    screen: string
    mirror: string
    contact: string
    contactStrength: number
  }
  people: {
    skins: string[]
    hairs: string[]
    shirts: string[]
    pants: string[]
    shoes: string
    staff: { shirt: string; pants: string; apron: string }
    host: { shirt: string; pants: string }
    cook: { shirt: string; pants: string }
    bartender: { shirt: string; pants: string; apron: string }
  }
  // card = «la ficha de la alerta sobre la sala»; ring = «el borde del pin»
  card: { paper: string; ink: string; muted: string; shadow: string; ring: string }
}

export type SalaLook = {
  scene: ScenePalette
  // section = «el fondo de la sección»; vars = «las tintas de la sección» (--sala-ink, --sala-muted, …)
  section: CSSProperties
  vars: { ink: string; muted: string; kicker: string; focus: string; hover: string }
  // stage = «el escenario detrás de la sala»; glow = «la luz de la familia que toca sobre el escenario»: cuánta y
  // con qué forma (una máscara), para que cambie de color con una transición
  stage: CSSProperties
  glow: { opacity: number; mask: string }
  vignette: CSSProperties
  hud: CSSProperties
  // chipOn = «la familia que toca entre las seis»; feedRow, feedBar = «el fondo de las alertas que pasan y su raya»
  chipOn: (tile: WatchTile) => CSSProperties
  feedRow: string
  feedBar: (tile: WatchTile) => string
}

// soft = «el color de la familia apenas, sobre un fondo», para rellenos que no compiten con la tinta
const soft = (color: string, amount: number, over: string) => `color-mix(in oklab, ${color} ${amount}%, ${over})`

// SALA_LOOK = «los colores de la sala y de su sección»
export const SALA_LOOK: SalaLook = {
  scene: {
    light: { exposure: 1.0, environment: 0.24, sky: '#f0dcb8', ground: '#2a2218', ambient: 0.36, sun: '#ffd8a6', sunIntensity: 1.0, lamps: 2.3 },
    floor: { hue: [24, 8], saturation: [34, 10], lightness: [33, 9], grain: '30, 18, 8', grainAlpha: 1.2, joint: '18, 10, 4', jointAlpha: 0.6 },
    walls: { plaster: '#cdbb98', plasterShade: '160, 142, 112', wainscot: '#2a251c', seam: 'rgba(0, 0, 0, 0.6)', trim: '#4a4336', cap: AMAZONAS_NIGHT.page, concrete: AMAZONAS_NIGHT.soft },
    wood: { base: '#4a2e1c', grain: 1 },
    marble: { base: '#f3efe7', veins: 1 },
    leather: { base: '#813b1e', pores: ['rgba(40, 12, 4, 0.16)', 'rgba(220, 150, 110, 0.06)'] },
    rug: { base: '#3a342a', border: AMAZONAS_NIGHT.surface, edge: '#d9a441', motif: 'rgba(245, 240, 227, 0.07)' },
    window: { sky: ['#2a2b30', '#5a4632', '#2f2a21'], trees: ['rgba(30, 36, 26, 0.85)', 'rgba(48, 54, 36, 0.8)'], street: 'rgba(78, 64, 44, 0.95)' },
    paintings: { paper: '#f4ecda', line: '#2f2a1e', colors: ['#9a4a26', '#d9a441', '#4f6b57', '#6b4428', '#c8553d', '#7bbf2a'] },
    kitchen: { floor: '#8d8a84', wall: '#e9e6de', tile: '#f6f4ee', grout: '#b9b5ac' },
    metals: { brass: '#c9a25a', steel: '#d4d7da', iron: '#2b2925' },
    details: {
      ceramic: '#fbfaf6',
      terracotta: '#b5643c',
      soil: '#3b2a1c',
      leaves: ['#3f7a3a', '#5f9a48'],
      menu: AMAZONAS_NIGHT.surface,
      napkin: '#f4efe4',
      foods: ['#c8823d', '#7aa24a', '#f1e2bd', '#a8442b', '#e0b85a'],
      bottles: ['#8e4f1a', '#3d6a34', '#d6e0da', '#6b2a1c'],
      mat: AMAZONAS_NIGHT.soft,
      cava: '#27333a',
      camera: '#3a3631',
      screen: '#cfe9c4',
      mirror: '#d9dfe0',
      contact: '#2a1d10',
      contactStrength: 0.85,
    },
    people: {
      skins: SKINS,
      hairs: HAIRS,
      shirts: SHIRTS,
      pants: PANTS,
      shoes: '#2a2622',
      // El personal de sala con delantal en el verde de la marca; el host, en su verde de barra
      staff: { shirt: '#25231f', pants: '#2a2622', apron: '#29c50c' },
      host: { shirt: '#1c8c08', pants: '#24211d' },
      cook: { shirt: '#f6f4ee', pants: '#3b3631' },
      bartender: { shirt: '#f4efe6', pants: '#24211d', apron: '#5b3b22' },
    },
    card: { paper: AMAZONAS_NIGHT.surface, ink: AMAZONAS_NIGHT.ink, muted: AMAZONAS_NIGHT.muted, shadow: 'rgba(0, 0, 0, 0.55)', ring: AMAZONAS_NIGHT.ink },
  },
  section: {
    backgroundColor: AMAZONAS_NIGHT.page,
    backgroundImage: 'radial-gradient(40% 50% at 12% 30%, rgba(41, 197, 12, 0.07) 0%, rgba(41, 197, 12, 0) 72%)',
  },
  vars: { ink: AMAZONAS_NIGHT.ink, muted: AMAZONAS_NIGHT.muted, kicker: AMAZONAS_NIGHT.green, focus: AMAZONAS_NIGHT.ink, hover: AMAZONAS_NIGHT.surface },
  stage: {
    backgroundImage: ['radial-gradient(circle at 1px 1px, rgba(245, 240, 227, 0.07) 1px, transparent 1.6px)', `linear-gradient(160deg, ${AMAZONAS_NIGHT.soft} 0%, ${AMAZONAS_NIGHT.surface} 100%)`].join(', '),
    backgroundSize: '22px 22px, 100% 100%',
    boxShadow: `inset 0 0 0 1px ${AMAZONAS_NIGHT.line}, inset 0 1px 0 rgba(255, 255, 255, 0.04), 0 48px 90px -50px rgba(0, 0, 0, 0.75)`,
  },
  glow: { opacity: 0.2, mask: 'radial-gradient(55% 60% at 50% 55%, #000 0%, transparent 100%)' },
  vignette: { background: 'radial-gradient(120% 95% at 50% 45%, transparent 58%, rgba(0, 0, 0, 0.38) 100%)' },
  hud: { backgroundColor: 'rgba(28, 25, 19, 0.72)', color: AMAZONAS_NIGHT.ink, boxShadow: `inset 0 0 0 1px ${AMAZONAS_NIGHT.line}` },
  chipOn: tile => ({ borderColor: soft(tile.main, 55, AMAZONAS_NIGHT.line), backgroundColor: soft(tile.main, 14, AMAZONAS_NIGHT.surface), color: AMAZONAS_NIGHT.ink }),
  feedRow: AMAZONAS_NIGHT.surface,
  feedBar: tile => tile.main,
}
