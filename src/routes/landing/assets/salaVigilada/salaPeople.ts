import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/*  LAS PERSONAS DE LA SALA (salaVigilada/)
 *
 *  Figuras con proporciones de verdad (1,70 m), sin cara, articuladas en cadera, rodilla, hombro y codo para poder
 *  caminar, sentarse, apoyar los brazos en la mesa o gesticular al hablar. Cada una viste lo suyo: los comensales de
 *  calle, el personal de sala con delantal, el host con chaqueta y el cocinero de blanco con gorro (los colores, en salaLooks).
 *  Mirando hacia +z; quien las coloca las gira.
 */

// PersonLook = «cómo va vestida y peinada»
export type PersonLook = {
  skin: string
  hair: string
  shirt: string
  pants: string
  shoes?: string
  // apron = «el color del delantal», solo el personal
  apron?: string
  // hat = «gorro de cocina»
  hat?: boolean
  // longHair = «melena por detrás de los hombros»
  longHair?: boolean
}

// Person = «la figura y sus articulaciones, para moverla en cada fotograma»
export type Person = {
  root: THREE.Group
  hips: THREE.Group
  torso: THREE.Group
  head: THREE.Group
  legs: { thigh: THREE.Group; knee: THREE.Group }[]
  arms: { shoulder: THREE.Group; elbow: THREE.Group }[]
}

// HIP_STANDING, HIP_SEATED = «a qué altura va la cadera de pie y sentada»
const HIP_STANDING = 0.93
const HIP_SEATED = 0.5

