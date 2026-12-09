import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { seeded, softSpotTexture } from './salaKit'
import type { ScenePalette } from './salaLooks'
import { leatherTexture, marbleTexture, walnutTexture } from './salaTextures'

/*  LOS MATERIALES Y LOS MUEBLES DE LA SALA (salaVigilada/)
 *
 *  Materiales físicos (PBR) que reflejan el ambiente: nogal, mármol, cuero, latón, acero, cerámica y vidrio. Y los
 *  muebles hechos pieza a pieza con medidas reales: la mesa redonda de mármol sobre pie de hierro, la silla de bistró,
 *  el taburete de barra, la planta, las botellas, la vajilla y la comida. Lo que no se mueve se funde después
 *  (bakeStatic), así que aquí se arma con todo el detalle que haga falta.
 */

export type SalaMaterials = ReturnType<typeof makeMaterials>

/** Los materiales que comparten los muebles de la sala, con los colores de salaLooks. */
export function makeMaterials(palette: ScenePalette) {
  const standard = (parameters: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(parameters)
  const { details, metals } = palette
  return {
    walnut: standard({ map: walnutTexture(palette.wood.base, palette.wood.grain), roughness: 0.42 }),
    marble: standard({ map: marbleTexture(palette.marble.base, palette.marble.veins), roughness: 0.16 }),
    leather: standard({ map: leatherTexture(palette.leather.base, palette.leather.pores), roughness: 0.46 }),
    brass: standard({ color: metals.brass, metalness: 1, roughness: 0.26 }),
    steel: standard({ color: metals.steel, metalness: 1, roughness: 0.3 }),
    iron: standard({ color: metals.iron, metalness: 0.7, roughness: 0.4 }),
    ceramic: standard({ color: details.ceramic, roughness: 0.14 }),
    glass: standard({ color: '#eef4f1', roughness: 0.04, transparent: true, opacity: 0.38 }),
    terracotta: standard({ color: details.terracotta, roughness: 0.85 }),
    soil: standard({ color: details.soil, roughness: 1 }),
    leaf: standard({ color: details.leaves[0], roughness: 0.65, side: THREE.DoubleSide }),
    leafLight: standard({ color: details.leaves[1], roughness: 0.65, side: THREE.DoubleSide }),
    menu: standard({ color: details.menu, roughness: 0.6 }),
    napkin: standard({ color: details.napkin, roughness: 0.9 }),
    foods: details.foods.map(color => standard({ color, roughness: 0.7 })),
    bottles: details.bottles.map(color => standard({ color, roughness: 0.06, transparent: true, opacity: 0.86 })),
    // bulb = «el filamento encendido»: sin luz que lo apague, para que se vea brillar
    bulb: new THREE.MeshBasicMaterial({ color: '#ffd9a0', toneMapped: false }),
    // contact = «la sombra de contacto bajo cada mueble y cada persona»
    contact: new THREE.MeshBasicMaterial({ map: softSpotTexture(details.contact, details.contactStrength), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
  }
}

/** Una malla con sombra arrojada y recibida, en su sitio. */
export function piece(geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(x, y, z)
  mesh.castShadow = true
  mesh.receiveShadow = true
  return mesh
}

/** La sombra de contacto: una mancha suave en el suelo de `width` por `depth`. */
export function contactShadow(materials: SalaMaterials, x: number, z: number, width: number, depth = width, y = 0.012) {
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), materials.contact)
  shadow.rotation.x = -Math.PI / 2
  shadow.position.set(x, y, z)
  return shadow
}

/** Junta varias geometrías ya colocadas en una sola (para las piezas de un mismo material). */
function fuse(parts: THREE.BufferGeometry[]) {
  const flat = parts.map(part => (part.index ? part.toNonIndexed() : part))
  const merged = mergeGeometries(flat, false)
  for (const part of [...parts, ...flat]) part.dispose()
  return merged ?? new THREE.BufferGeometry()
}

/** Las geometrías de los muebles, hechas una vez por escena. */
export function makeFurnitureKit(materials: SalaMaterials) {
  // La silla de bistró: asiento, cuatro patas, dos postes y dos travesaños en el respaldo, todo de nogal
  const chairParts: THREE.BufferGeometry[] = [new RoundedBoxGeometry(0.42, 0.045, 0.4, 2, 0.015).translate(0, 0.46, 0)]
  for (const [x, z] of [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]]) {
    chairParts.push(new THREE.CylinderGeometry(0.017, 0.014, 0.46, 10).translate(x, 0.23, z))
  }
  for (const x of [-0.17, 0.17]) chairParts.push(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 10).translate(x, 0.68, -0.18))
  chairParts.push(new RoundedBoxGeometry(0.4, 0.09, 0.03, 2, 0.012).translate(0, 0.86, -0.185))
  chairParts.push(new RoundedBoxGeometry(0.38, 0.035, 0.022, 2, 0.008).translate(0, 0.68, -0.185))
  const chair = fuse(chairParts)

  // La mesa redonda: tablero de mármol con canto, pie de hierro y base
  const tableTop = new THREE.CylinderGeometry(0.46, 0.46, 0.035, 48).translate(0, 0.755, 0)
  const tableStand = fuse([
    new THREE.CylinderGeometry(0.035, 0.035, 0.72, 14).translate(0, 0.38, 0),
    new THREE.CylinderGeometry(0.06, 0.24, 0.04, 28).translate(0, 0.02, 0),
    new THREE.CylinderGeometry(0.12, 0.05, 0.05, 20).translate(0, 0.72, 0),
  ])

  // El taburete de barra: pie y aro de latón, asiento de cuero
  const stoolMetal = fuse([
    new THREE.CylinderGeometry(0.024, 0.024, 0.72, 12).translate(0, 0.38, 0),
    new THREE.CylinderGeometry(0.2, 0.22, 0.03, 32).translate(0, 0.015, 0),
    new THREE.TorusGeometry(0.15, 0.012, 8, 32).rotateX(Math.PI / 2).translate(0, 0.32, 0),
  ])
  const stoolSeat = new THREE.CylinderGeometry(0.19, 0.17, 0.07, 32).translate(0, 0.77, 0)

  // La vajilla: plato hondo, vaso y copa
  const plate = new THREE.CylinderGeometry(0.12, 0.085, 0.018, 32)
  const glass = new THREE.CylinderGeometry(0.032, 0.027, 0.11, 18)
  const food = new THREE.SphereGeometry(0.06, 14, 10).scale(1, 0.45, 1)
  const menu = new RoundedBoxGeometry(0.2, 0.012, 0.3, 1, 0.004)
  const napkin = new RoundedBoxGeometry(0.1, 0.03, 0.12, 2, 0.012)

  // La botella: cuerpo, hombro y cuello
  const bottle = fuse([
    new THREE.CylinderGeometry(0.034, 0.034, 0.2, 16).translate(0, 0.1, 0),
    new THREE.CylinderGeometry(0.013, 0.034, 0.06, 16).translate(0, 0.23, 0),
    new THREE.CylinderGeometry(0.012, 0.013, 0.08, 10).translate(0, 0.3, 0),
  ])

  // La hoja de una planta: una elipse fina y alargada
  const leaf = new THREE.SphereGeometry(1, 10, 6).scale(0.075, 0.012, 0.3)

  /** Una silla mirando a +z (quien la pone la gira hacia la mesa). */
  const makeChair = () => piece(chair, materials.walnut)

  /** Una mesa redonda con sus `seats` sillas alrededor, y su sombra en el suelo. Devuelve dónde va cada asiento. */
  const makeTable = (x: number, z: number, seats: number[], parent: THREE.Object3D) => {
    const table = new THREE.Group()
    table.position.set(x, 0, z)
    table.add(piece(tableTop, materials.marble), piece(tableStand, materials.iron))
    const places = seats.map(angle => {
      const holder = makeChair()
      holder.position.set(Math.sin(angle) * 0.64, 0, Math.cos(angle) * 0.64)
      holder.rotation.y = angle + Math.PI
      table.add(holder)
      return { x: x + Math.sin(angle) * 0.6, z: z + Math.cos(angle) * 0.6, facing: angle + Math.PI, angle }
    })
    parent.add(table, contactShadow(materials, x, z, 1.9))
    return places
  }

  /** Lo que hay en la mesa delante de un asiento: plato (con comida si se está comiendo), vaso, menú o servilleta. */
  const setPlace = (tableX: number, tableZ: number, angle: number, kind: 'eating' | 'waiting' | 'set' | 'dirty', parent: THREE.Object3D, seed: number) => {
    const random = seeded(seed)
    const reach = kind === 'dirty' ? 0.18 + random() * 0.14 : 0.27
    const spin = kind === 'dirty' ? (random() - 0.5) * 0.9 : 0
    const px = tableX + Math.sin(angle + spin) * reach
    const pz = tableZ + Math.cos(angle + spin) * reach
    const top = 0.774
    if (kind === 'waiting') {
      const card = piece(menu, materials.menu, px, top + 0.007, pz)
      card.rotation.y = angle + (random() - 0.5) * 0.3
      parent.add(card)
    } else {
      parent.add(piece(plate, materials.ceramic, px, top + 0.009, pz))
      if (kind === 'eating' || kind === 'dirty') {
        const bite = piece(food, materials.foods[Math.floor(random() * materials.foods.length)], px + (random() - 0.5) * 0.04, top + 0.024, pz)
        bite.scale.setScalar(kind === 'dirty' ? 0.55 : 1)
        parent.add(bite)
      }
      if (kind === 'dirty') {
        const cloth = piece(napkin, materials.napkin, px + 0.13, top + 0.015, pz - 0.05)
        cloth.rotation.set(random() * 0.4, random() * 3, random() * 0.3)
        parent.add(cloth)
      }
    }
    const side = angle + 0.55
    const cup = piece(glass, materials.glass, tableX + Math.sin(side) * 0.3, top + 0.055, tableZ + Math.cos(side) * 0.3)
    if (kind === 'dirty' && random() > 0.5) {
      // Un vaso volcado entre lo que no se ha recogido
      cup.rotation.z = Math.PI / 2
      cup.position.y = top + 0.03
    }
    parent.add(cup)
  }

  /** Un taburete de barra, con su sombra. */
  const makeStool = (x: number, z: number, parent: THREE.Object3D) => {
    parent.add(piece(stoolMetal, materials.brass, x, 0, z), piece(stoolSeat, materials.leather, x, 0, z), contactShadow(materials, x, z, 0.7))
  }

  /** Una planta alta en su maceta de barro: hojas largas abiertas en corona, a varias alturas. */
  const makePlant = (x: number, z: number, height: number, seed: number, parent: THREE.Object3D) => {
    const random = seeded(seed)
    const plant = new THREE.Group()
    plant.position.set(x, 0, z)
    plant.add(piece(new THREE.CylinderGeometry(0.24, 0.18, 0.5, 28), materials.terracotta, 0, 0.25, 0))
    plant.add(piece(new THREE.CylinderGeometry(0.22, 0.22, 0.02, 28), materials.soil, 0, 0.49, 0))
    const leaves = 18
    for (let index = 0; index < leaves; index += 1) {
      const turn = (index / leaves) * Math.PI * 2 + random() * 0.4
      const rise = 0.55 + random() * (height - 0.6)
      const blade = piece(leaf, random() > 0.45 ? materials.leaf : materials.leafLight, Math.sin(turn) * 0.16, rise, Math.cos(turn) * 0.16)
      blade.rotation.set(-0.5 - random() * 0.6, turn, 0, 'YXZ')
      blade.translateZ(0.2)
      plant.add(blade)
    }
    parent.add(plant, contactShadow(materials, x, z, 1.0))
  }

  /** Una fila de botellas sobre un estante, de colores y alturas un poco distintas. */
  const makeBottles = (fromX: number, toX: number, y: number, z: number, seed: number, parent: THREE.Object3D) => {
    const random = seeded(seed)
    for (let x = fromX; x <= toX; x += 0.11 + random() * 0.05) {
      const one = piece(bottle, materials.bottles[Math.floor(random() * materials.bottles.length)], x, y, z + (random() - 0.5) * 0.06)
      one.scale.y = 0.85 + random() * 0.3
      parent.add(one)
    }
  }

  return { makeChair, makeTable, setPlace, makeStool, makePlant, makeBottles, plate, food }
}
