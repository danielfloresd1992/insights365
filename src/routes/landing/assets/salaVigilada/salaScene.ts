import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { SceneFactory } from '../../hook/useThreeScene'
import { disposeTree, orbitPosition } from '../three/sceneKit'
import { WATCH_GROUPS } from '../rootSections/watchGroups'
import { bakeStatic, follow, makeFrameClock, nearness, seeded, softSpotTexture, type ReadPosition } from './salaKit'
import { contactShadow, makeFurnitureKit, makeMaterials, piece } from './salaFurniture'
import { makeMarker, type Station } from './salaMarkers'
import type { ScenePalette } from './salaLooks'
import { armsOnTable, makePeopleKit, walkPose, type Person, type PersonLook } from './salaPeople'
import { BAR, CAVA, PASS, ROOM, buildRoom } from './salaRoom'

/*  LA SALA VIGILADA, EN 3D (la escena de SalaVigilada)
 *
 *  Un restaurante en funcionamiento, visto en corte desde arriba como en un plano de arquitecto: luz cálida de
 *  lámparas y apliques, el reflejo del ambiente en el mármol, el latón y el acero (RoomEnvironment), sombras suaves y
 *  sombras de contacto bajo cada mueble. Hay comensales comiendo y esperando, un camarero que va y viene del pase, el
 *  cocinero, el barman, dos del personal hablando, el host con clientes esperando, vapor en los platos y el frío
 *  saliendo de la cava.
 *  Cada familia de alertas tiene su sitio (STATIONS) con su marca de vigilancia. Al bajar, la cámara viaja de un sitio
 *  al siguiente (se aleja un poco a mitad de camino y se acerca al llegar) y la marca de la familia que toca se
 *  enciende con su ficha.
 */

// STATIONS = «dónde pasa cada familia, en el orden de WATCH_GROUPS»
const STATIONS: Station[] = [
  { x: -0.4, z: 1.5, pin: 1.75, radius: 1.15, alert: 0, place: 'Mesa 7', ago: '6 min sin atender' }, // Demoras: la mesa que espera
  { x: 5.45, z: 3.05, pin: 2.15, radius: 0.85, alert: 0, place: 'Entrada', ago: '4 min esperando' }, // Clientes: los de la puerta
  { x: 3.72, z: -0.98, pin: 2.15, radius: 0.85, alert: 2, place: 'Barra', ago: '3 min' }, // Personal: dos hablando
  { x: -3.7, z: -3.75, pin: 2.85, radius: 1.25, alert: 1, place: 'Cocina · pase', ago: 'ahora' }, // Comida: el pase
  { x: -3.0, z: 2.1, pin: 1.75, radius: 1.15, alert: 0, place: 'Mesa 3', ago: '2 min' }, // Protocolo: la mesa sin recoger
  { x: -5.45, z: CAVA.z, pin: 2.55, radius: 0.9, alert: 0, place: 'Cava', ago: '5 min abierta' }, // Local: la cava
]

// FOV = «el ángulo vertical de la cámara»: cerrado, como un teleobjetivo, para que la sala no se deforme
const FOV = 30
// ELEVATION = «lo alta que mira la cámara»; AZIMUTH = «desde qué esquina»: delante a la derecha
const ELEVATION = 0.56
const AZIMUTH = Math.PI / 4
// FIT_WIDTH = «lo ancho que se ve la sala entera desde esa esquina, con margen»
const FIT_WIDTH = 15.2
// FOCUS_PULL = «cuánto se acerca la mirada al sitio de la familia (0 el centro, 1 el sitio)»;
// CLOSE, TRAVEL = «lo cerca que llega la cámara (parte de la distancia de la sala entera) y cuánto se aleja a mitad de camino»
const FOCUS_PULL = 0.62
const CLOSE = 0.5
const TRAVEL = 0.22

