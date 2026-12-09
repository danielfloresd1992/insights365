import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import type { WatchGroup } from '../rootSections/watchGroups'
import { drawIcon, TAU } from './salaKit'
import type { ScenePalette } from './salaLooks'

// CardColors = «los colores de la ficha y del borde del pin» (salaLooks)
type CardColors = ScenePalette['card']

/*  LAS MARCAS DE VIGILANCIA SOBRE LA SALA (salaVigilada/)
 *
 *  Lo que pinta el sistema encima de la imagen, como en la pantalla de un operador: en el suelo, el anillo de la
 *  familia con su relleno, las cuatro esquinas de la detección y una onda que sale; de ahí sube un hilo de luz hasta
 *  el pin con su icono; y sobre la familia que toca, la ficha con la alerta, el sitio y el tiempo. Pines y fichas se
 *  dibujan siempre por encima de todo, como lo hace una capa de interfaz.
 */

// Station = «dónde pasa una familia y qué alerta enseña»
export type Station = {
  x: number
  z: number
  // pin = «a qué altura flota el pin»; radius = «lo grande que es la zona marcada en el suelo»
  pin: number
  radius: number
  // alert = «qué alerta de la familia enseña la ficha»; place, ago = «dónde y desde cuándo»
  alert: number
  place: string
  ago: string
}

// CARD_HEIGHT = «lo alta que es la ficha, en metros de la escena»; PIN_SIZE = «lo que mide el pin»
const CARD_HEIGHT = 0.72
const PIN_SIZE = 0.44
// LIFT = «cuánto queda la ficha por encima del pin»
const LIFT = 0.32

// CARD_FONTS = «las letras de la ficha»: se dibuja con las de reserva y se redibuja cuando cargan las de verdad
const TITLE_FONT = '600 46px "IBM Plex Sans", system-ui, sans-serif'
const META_FONT = '500 30px "IBM Plex Mono", ui-monospace, monospace'

/** El pin de una familia: su color en un círculo con borde y su icono en blanco. */
function pinTexture(group: WatchGroup, colors: CardColors) {
  const canvas = document.createElement('canvas')
  canvas.width = 160
  canvas.height = 160
  const context = canvas.getContext('2d')
  if (context) {
    context.shadowColor = 'rgba(20, 14, 6, 0.35)'
    context.shadowBlur = 10
    context.shadowOffsetY = 3
    context.fillStyle = colors.ring
    context.beginPath()
    context.arc(80, 78, 64, 0, TAU)
    context.fill()
    context.shadowColor = 'transparent'
    const fill = context.createLinearGradient(0, 20, 0, 140)
    fill.addColorStop(0, group.tile.light)
    fill.addColorStop(1, group.tile.main)
    context.fillStyle = fill
    context.beginPath()
    context.arc(80, 78, 55, 0, TAU)
    context.fill()
    drawIcon(context, group, 52, 50, 56, '#ffffff')
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

/** La ficha de la alerta: tarjeta con el icono en su color, la alerta y, debajo, el sitio y el tiempo en vivo. */
function drawCard(canvas: HTMLCanvasElement, group: WatchGroup, station: Station, colors: CardColors) {
  const context = canvas.getContext('2d')
  if (!context) return
  const title = group.alerts[station.alert % group.alerts.length]
  const meta = `${station.place} · ${station.ago}`
  context.font = TITLE_FONT
  const titleWidth = context.measureText(title).width
  context.font = META_FONT
  const metaWidth = context.measureText(meta).width + 52
  const width = Math.ceil(Math.max(titleWidth, metaWidth) + 190)
  const height = 168
  canvas.width = width
  canvas.height = height
  context.clearRect(0, 0, width, height)
  // La tarjeta, con su sombra y una franja de su color abajo
  context.shadowColor = colors.shadow
  context.shadowBlur = 18
  context.shadowOffsetY = 6
  context.fillStyle = colors.paper
  context.beginPath()
  context.roundRect(12, 8, width - 24, height - 28, 26)
  context.fill()
  context.shadowColor = 'transparent'
  context.save()
  context.beginPath()
  context.roundRect(12, 8, width - 24, height - 28, 26)
  context.clip()
  context.fillStyle = group.tile.main
  context.fillRect(12, height - 28, width - 24, -7)
  context.restore()
  // El icono en su cuadrado de color
  const tile = context.createLinearGradient(0, 30, 0, 118)
  tile.addColorStop(0, group.tile.light)
  tile.addColorStop(1, group.tile.main)
  context.fillStyle = tile
  context.beginPath()
  context.roundRect(36, 30, 88, 88, 22)
  context.fill()
  drawIcon(context, group, 54, 48, 52, '#ffffff')
  // La alerta y, debajo, el punto rojo de en vivo con el sitio y el tiempo
  context.fillStyle = colors.ink
  context.font = TITLE_FONT
  context.textBaseline = 'middle'
  context.fillText(title, 148, 58)
  context.fillStyle = '#e04545'
  context.beginPath()
  context.arc(160, 100, 8, 0, TAU)
  context.fill()
  context.fillStyle = colors.muted
  context.font = META_FONT
  context.fillText(meta, 178, 101)
}

/** Las cuatro esquinas de una detección cuadrada de medio lado `half`, planas en el suelo. */
function bracketGeometry(half: number) {
  const arm = Math.min(0.36, half * 0.42)
  const thick = 0.045
  const parts: THREE.BufferGeometry[] = []
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      parts.push(new THREE.PlaneGeometry(arm, thick).rotateX(-Math.PI / 2).translate(sx * (half - arm / 2), 0, sz * half))
      parts.push(new THREE.PlaneGeometry(thick, arm).rotateX(-Math.PI / 2).translate(sx * half, 0, sz * (half - arm / 2)))
    }
  }
  const merged = mergeGeometries(parts, false)
  for (const part of parts) part.dispose()
  return merged ?? new THREE.BufferGeometry()
}

