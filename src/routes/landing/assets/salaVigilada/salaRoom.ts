import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { softSpotTexture } from './salaKit'
import { contactShadow, piece, type SalaMaterials, type makeFurnitureKit } from './salaFurniture'
import type { ScenePalette } from './salaLooks'
import { PLANK_METERS, paintingTexture, plankTexture, plasterTexture, rugTexture, tileTexture, wainscotTexture, windowViewTexture } from './salaTextures'

/*  EL LOCAL: SUELO, PAREDES Y LO QUE VA FIJO EN ELLAS (salaVigilada/)
 *
 *  Un restaurante de 12 × 8 m visto en corte, sin techo ni las paredes de delante: tarima de roble, paredes de yeso
 *  con zócalo de madera, la cocina detrás del pase (con sus lámparas de calor), dos ventanas a la calle, la barra
 *  con su trasbarra de botellas y espejo, los bancos corridos de cuero con sus cuadros y apliques, la puerta de la
 *  cava, la cámara de seguridad, el atril del host y la alfombra del centro.
 *  Lo fijo va a `fixed` (se funde después); lo que se mueve o brilla se devuelve para animarlo.
 */

// ROOM = «los bordes de la sala»: de izquierda a derecha en x, del fondo hacia delante en z
export const ROOM = { left: -6, right: 6, back: -4, front: 4 }
// WALL_HEIGHT, WALL_THICK = «lo alto y lo grueso de las paredes»
export const WALL_HEIGHT = 2.7
const WALL_THICK = 0.16
// WAINSCOT_HEIGHT = «hasta dónde sube el zócalo»
const WAINSCOT_HEIGHT = 1.0
// PASS = «el hueco del pase de la cocina en la pared del fondo»
export const PASS = { from: -4.9, to: -2.5, bottom: 1.0, top: 2.05 }
// CAVA = «la puerta de la cava en la pared izquierda»: su centro en z y su ancho
export const CAVA = { z: 2.9, width: 1.0, height: 2.1 }
// BAR = «la barra, paralela a la pared del fondo»
export const BAR = { from: 2.7, to: 5.9, z: -2.5 }

type Furniture = ReturnType<typeof makeFurnitureKit>