/** La escena, con los colores de `palette` (salaLooks). */
export const createSalaScene = (readPosition: ReadPosition, palette: ScenePalette): SceneFactory => (renderer, width, height) => {
  const { light, people } = palette
  // pick = «el color `index` de una lista, dando la vuelta si es corta»
  const pick = (list: string[], index: number) => list[index % list.length]
  const SKINS = people.skins
  const HAIRS = people.hairs
  const SHIRTS = people.shirts
  const PANTS = people.pants
  // STAFF = «el uniforme del personal de sala», con su delantal
  const STAFF: PersonLook = { skin: pick(SKINS, 1), hair: pick(HAIRS, 0), shoes: people.shoes, ...people.staff }

  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = light.exposure

  const scene = new THREE.Scene()
  // El ambiente: una sala neutra hecha luz, para que el mármol, el latón y el acero tengan qué reflejar
  const pmrem = new THREE.PMREMGenerator(renderer)
  const roomEnvironment = new RoomEnvironment()
  const environment = pmrem.fromScene(roomEnvironment, 0.04)
  roomEnvironment.dispose()
  pmrem.dispose()
  scene.environment = environment.texture
  scene.environmentIntensity = light.environment

  const camera = new THREE.PerspectiveCamera(FOV, width / height, 0.5, 140)

  /* La luz: un cielo cálido suave y una luz alta por la derecha que deja sombras largas hacia la izquierda; de noche
     mandan las lámparas (salaLooks) */
  scene.add(new THREE.HemisphereLight(light.sky, light.ground, light.ambient))
  const sun = new THREE.DirectionalLight(light.sun, light.sunIntensity)
  sun.position.set(11, 14, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 50 })
  sun.shadow.bias = -0.0003
  sun.shadow.normalBias = 0.025
  sun.shadow.radius = 4
  scene.add(sun)

  /* El local y sus muebles */
  const materials = makeMaterials(palette)
  const furniture = makeFurnitureKit(materials)
  const fixed = new THREE.Group()
  const room = buildRoom(scene, fixed, materials, furniture, palette)
  const { makePerson } = makePeopleKit()
  const random = seeded(101)
  const guest = (seated = true): Person =>
    makePerson(
      {
        skin: SKINS[Math.floor(random() * SKINS.length)],
        hair: HAIRS[Math.floor(random() * HAIRS.length)],
        shirt: SHIRTS[Math.floor(random() * SHIRTS.length)],
        pants: PANTS[Math.floor(random() * PANTS.length)],
        shoes: people.shoes,
        longHair: random() > 0.55,
      },
      seated,
    )
  // seat = «sienta a alguien en (x, z) mirando a `facing`»: a `fixed` si se queda quieto, a la escena si se anima
  const seat = (person: Person, x: number, z: number, facing: number, parent: THREE.Object3D) => {
    person.root.position.set(x, 0, z)
    person.root.rotation.y = facing
    armsOnTable(person)
    parent.add(person.root)
    return person
  }

  // Las mesas: la que espera (Demoras), la que no se recogió (Protocolo), las que comen y las que están puestas
  type Kind = 'eating' | 'waiting' | 'set' | 'dirty'
  const quarter = Math.PI / 2
  const tables: { x: number; z: number; seats: number[]; diners: number[]; kind: Kind }[] = [
    { x: -3.3, z: -1.0, seats: [quarter, 3 * quarter], diners: [quarter, 3 * quarter], kind: 'eating' },
    { x: -0.9, z: -1.3, seats: [0, quarter, 2 * quarter, 3 * quarter], diners: [0, quarter, 3 * quarter], kind: 'eating' },
    { x: 1.5, z: -0.4, seats: [quarter, 3 * quarter], diners: [], kind: 'set' },
    { x: STATIONS[4].x, z: STATIONS[4].z, seats: [0, quarter, 2 * quarter, 3 * quarter], diners: [quarter, 2 * quarter], kind: 'dirty' },
    { x: STATIONS[0].x, z: STATIONS[0].z, seats: [0, quarter, 2 * quarter, 3 * quarter], diners: [0, 2 * quarter, 3 * quarter], kind: 'waiting' },
    { x: 1.9, z: 2.45, seats: [quarter, 3 * quarter], diners: [], kind: 'set' },
  ]
  tables.forEach((table, tableIndex) => {
    const places = furniture.makeTable(table.x, table.z, table.seats, fixed)
    places.forEach((place, placeIndex) => {
      const taken = table.diners.includes(place.angle)
      const kind: Kind = table.kind === 'dirty' ? 'dirty' : taken ? table.kind : 'set'
      furniture.setPlace(table.x, table.z, place.angle, kind, fixed, tableIndex * 10 + placeIndex)
      if (taken && !(table.kind === 'waiting' && place.angle === 3 * quarter)) seat(guest(), place.x, place.z, place.facing, fixed)
    })
  })
  // El que mira alrededor buscando a alguien, en la mesa que espera: se anima
  const looker = seat(guest(), STATIONS[0].x - 0.6, STATIONS[0].z, quarter, scene)

  // Los bancos corridos: una pareja comiendo en el primero; el segundo, puesto
  seat(guest(), ROOM.left + 0.52, -2.1 - 0.8, 0, fixed)
  seat(guest(), ROOM.left + 0.52, -2.1 + 0.8, Math.PI, fixed)
  for (const side of [-1, 1]) {
    fixed.add(piece(furniture.plate, materials.ceramic, ROOM.left + 0.52, 0.787, -2.1 + side * 0.26))
    fixed.add(piece(furniture.food, materials.foods[side > 0 ? 1 : 3], ROOM.left + 0.52, 0.8, -2.1 + side * 0.26))
    fixed.add(piece(furniture.plate, materials.ceramic, ROOM.left + 0.52, 0.787, 0.7 + side * 0.26))
  }

  // Un cliente en la barra, con su copa
  const barGuest = seat(guest(), 4.7, BAR.z + 0.7, Math.PI, fixed)
  barGuest.hips.position.y = 0.84
  fixed.add(piece(new THREE.CylinderGeometry(0.032, 0.027, 0.11, 18), materials.glass, 4.7, 1.155, BAR.z + 0.3))

  scene.add(bakeStatic(fixed))

  /* Los que se mueven */
  const standing = (look: PersonLook, x: number, z: number, facing: number) => {
    const person = makePerson(look)
    person.root.position.set(x, 0, z)
    person.root.rotation.y = facing
    scene.add(person.root)
    const shadow = contactShadow(materials, 0, 0, 0.75)
    person.root.add(shadow)
    return person
  }
  const facingTo = (fromX: number, fromZ: number, toX: number, toZ: number) => Math.atan2(toX - fromX, toZ - fromZ)

  // El cocinero, detrás del pase
  const cook = standing({ skin: pick(SKINS, 2), hair: pick(HAIRS, 2), shoes: people.shoes, ...people.cook, hat: true }, (PASS.from + PASS.to) / 2 + 0.3, ROOM.back - 0.62, 0)
  // El barman, detrás de la barra
  const bartender = standing({ skin: pick(SKINS, 0), hair: pick(HAIRS, 1), shoes: people.shoes, ...people.bartender }, 4.1, BAR.z - 0.62, 0)
  // Los dos del personal hablando delante de la barra (Personal)
  const talkerA = standing(STAFF, STATIONS[2].x - 0.36, STATIONS[2].z + 0.05, facingTo(STATIONS[2].x - 0.36, STATIONS[2].z, STATIONS[2].x + 0.36, STATIONS[2].z))
  const talkerB = standing({ ...STAFF, skin: pick(SKINS, 3), hair: pick(HAIRS, 3), longHair: true }, STATIONS[2].x + 0.36, STATIONS[2].z - 0.05, facingTo(STATIONS[2].x + 0.36, STATIONS[2].z, STATIONS[2].x - 0.36, STATIONS[2].z))
  // El host mirando su tableta, y dos clientes esperando a que los sienten (Clientes)
  const host = standing({ skin: pick(SKINS, 4), hair: pick(HAIRS, 0), shoes: people.shoes, ...people.host }, room.host.x, room.host.z - 0.42, 0)
  const waitingA = standing({ skin: pick(SKINS, 3), hair: pick(HAIRS, 3), shirt: pick(SHIRTS, 3), pants: pick(PANTS, 1), shoes: people.shoes, longHair: true }, STATIONS[1].x - 0.25, STATIONS[1].z + 0.2, facingTo(STATIONS[1].x, STATIONS[1].z, room.host.x, room.host.z))
  const waitingB = standing({ skin: pick(SKINS, 1), hair: pick(HAIRS, 4), shirt: pick(SHIRTS, 6), pants: pick(PANTS, 0), shoes: people.shoes }, STATIONS[1].x + 0.3, STATIONS[1].z - 0.15, facingTo(STATIONS[1].x + 0.3, STATIONS[1].z, room.host.x, room.host.z))
  // El camarero que va y viene del pase a la mesa, con un plato en la mano a la ida
  const waiter = standing(STAFF, 0, 0, 0)
  const tray = piece(furniture.plate, materials.ceramic, 0, -0.3, 0.02)
  // El antebrazo va hacia delante (hombro −0,35 y codo −1,25): el plato gira lo mismo al revés para quedar plano
  tray.rotation.x = 1.6
  waiter.arms[1].elbow.add(tray)
  const route = [new THREE.Vector2(-3.7, -3.45), new THREE.Vector2(-2.15, -2.55), new THREE.Vector2(-2.0, -0.9), new THREE.Vector2(-1.75, -0.4)]
  const legs = route.slice(1).map((point, index) => point.distanceTo(route[index]))
  const routeLength = legs.reduce((sum, length) => sum + length, 0)
  // WALK_SPEED = «metros por segundo»; PAUSE = «lo que se queda en cada punta»
  const WALK_SPEED = 0.85
  const PAUSE = 1.6
  const lap = (routeLength / WALK_SPEED + PAUSE) * 2
  const pointOnRoute = (distance: number) => {
    let left = distance
    for (let index = 0; index < legs.length; index += 1) {
      if (left <= legs[index]) {
        const from = route[index]
        const to = route[index + 1]
        return { x: from.x + ((to.x - from.x) * left) / legs[index], z: from.y + ((to.y - from.y) * left) / legs[index], heading: Math.atan2(to.x - from.x, to.y - from.y) }
      }
      left -= legs[index]
    }
    const last = route[route.length - 1]
    const before = route[route.length - 2]
    return { x: last.x, z: last.y, heading: Math.atan2(last.x - before.x, last.y - before.y) }
  }

  /* El vapor de los platos del pase y el frío que sale de la cava */
  const puff = (color: string, strength: number) => new THREE.SpriteMaterial({ map: softSpotTexture(color, strength), transparent: true, depthWrite: false, opacity: 0 })
  const steam = room.passPlates.flatMap((origin, plateIndex) =>
    [0, 0.5].map(offset => {
      const sprite = new THREE.Sprite(puff('#ffffff', 0.55))
      scene.add(sprite)
      return { sprite, origin, offset: offset + plateIndex * 0.23 }
    }),
  )
  const mist = [0, 0.2, 0.4, 0.6, 0.8].map(offset => {
    const sprite = new THREE.Sprite(puff('#e6f1f6', 0.7))
    scene.add(sprite)
    return { sprite, offset }
  })

  /* Las marcas de vigilancia de cada familia */
  const markers = WATCH_GROUPS.map((group, index) => makeMarker(scene, group, STATIONS[index], index, palette.card))

  /* La cámara */
  // focus = «la familia que se está enseñando, siguiendo al scroll sin saltos»
  let focus = readPosition()
  let wholeDistance = 30
  const tick = makeFrameClock()
  const target = new THREE.Vector3()
  const center = new THREE.Vector3(0, 0, 0.2)

  const resize = (nextWidth: number, nextHeight: number) => {
    camera.aspect = nextWidth / nextHeight
    const halfTan = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
    wholeDistance = FIT_WIDTH / 2 / halfTan / camera.aspect
    camera.updateProjectionMatrix()
  }
  resize(width, height)

  return {
    restingSeconds: 2.5,
    renderFrame: elapsed => {
      focus = follow(focus, readPosition(), tick(elapsed), 3)
      const from = Math.floor(focus)
      const to = Math.min(STATIONS.length - 1, from + 1)
      const between = focus - from
      const smooth = between * between * (3 - 2 * between)
      const station = { x: STATIONS[from].x + (STATIONS[to].x - STATIONS[from].x) * smooth, z: STATIONS[from].z + (STATIONS[to].z - STATIONS[from].z) * smooth }
      const pin = STATIONS[from].pin + (STATIONS[to].pin - STATIONS[from].pin) * smooth
      // La mirada va del centro hacia el sitio; la cámara se aleja a mitad de camino y se acerca al llegar
      target.set(center.x + (station.x - center.x) * FOCUS_PULL, 0.3 + pin * 0.5, center.z + (station.z - center.z) * FOCUS_PULL)
      const distance = wholeDistance * (CLOSE + TRAVEL * Math.sin(Math.PI * between))
      const azimuth = AZIMUTH + Math.sin(elapsed * 0.2) * 0.035
      camera.position.copy(orbitPosition(target, distance, azimuth, ELEVATION + Math.sin(elapsed * 0.27) * 0.01))
      camera.lookAt(target)

      markers.forEach((marker, index) => marker.update(nearness(focus, index), elapsed))

      // El camarero: va al pase, espera, va a la mesa con el plato, espera y vuelve sin él
      const time = elapsed % lap
      const leg = lap / 2
      const going = time < leg
      const along = Math.min(routeLength, Math.max(0, ((going ? time : time - leg) - PAUSE / 2) * WALK_SPEED))
      const walking = along > 0 && along < routeLength
      const spot = pointOnRoute(going ? along : routeLength - along)
      waiter.root.position.set(spot.x, 0, spot.z)
      waiter.root.rotation.y = going ? spot.heading : spot.heading + Math.PI
      walkPose(waiter, elapsed * 7.2, walking ? 1 : 0)
      tray.visible = going
      waiter.arms[1].shoulder.rotation.x = going ? -0.35 : Math.sin(elapsed * 7.2) * 0.35 * (walking ? 1 : 0)
      waiter.arms[1].elbow.rotation.x = going ? -1.25 : -0.1
      waiter.arms[0].shoulder.rotation.x = -Math.sin(elapsed * 7.2) * 0.35 * (walking ? 1 : 0)

      // El que espera mira a un lado y a otro buscando al camarero
      looker.head.rotation.y = Math.sin(elapsed * 0.9) * 0.75
      looker.torso.rotation.y = Math.sin(elapsed * 0.9 - 0.4) * 0.12
      // Los dos que hablan: uno gesticula, la otra asiente
      talkerA.arms[1].shoulder.rotation.x = -0.5 + Math.sin(elapsed * 2.6) * 0.3
      talkerA.arms[1].elbow.rotation.x = -1.1 + Math.sin(elapsed * 3.1) * 0.25
      talkerA.head.rotation.x = Math.sin(elapsed * 1.7) * 0.06
      talkerB.head.rotation.x = 0.06 + Math.max(0, Math.sin(elapsed * 2.2)) * 0.12
      talkerB.arms[0].shoulder.rotation.x = -0.25
      talkerB.arms[0].elbow.rotation.x = -1.4
      // El host con la cabeza en su tableta; los que esperan cambian el peso de pie
      host.head.rotation.x = 0.38
      for (const { shoulder, elbow } of host.arms) {
        shoulder.rotation.x = -0.55
        elbow.rotation.x = -0.9
      }
      waitingA.hips.rotation.z = Math.sin(elapsed * 0.8) * 0.03
      waitingB.head.rotation.y = Math.sin(elapsed * 0.5 + 1) * 0.4
      // El cocinero emplata y el barman seca un vaso
      cook.arms[0].shoulder.rotation.x = -0.7 + Math.sin(elapsed * 2.4) * 0.15
      cook.arms[1].shoulder.rotation.x = -0.7 + Math.sin(elapsed * 2.4 + 1.6) * 0.15
      cook.arms[0].elbow.rotation.x = -0.9
      cook.arms[1].elbow.rotation.x = -0.9
      cook.root.position.x = (PASS.from + PASS.to) / 2 + Math.sin(elapsed * 0.35) * 0.55
      bartender.arms[0].shoulder.rotation.x = -0.6
      bartender.arms[0].elbow.rotation.x = -1.2 + Math.sin(elapsed * 4) * 0.2
      bartender.arms[1].shoulder.rotation.x = -0.6
      bartender.arms[1].elbow.rotation.x = -1.2 + Math.sin(elapsed * 4 + 1) * 0.2

      // El vapor sube y se deshace; el frío de la cava se arrastra por el suelo
      for (const { sprite, origin, offset } of steam) {
        const life = (elapsed * 0.45 + offset) % 1
        sprite.position.set(origin.x + Math.sin(life * 6 + offset * 9) * 0.05, origin.y + life * 0.55, origin.z)
        sprite.scale.setScalar(0.12 + life * 0.3)
        sprite.material.opacity = Math.sin(life * Math.PI) * 0.5
      }
      for (const { sprite, offset } of mist) {
        const life = (elapsed * 0.22 + offset) % 1
        sprite.position.set(room.cavaMist.x + life * 1.3, room.cavaMist.y + life * 0.15, room.cavaMist.z + Math.sin(life * 4 + offset * 7) * 0.25)
        sprite.scale.setScalar(0.4 + life * 0.9)
        sprite.material.opacity = Math.sin(life * Math.PI) * 0.45
      }
      // La puerta de la cava se mece entreabierta; la cámara barre la sala con el piloto parpadeando
      room.cavaDoor.rotation.y = 0.62 + Math.sin(elapsed * 0.7) * 0.05
      room.cctv.rotation.y = Math.sin(elapsed * 0.35) * 0.55
      room.ledMaterial.color.set(elapsed % 1.4 < 0.7 ? '#ff3b30' : '#5a1512')

      renderer.render(scene, camera)
    },
    resize,
    dispose: () => {
      disposeTree(scene)
      environment.dispose()
    },
  }
}