export type Marker = ReturnType<typeof makeMarker>

/** La marca completa de una familia en su sitio. `update` la enciende según lo cerca que esté de tocarle. */
export function makeMarker(scene: THREE.Scene, group: WatchGroup, station: Station, index: number, colors: CardColors) {
  const color = new THREE.Color(group.tile.main)
  const flat = (geometry: THREE.BufferGeometry, opacity: number, y: number) => {
    const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(station.x, y, station.z)
    mesh.renderOrder = 5
    scene.add(mesh)
    return { mesh, material }
  }
  const fill = flat(new THREE.CircleGeometry(station.radius, 72).rotateX(-Math.PI / 2), 0, 0.018)
  const ring = flat(new THREE.RingGeometry(station.radius * 0.95, station.radius, 96).rotateX(-Math.PI / 2), 0, 0.02)
  const wave = flat(new THREE.RingGeometry(station.radius * 0.97, station.radius, 96).rotateX(-Math.PI / 2), 0, 0.021)
  const brackets = flat(bracketGeometry(station.radius * 1.12), 0, 0.022)

  // El hilo de luz del suelo al pin
  const beamMaterial = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false })
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, station.pin, 8), beamMaterial)
  beam.position.set(station.x, station.pin / 2, station.z)
  scene.add(beam)

  // El pin, siempre por encima de todo
  const pinMaterial = new THREE.SpriteMaterial({ map: pinTexture(group, colors), depthTest: false, depthWrite: false, transparent: true })
  const pin = new THREE.Sprite(pinMaterial)
  pin.position.set(station.x, station.pin, station.z)
  pin.renderOrder = 30
  scene.add(pin)

  // La ficha, que solo sale en la familia que toca
  const cardCanvas = document.createElement('canvas')
  drawCard(cardCanvas, group, station, colors)
  const cardTexture = new THREE.CanvasTexture(cardCanvas)
  cardTexture.colorSpace = THREE.SRGBColorSpace
  const cardMaterial = new THREE.SpriteMaterial({ map: cardTexture, depthTest: false, depthWrite: false, transparent: true, opacity: 0 })
  const card = new THREE.Sprite(cardMaterial)
  card.center.set(0.5, 0)
  card.renderOrder = 31
  scene.add(card)
  let cardAspect = cardCanvas.width / cardCanvas.height
  if (typeof document !== 'undefined' && document.fonts) {
    void Promise.all([document.fonts.load(TITLE_FONT), document.fonts.load(META_FONT)]).then(() => {
      if (cardMaterial.userData.disposed) return
      drawCard(cardCanvas, group, station, colors)
      cardAspect = cardCanvas.width / cardCanvas.height
      // El lienzo cambió de tamaño: la textura se estrena entera
      const fresh = new THREE.CanvasTexture(cardCanvas)
      fresh.colorSpace = THREE.SRGBColorSpace
      cardMaterial.map?.dispose()
      cardMaterial.map = fresh
      cardMaterial.needsUpdate = true
    })
  }

  /** Enciende la marca según `near` (1 la familia que toca, 0 lejos) y la anima con el reloj `elapsed`. */
  const update = (near: number, elapsed: number) => {
    const shown = near * near * (3 - 2 * near)
    fill.material.opacity = 0.05 + shown * 0.14
    ring.material.opacity = 0.35 + shown * 0.6
    brackets.material.opacity = shown * 0.95
    brackets.mesh.scale.setScalar(1.15 - shown * 0.15)
    brackets.mesh.rotation.y = (1 - shown) * 0.4
    const pulse = (elapsed * 0.6 + index * 0.17) % 1
    wave.mesh.scale.setScalar(1 + pulse * 0.9)
    wave.material.opacity = shown * (1 - pulse) * 0.7
    beamMaterial.opacity = 0.18 + shown * 0.5
    const bob = Math.sin(elapsed * 1.6 + index) * 0.04
    pin.position.y = station.pin + bob
    pin.scale.setScalar(PIN_SIZE * (0.8 + shown * 0.35))
    pinMaterial.opacity = 0.6 + shown * 0.4
    const cardOn = Math.max(0, (shown - 0.35) / 0.65)
    cardMaterial.opacity = cardOn
    card.visible = cardOn > 0.01
    card.position.set(station.x, station.pin + LIFT + bob + (1 - cardOn) * 0.15, station.z)
    const size = CARD_HEIGHT * (0.9 + cardOn * 0.1)
    card.scale.set(size * cardAspect, size, 1)
  }

  return { update }
}