/** Arma el local con los colores de `palette`. Devuelve lo que se anima: la puerta de la cava, la cámara y su piloto, y dónde salen vapor y frío. */
export function buildRoom(scene: THREE.Scene, fixed: THREE.Object3D, materials: SalaMaterials, furniture: Furniture, palette: ScenePalette) {
  const { walls, kitchen, details } = palette
  // lamps = «cuánto lucen las lámparas», para las luces de la barra, los apliques y el pase
  const lamps = palette.light.lamps
  const standard = (parameters: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(parameters)
  const box = (width: number, height: number, depth: number, material: THREE.Material, x: number, y: number, z: number) =>
    piece(new THREE.BoxGeometry(width, height, depth), material, x, y, z)
  // plaster, wainscot = «el yeso y el zócalo de una pared de `length` metros», con la textura a escala
  const plaster = (length: number, height: number) => standard({ map: plasterTexture([length / 2, height / 2], walls.plaster, walls.plasterShade), roughness: 0.95 })
  const wainscot = (length: number) => standard({ map: wainscotTexture([length, 1], walls.wainscot, walls.seam), roughness: 0.5 })
  const trim = standard({ color: walls.trim, roughness: 0.45 })
  const cap = standard({ color: walls.cap, roughness: 0.85 })

  /* El suelo: una losa con su canto de hormigón y la tarima encima */
  const slabWidth = ROOM.right - ROOM.left + 0.3
  const slabDepth = ROOM.front - ROOM.back + 0.3
  const concrete = standard({ color: walls.concrete, roughness: 0.92 })
  const planks = standard({ map: plankTexture([slabWidth / PLANK_METERS, slabDepth / PLANK_METERS], palette.floor), roughness: 0.48 })
  const slab = new THREE.Mesh(new THREE.BoxGeometry(slabWidth, 0.3, slabDepth), [concrete, concrete, planks, concrete, concrete, concrete])
  slab.position.set((ROOM.left + ROOM.right) / 2 - 0.1, -0.15, (ROOM.back + ROOM.front) / 2 - 0.1)
  slab.receiveShadow = true
  scene.add(slab)

  /* La pared izquierda, entera, con su zócalo, su moldura y el corte arriba */
  const leftLength = ROOM.front - ROOM.back + WALL_THICK
  const leftZ = (ROOM.back + ROOM.front) / 2 - WALL_THICK / 2
  fixed.add(box(WALL_THICK, WALL_HEIGHT, leftLength, plaster(leftLength, WALL_HEIGHT), ROOM.left - WALL_THICK / 2, WALL_HEIGHT / 2, leftZ))
  fixed.add(box(0.03, WAINSCOT_HEIGHT, leftLength - WALL_THICK, wainscot(leftLength), ROOM.left + 0.015, WAINSCOT_HEIGHT / 2, leftZ + WALL_THICK / 2))
  fixed.add(box(0.05, 0.05, leftLength - WALL_THICK, trim, ROOM.left + 0.025, WAINSCOT_HEIGHT, leftZ + WALL_THICK / 2))
  fixed.add(box(WALL_THICK + 0.01, 0.02, leftLength, cap, ROOM.left - WALL_THICK / 2, WALL_HEIGHT + 0.01, leftZ))

  /* La pared del fondo, en tramos alrededor del hueco del pase */
  const backZ = ROOM.back - WALL_THICK / 2
  const wallStart = ROOM.left - WALL_THICK
  const wallEnd = ROOM.right + 0.1
  const segment = (from: number, to: number, bottom: number, top: number) => {
    const length = to - from
    fixed.add(box(length, top - bottom, WALL_THICK, plaster(length, top - bottom), (from + to) / 2, (bottom + top) / 2, backZ))
    if (top >= WALL_HEIGHT) fixed.add(box(length, 0.02, WALL_THICK + 0.01, cap, (from + to) / 2, WALL_HEIGHT + 0.01, backZ))
  }
  segment(wallStart, PASS.from, 0, WALL_HEIGHT)
  segment(PASS.from, PASS.to, 0, PASS.bottom)
  segment(PASS.from, PASS.to, PASS.top, WALL_HEIGHT)
  segment(PASS.to, wallEnd, 0, WALL_HEIGHT)
  for (const [from, to] of [[ROOM.left, PASS.from], [PASS.to, wallEnd]]) {
    fixed.add(box(to - from, WAINSCOT_HEIGHT, 0.03, wainscot(to - from), (from + to) / 2, WAINSCOT_HEIGHT / 2, ROOM.back + 0.015))
    fixed.add(box(to - from, 0.05, 0.05, trim, (from + to) / 2, WAINSCOT_HEIGHT, ROOM.back + 0.025))
  }

  /* La cocina, detrás del pase: azulejo blanco, la encimera de acero con sus ollas y el pase con sus lámparas */
  const passMiddle = (PASS.from + PASS.to) / 2
  const passWidth = PASS.to - PASS.from
  const kitchenDepth = 1.5
  const kitchenZ = ROOM.back - WALL_THICK - kitchenDepth / 2
  fixed.add(box(passWidth + 0.3, 0.3, kitchenDepth, standard({ color: kitchen.floor, roughness: 0.7 }), passMiddle, -0.15, kitchenZ))
  fixed.add(box(passWidth + 0.3, WALL_HEIGHT, 0.12, standard({ map: tileTexture([passWidth * 2, 4], kitchen.tile, kitchen.grout), roughness: 0.2 }), passMiddle, WALL_HEIGHT / 2, kitchenZ - kitchenDepth / 2))
  // Solo la pared izquierda de la cocina: la derecha daría su cara de fuera a la cámara y taparía al cocinero
  fixed.add(box(0.12, WALL_HEIGHT, kitchenDepth, standard({ color: kitchen.wall, roughness: 0.4 }), PASS.from - 0.1, WALL_HEIGHT / 2, kitchenZ))
  fixed.add(box(0.13, 0.02, kitchenDepth, cap, PASS.from - 0.1, WALL_HEIGHT + 0.01, kitchenZ))
  fixed.add(box(passWidth + 0.3, 0.02, 0.13, cap, passMiddle, WALL_HEIGHT + 0.01, kitchenZ - kitchenDepth / 2))
  fixed.add(box(passWidth - 0.2, 0.9, 0.6, materials.steel, passMiddle, 0.45, kitchenZ - 0.4))
  for (const [dx, radius, height] of [[-0.7, 0.16, 0.22], [-0.2, 0.12, 0.16], [0.45, 0.18, 0.26]]) {
    fixed.add(piece(new THREE.CylinderGeometry(radius, radius * 0.95, height, 24), materials.steel, passMiddle + dx, 0.9 + height / 2, kitchenZ - 0.4))
  }
  fixed.add(box(passWidth - 0.2, 0.035, 0.3, materials.steel, passMiddle, 1.75, kitchenZ - kitchenDepth / 2 + 0.2))
  // El pase: la repisa de acero que cruza la pared, con platos listos para salir
  fixed.add(box(passWidth, 0.05, 0.62, materials.steel, passMiddle, PASS.bottom + 0.025, ROOM.back - 0.05))
  const passPlates: THREE.Vector3[] = []
  for (let index = 0; index < 4; index += 1) {
    const x = PASS.from + 0.4 + index * ((passWidth - 0.8) / 3)
    fixed.add(piece(furniture.plate, materials.ceramic, x, PASS.bottom + 0.06, ROOM.back + 0.05))
    const bite = piece(furniture.food, materials.foods[index % materials.foods.length], x, PASS.bottom + 0.075, ROOM.back + 0.05)
    fixed.add(bite)
    passPlates.push(new THREE.Vector3(x, PASS.bottom + 0.12, ROOM.back + 0.05))
  }
  // Las lámparas de calor colgadas del dintel, con su luz naranja
  const heatGlow = new THREE.SpriteMaterial({ map: softSpotTexture('#ff9a4a', 0.55), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  const hood = standard({ color: palette.metals.steel, metalness: 1, roughness: 0.3, side: THREE.DoubleSide })
  for (let index = 0; index < 3; index += 1) {
    const x = PASS.from + 0.5 + index * ((passWidth - 1) / 2)
    fixed.add(piece(new THREE.CylinderGeometry(0.008, 0.008, 0.32, 6), materials.iron, x, PASS.top - 0.16, ROOM.back - 0.05))
    fixed.add(piece(new THREE.CylinderGeometry(0.07, 0.15, 0.16, 24, 1, true), hood, x, PASS.top - 0.38, ROOM.back - 0.05))
    fixed.add(piece(new THREE.CircleGeometry(0.13, 24).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffb066', toneMapped: false }), x, PASS.top - 0.455, ROOM.back - 0.05))
    const glow = new THREE.Sprite(heatGlow)
    glow.position.set(x, PASS.top - 0.5, ROOM.back - 0.02)
    glow.scale.setScalar(0.42)
    scene.add(glow)
  }
  const heat = new THREE.PointLight('#ff9a52', 3.2 * lamps, 4, 2)
  heat.position.set(passMiddle, PASS.top - 0.6, ROOM.back + 0.2)
  scene.add(heat)

  /* Dos ventanas a la calle en la pared del fondo: marco de hierro, cruceta, alféizar y la calle a contraluz */
  const view = (seed: number) => new THREE.MeshBasicMaterial({ map: windowViewTexture(seed, palette.window), toneMapped: false })
  for (const [middle, seed] of [[-1.4, 3], [0.6, 5]]) {
    const width = 1.2
    const bottom = 1.08
    const top = 2.38
    const height = top - bottom
    const centerY = (bottom + top) / 2
    const glassView = new THREE.Mesh(new THREE.PlaneGeometry(width, height), view(seed))
    glassView.position.set(middle, centerY, ROOM.back + 0.004)
    fixed.add(glassView)
    for (const dx of [-width / 2, 0, width / 2]) fixed.add(box(0.05, height + 0.05, 0.06, materials.iron, middle + dx, centerY, ROOM.back + 0.03))
    for (const y of [bottom, bottom + height * 0.62, top]) fixed.add(box(width + 0.05, 0.05, 0.06, materials.iron, middle, y, ROOM.back + 0.03))
    fixed.add(box(width + 0.24, 0.04, 0.16, trim, middle, bottom - 0.04, ROOM.back + 0.08))
  }

  /* La barra: frente de tablas como el zócalo, sobre de mármol, barra de latón para los pies, y la trasbarra en la pared */
  const barLength = BAR.to - BAR.from
  const barMiddle = (BAR.from + BAR.to) / 2
  fixed.add(box(barLength, 1.05, 0.5, standard({ map: wainscotTexture([barLength * 1.2, 1], walls.wainscot, walls.seam), roughness: 0.5 }), barMiddle, 0.525, BAR.z))
  fixed.add(piece(new RoundedBoxGeometry(barLength + 0.15, 0.05, 0.7, 2, 0.018), materials.marble, barMiddle, 1.075, BAR.z + 0.08))
  fixed.add(piece(new THREE.CylinderGeometry(0.02, 0.02, barLength, 12).rotateZ(Math.PI / 2), materials.brass, barMiddle, 0.2, BAR.z + 0.36))
  for (const x of [BAR.from + 0.2, barMiddle, BAR.to - 0.2]) fixed.add(box(0.025, 0.025, 0.12, materials.brass, x, 0.2, BAR.z + 0.3))
  fixed.add(contactShadow(materials, barMiddle, BAR.z, barLength + 0.8, 1.3))
  for (const x of [3.1, 3.9, 4.7, 5.5]) furniture.makeStool(x, BAR.z + 0.68, fixed)
  // La trasbarra: mueble bajo de nogal con mármol, espejo, dos estantes de botellas y una tira de luz bajo cada uno
  fixed.add(box(barLength - 0.2, 0.9, 0.45, materials.walnut, barMiddle, 0.45, ROOM.back + 0.25))
  fixed.add(box(barLength - 0.15, 0.04, 0.5, materials.marble, barMiddle, 0.92, ROOM.back + 0.25))
  fixed.add(box(barLength - 0.2, 1.0, 0.02, standard({ color: details.mirror, metalness: 1, roughness: 0.04 }), barMiddle, 1.72, ROOM.back + 0.012))
  const strip = new THREE.MeshBasicMaterial({ color: '#ffd59a', toneMapped: false })
  for (const y of [1.5, 1.95]) {
    fixed.add(box(barLength - 0.2, 0.035, 0.26, materials.walnut, barMiddle, y, ROOM.back + 0.14))
    fixed.add(box(barLength - 0.3, 0.01, 0.02, strip, barMiddle, y - 0.023, ROOM.back + 0.24))
    furniture.makeBottles(BAR.from + 0.25, BAR.to - 0.3, y + 0.018, ROOM.back + 0.14, Math.round(y * 10), fixed)
  }
  furniture.makeBottles(BAR.from + 0.3, BAR.from + 1.1, 0.94, ROOM.back + 0.25, 41, fixed)
  // Tres lámparas colgantes de latón sobre la barra, con el cable cortado donde iría el techo
  const pendantGlow = new THREE.SpriteMaterial({ map: softSpotTexture('#ffc778', 0.85), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  for (const x of [3.35, 4.3, 5.25]) {
    fixed.add(piece(new THREE.CylinderGeometry(0.006, 0.006, 0.6, 6), materials.iron, x, WALL_HEIGHT - 0.3, BAR.z + 0.05))
    const shade = piece(new THREE.CylinderGeometry(0.05, 0.19, 0.2, 28, 1, true), new THREE.MeshStandardMaterial({ color: palette.metals.brass, metalness: 1, roughness: 0.3, side: THREE.DoubleSide }), x, WALL_HEIGHT - 0.7, BAR.z + 0.05)
    fixed.add(shade)
    fixed.add(piece(new THREE.SphereGeometry(0.055, 16, 12), materials.bulb, x, WALL_HEIGHT - 0.79, BAR.z + 0.05))
    const glow = new THREE.Sprite(pendantGlow)
    glow.position.set(x, WALL_HEIGHT - 0.82, BAR.z + 0.05)
    glow.scale.setScalar(0.85)
    scene.add(glow)
  }
  const barLight = new THREE.PointLight('#ffcf91', 5.5 * lamps, 6, 2)
  barLight.position.set(barMiddle, WALL_HEIGHT - 0.9, BAR.z + 0.2)
  scene.add(barLight)

  /* Los bancos corridos de cuero contra la pared izquierda, con su mesa, su cuadro y un aplique entre los dos */
  const booths = [-2.1, 0.7]
  booths.forEach((middle, index) => {
    const tableX = ROOM.left + 0.52
    fixed.add(piece(new RoundedBoxGeometry(0.8, 0.045, 0.95, 2, 0.015), materials.walnut, tableX, 0.75, middle))
    fixed.add(piece(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 12), materials.iron, tableX, 0.37, middle))
    fixed.add(piece(new THREE.CylinderGeometry(0.05, 0.26, 0.035, 24), materials.iron, tableX, 0.018, middle))
    for (const side of [-1, 1]) {
      const seatZ = middle + side * 0.82
      fixed.add(box(1.0, 0.36, 0.5, materials.walnut, ROOM.left + 0.52, 0.18, seatZ))
      fixed.add(piece(new RoundedBoxGeometry(1.0, 0.12, 0.52, 3, 0.05), materials.leather, ROOM.left + 0.52, 0.42, seatZ))
      fixed.add(piece(new RoundedBoxGeometry(1.0, 0.7, 0.16, 3, 0.06), materials.leather, ROOM.left + 0.52, 0.82, seatZ + side * 0.28))
    }
    fixed.add(contactShadow(materials, ROOM.left + 0.55, middle, 1.4, 2.6))
    // El cuadro sobre la mesa
    const art = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.7), new THREE.MeshStandardMaterial({ map: paintingTexture(31 + index * 6, palette.paintings), roughness: 0.7 }))
    art.rotation.y = Math.PI / 2
    art.position.set(ROOM.left + 0.04, 1.78, middle)
    fixed.add(art)
    fixed.add(box(0.03, 0.78, 0.64, materials.walnut, ROOM.left + 0.015, 1.78, middle))
  })
  const sconceGlow = new THREE.SpriteMaterial({ map: softSpotTexture('#ffcf8a', 0.45), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })
  for (const z of [-0.7, 2.0]) {
    fixed.add(box(0.03, 0.18, 0.1, materials.brass, ROOM.left + 0.02, 1.9, z))
    fixed.add(box(0.1, 0.02, 0.02, materials.brass, ROOM.left + 0.07, 1.9, z))
    fixed.add(piece(new THREE.SphereGeometry(0.06, 18, 14), materials.bulb, ROOM.left + 0.14, 1.96, z))
    const glow = new THREE.Sprite(sconceGlow)
    glow.position.set(ROOM.left + 0.15, 1.96, z)
    glow.scale.setScalar(0.34)
    scene.add(glow)
  }
  const boothLight = new THREE.PointLight('#ffd29a', 2.2 * lamps, 4, 2)
  boothLight.position.set(ROOM.left + 0.5, 1.95, -0.7)
  scene.add(boothLight)

  /* La puerta de la cava, en la pared izquierda: marco de acero, el frío oscuro de dentro y la hoja entreabierta */
  const cavaInside = new THREE.Mesh(new THREE.PlaneGeometry(CAVA.width, CAVA.height), new THREE.MeshBasicMaterial({ color: details.cava }))
  cavaInside.rotation.y = Math.PI / 2
  cavaInside.position.set(ROOM.left + 0.02, CAVA.height / 2, CAVA.z)
  fixed.add(cavaInside)
  for (const dz of [-CAVA.width / 2, CAVA.width / 2]) fixed.add(box(0.08, CAVA.height + 0.06, 0.07, materials.steel, ROOM.left + 0.04, CAVA.height / 2, CAVA.z + dz))
  fixed.add(box(0.08, 0.07, CAVA.width + 0.07, materials.steel, ROOM.left + 0.04, CAVA.height + 0.03, CAVA.z))
  const cavaDoor = new THREE.Group()
  cavaDoor.position.set(ROOM.left + 0.06, 0, CAVA.z - CAVA.width / 2)
  const panel = piece(new RoundedBoxGeometry(0.08, CAVA.height - 0.04, CAVA.width - 0.04, 2, 0.02), materials.steel, 0, CAVA.height / 2, CAVA.width / 2 - 0.02)
  const handle = piece(new RoundedBoxGeometry(0.06, 0.32, 0.05, 2, 0.02), materials.iron, 0.07, 1.05, CAVA.width - 0.14)
  cavaDoor.add(panel, handle)
  scene.add(cavaDoor)
  const cavaMist = new THREE.Vector3(ROOM.left + 0.4, 0.2, CAVA.z)

  /* La cámara de seguridad, alta en la pared izquierda, mirando a la sala, con su piloto rojo */
  fixed.add(box(0.03, 0.14, 0.14, materials.iron, ROOM.left + 0.02, 2.42, CAVA.z - 0.95))
  const cctv = new THREE.Group()
  cctv.position.set(ROOM.left + 0.16, 2.42, CAVA.z - 0.95)
  cctv.add(piece(new THREE.BoxGeometry(0.16, 0.04, 0.04), materials.iron, -0.06, 0, 0))
  const housing = piece(new RoundedBoxGeometry(0.28, 0.1, 0.11, 3, 0.03), new THREE.MeshStandardMaterial({ color: details.camera, metalness: 0.3, roughness: 0.4 }), 0.1, -0.03, 0)
  housing.rotation.z = -0.35
  cctv.add(housing)
  const lens = piece(new THREE.CylinderGeometry(0.035, 0.04, 0.025, 20).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#101214', metalness: 0.4, roughness: 0.08 }), 0.24, -0.08, 0)
  cctv.add(lens)
  const ledMaterial = new THREE.MeshBasicMaterial({ color: '#ff3b30', toneMapped: false })
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.012, 10, 8), ledMaterial)
  led.position.set(0.18, 0.02, 0.05)
  cctv.add(led)
  scene.add(cctv)

  /* El atril del host en la entrada, con su tableta encendida, y el felpudo */
  const host = { x: 4.75, z: 2.45 }
  fixed.add(piece(new RoundedBoxGeometry(0.62, 1.08, 0.44, 3, 0.03), materials.walnut, host.x, 0.54, host.z))
  fixed.add(piece(new RoundedBoxGeometry(0.7, 0.04, 0.5, 2, 0.015), materials.marble, host.x, 1.1, host.z))
  const tablet = piece(new RoundedBoxGeometry(0.26, 0.012, 0.19, 2, 0.005), materials.iron, host.x, 1.13, host.z - 0.04)
  tablet.rotation.x = 0.25
  fixed.add(tablet)
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.23, 0.16), new THREE.MeshBasicMaterial({ color: details.screen, toneMapped: false }))
  screen.rotation.x = -Math.PI / 2 + 0.25
  screen.position.set(host.x, 1.138, host.z - 0.04)
  fixed.add(screen)
  fixed.add(contactShadow(materials, host.x, host.z, 1.1))
  const mat = piece(new RoundedBoxGeometry(1.5, 0.018, 0.95, 1, 0.008), standard({ color: details.mat, roughness: 1 }), 5.25, 0.009, 3.45)
  mat.castShadow = false
  fixed.add(mat)

  /* La alfombra del centro, bajo cuatro mesas */
  const rug = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 4.3), new THREE.MeshStandardMaterial({ map: rugTexture(palette.rug), roughness: 1 }))
  rug.rotation.x = -Math.PI / 2
  rug.position.set(0.5, 0.006, 0.55)
  rug.receiveShadow = true
  fixed.add(rug)

  return { cavaDoor, cctv, ledMaterial, passPlates, cavaMist, host }
}
