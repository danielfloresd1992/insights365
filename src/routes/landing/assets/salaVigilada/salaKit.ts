import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { ICON_PATHS, type WatchGroup } from '../rootSections/watchGroups'

/*  LO QUE USA LA SALA VIGILADA POR TODAS PARTES (salaVigilada/)
 *
 *  La posición del scroll que la escena lee en cada fotograma, el seguimiento sin saltos, el reloj, el azar con
 *  semilla (para que la sala salga igual cada vez), el lienzo que se vuelve textura y el horneado de lo que no se
 *  mueve: muchas piezas quietas fundidas en una por material, para que la tarjeta gráfica las dibuje de una vez.
 */

// ReadPosition = «la familia que toca según el scroll», con decimales (0 la primera, 5 la última)
export type ReadPosition = () => number

/** Dónde va el scroll de la sección: SalaVigilada la escribe al bajar (set) y la escena la lee en cada fotograma
 *  (read). Un objeto aparte y no una ref de React, porque la escena se arma durante el render y solo la lee después. */
export class ScrollPosition {
  private value = 0
  read: ReadPosition = () => this.value
  set(value: number) {
    this.value = value
  }
}

// TAU = «una vuelta entera, en radianes»
export const TAU = Math.PI * 2

/** Acerca `current` a `target` sin saltos: cuanto más tiempo pasa, más se acerca, igual a 30 que a 120 fotogramas. */
export const follow = (current: number, target: number, seconds: number, speed = 5) => current + (target - current) * (1 - Math.exp(-seconds * speed))

/** El reloj de una escena: cuántos segundos pasaron desde el fotograma anterior (sin saltos de más de 0,1 s). */
export function makeFrameClock() {
  let last: number | null = null
  return (elapsed: number) => {
    const seconds = last === null ? 0 : Math.max(0, Math.min(0.1, elapsed - last))
    last = elapsed
    return seconds
  }
}

/** Lo cerca que está la familia `index` de la que toca: 1 si es ella, 0 si está a una o más de distancia. */
export const nearness = (position: number, index: number) => Math.max(0, 1 - Math.abs(position - index))

/** Un azar con semilla (mulberry32): la misma semilla da siempre la misma sala. */
export function seeded(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mix = state
    mix = Math.imul(mix ^ (mix >>> 15), mix | 1)
    mix ^= mix + Math.imul(mix ^ (mix >>> 7), mix | 61)
    return ((mix ^ (mix >>> 14)) >>> 0) / 4294967296
  }
}

type PaintOptions = {
  // repeat = «cuántas veces se repite la textura a lo largo y a lo alto de la cara»
  repeat?: [number, number]
}

/** Un lienzo pintado por `draw` que se vuelve textura de color. */
export function paintTexture(width: number, height: number, draw: (context: CanvasRenderingContext2D, width: number, height: number) => void, options: PaintOptions = {}) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d')
  if (context) draw(context, width, height)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  if (options.repeat) {
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(options.repeat[0], options.repeat[1])
  }
  return texture
}

/** El icono de una familia dibujado en un lienzo: su trazo en `stroke`, sobre un círculo de `background`. */
export function drawIcon(context: CanvasRenderingContext2D, group: WatchGroup, x: number, y: number, size: number, stroke: string) {
  context.save()
  context.translate(x, y)
  context.scale(size / 24, size / 24)
  context.strokeStyle = stroke
  context.lineWidth = 2
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.stroke(new Path2D(ICON_PATHS[group.icon]))
  context.restore()
}

/** Una mancha redonda que se desvanece hacia fuera, de `color`: la sombra de contacto bajo un mueble, el vapor o el halo. */
export function softSpotTexture(color: string, strength = 1) {
  return paintTexture(128, 128, (context, width) => {
    const middle = width / 2
    const spot = context.createRadialGradient(middle, middle, 0, middle, middle, middle)
    const rgb = new THREE.Color(color)
    const tone = `${Math.round(rgb.r * 255)}, ${Math.round(rgb.g * 255)}, ${Math.round(rgb.b * 255)}`
    spot.addColorStop(0, `rgba(${tone}, ${strength})`)
    spot.addColorStop(0.45, `rgba(${tone}, ${strength * 0.55})`)
    spot.addColorStop(1, `rgba(${tone}, 0)`)
    context.fillStyle = spot
    context.fillRect(0, 0, width, width)
  })
}

/** Funde todas las piezas quietas que cuelgan de `root` en una sola malla por material (con su posición en el mundo
 *  ya aplicada), para que la sala entera se dibuje con pocas llamadas. Devuelve el grupo nuevo; `root` se puede tirar. */
export function bakeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const buckets = new Map<string, { material: THREE.Material; cast: boolean; receive: boolean; parts: THREE.BufferGeometry[] }>()
  root.traverse(node => {
    if (!(node instanceof THREE.Mesh) || Array.isArray(node.material)) return
    const material = node.material as THREE.Material
    const key = `${material.uuid}:${node.castShadow ? 1 : 0}${node.receiveShadow ? 1 : 0}`
    const source = node.geometry as THREE.BufferGeometry
    const part = source.index ? source.toNonIndexed() : source.clone()
    part.applyMatrix4(node.matrixWorld)
    for (const name of Object.keys(part.attributes)) {
      if (name !== 'position' && name !== 'normal' && name !== 'uv') part.deleteAttribute(name)
    }
    const bucket = buckets.get(key) ?? { material, cast: node.castShadow, receive: node.receiveShadow, parts: [] }
    bucket.parts.push(part)
    buckets.set(key, bucket)
  })
  const baked = new THREE.Group()
  for (const { material, cast, receive, parts } of buckets.values()) {
    const merged = mergeGeometries(parts, false)
    for (const part of parts) part.dispose()
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, material)
    mesh.castShadow = cast
    mesh.receiveShadow = receive
    baked.add(mesh)
  }
  // Las geometrías de origen ya no hacen falta: lo que queda en la escena son las fundidas
  const sources = new Set<THREE.BufferGeometry>()
  root.traverse(node => {
    if (node instanceof THREE.Mesh) sources.add(node.geometry)
  })
  for (const geometry of sources) geometry.dispose()
  return baked
}