/** Prepara las piezas que comparten todas las figuras de una escena y devuelve con qué se arma cada una. */
export function makePeopleKit() {
  const geometry = {
    pelvis: new RoundedBoxGeometry(0.34, 0.18, 0.22, 2, 0.07),
    chest: new THREE.CapsuleGeometry(0.17, 0.3, 6, 18),
    apron: new RoundedBoxGeometry(0.3, 0.62, 0.03, 2, 0.012),
    neck: new THREE.CylinderGeometry(0.05, 0.055, 0.09, 14),
    head: new THREE.SphereGeometry(0.115, 24, 18),
    hair: new THREE.SphereGeometry(0.122, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    longHair: new RoundedBoxGeometry(0.22, 0.3, 0.07, 2, 0.03),
    hat: new THREE.CylinderGeometry(0.11, 0.1, 0.16, 20),
    thigh: new THREE.CapsuleGeometry(0.075, 0.3, 4, 14),
    shin: new THREE.CapsuleGeometry(0.062, 0.32, 4, 14),
    shoe: new RoundedBoxGeometry(0.11, 0.08, 0.26, 2, 0.035),
    upperArm: new THREE.CapsuleGeometry(0.052, 0.22, 4, 12),
    forearm: new THREE.CapsuleGeometry(0.045, 0.2, 4, 12),
    hand: new THREE.SphereGeometry(0.05, 14, 10),
  }
  // Un material por color: las figuras que visten igual comparten el suyo
  const materials = new Map<string, THREE.MeshStandardMaterial>()
  const cloth = (color: string, roughness = 0.82) => {
    const key = `${color}:${roughness}`
    const existing = materials.get(key)
    if (existing) return existing
    const material = new THREE.MeshStandardMaterial({ color, roughness })
    materials.set(key, material)
    return material
  }
  const part = (shape: THREE.BufferGeometry, material: THREE.Material, y = 0) => {
    const mesh = new THREE.Mesh(shape, material)
    mesh.position.y = y
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }

  /** Una figura vestida con `look`, de pie o sentada (`seated`). */
  const makePerson = (look: PersonLook, seated = false): Person => {
    const root = new THREE.Group()
    const skin = cloth(look.skin, 0.6)
    const shirt = cloth(look.shirt)
    const pants = cloth(look.pants)
    const hairMaterial = cloth(look.hair, 0.7)

    const hips = new THREE.Group()
    hips.position.y = seated ? HIP_SEATED : HIP_STANDING
    root.add(hips)
    hips.add(part(geometry.pelvis, pants, 0.03))

    // El tronco, con su delantal si es del personal, el cuello y la cabeza
    const torso = new THREE.Group()
    torso.position.y = 0.1
    hips.add(torso)
    const chest = part(geometry.chest, shirt, 0.27)
    chest.scale.set(1, 1, 0.68)
    torso.add(chest)
    if (look.apron) {
      const apron = part(geometry.apron, cloth(look.apron, 0.75), 0.08)
      apron.position.z = 0.12
      torso.add(apron)
    }
    torso.add(part(geometry.neck, skin, 0.6))
    const head = new THREE.Group()
    head.position.y = 0.74
    torso.add(head)
    const skull = part(geometry.head, skin)
    skull.scale.set(0.92, 1.06, 1)
    head.add(skull)
    const hair = part(geometry.hair, hairMaterial, 0.018)
    hair.rotation.x = -0.32
    head.add(hair)
    if (look.longHair) {
      const back = part(geometry.longHair, hairMaterial, -0.1)
      back.position.z = -0.08
      head.add(back)
    }
    if (look.hat) head.add(part(geometry.hat, cloth('#fbfaf6', 0.7), 0.15))

    // Las piernas: muslo desde la cadera, espinilla desde la rodilla y el zapato
    const legs = [-1, 1].map(side => {
      const thigh = new THREE.Group()
      thigh.position.x = side * 0.09
      hips.add(thigh)
      thigh.add(part(geometry.thigh, pants, -0.21))
      const knee = new THREE.Group()
      knee.position.y = -0.43
      thigh.add(knee)
      knee.add(part(geometry.shin, pants, -0.2))
      const shoe = part(geometry.shoe, cloth(look.shoes ?? '#2a2622', 0.5), -0.44)
      shoe.position.z = 0.05
      knee.add(shoe)
      if (seated) {
        thigh.rotation.x = -Math.PI / 2
        knee.rotation.x = Math.PI / 2
      }
      return { thigh, knee }
    })

    // Los brazos: del hombro al codo y del codo a la mano
    const arms = [-1, 1].map(side => {
      const shoulder = new THREE.Group()
      shoulder.position.set(side * 0.23, 0.44, 0)
      shoulder.rotation.z = side * 0.07
      torso.add(shoulder)
      shoulder.add(part(geometry.upperArm, shirt, -0.16))
      const elbow = new THREE.Group()
      elbow.position.y = -0.32
      shoulder.add(elbow)
      elbow.add(part(geometry.forearm, look.hat ? shirt : skin, -0.14))
      elbow.add(part(geometry.hand, skin, -0.29))
      return { shoulder, elbow }
    })

    return { root, hips, torso, head, legs, arms }
  }

  return { makePerson }
}

/** Sentado a la mesa: un antebrazo apoyado en el borde, girado hacia dentro, y la otra mano en el regazo. */
export function armsOnTable(person: Person) {
  const [lap, table] = person.arms
  table.shoulder.rotation.set(-0.62, 0, -0.35)
  table.elbow.rotation.x = -0.8
  lap.shoulder.rotation.set(-0.3, 0, 0.12)
  lap.elbow.rotation.x = -0.85
}

/** Un paso de caminar: piernas y brazos alternos según `phase` (en radianes), y el leve vaivén del cuerpo. */
export function walkPose(person: Person, phase: number, amount = 1) {
  const swing = Math.sin(phase) * 0.55 * amount
  person.legs[0].thigh.rotation.x = swing
  person.legs[1].thigh.rotation.x = -swing
  person.legs[0].knee.rotation.x = Math.max(0, -Math.sin(phase + 0.6)) * 0.8 * amount
  person.legs[1].knee.rotation.x = Math.max(0, Math.sin(phase + 0.6)) * 0.8 * amount
  person.hips.position.y = HIP_STANDING + Math.abs(Math.cos(phase)) * 0.025 * amount
  person.torso.rotation.y = Math.sin(phase) * 0.06 * amount
}

/** Los colores de piel, pelo y ropa de calle de los comensales, para vestir a cada uno distinto. */
export const SKINS = ['#e3b08c', '#c98f66', '#8f5b3c', '#f0cba8', '#a8714d']
export const HAIRS = ['#2b1d14', '#5a3a22', '#1c1a18', '#8a6a45', '#3d2a1c']
export const SHIRTS = ['#c8553d', '#efe4cc', '#4f6b57', '#d9a441', '#8c5a3c', '#f6f2ea', '#5c5a52', '#a3b18a']
export const PANTS = ['#3b3631', '#5b4a3a', '#2f3a33', '#6e6252', '#24211d']
