import { paintTexture, seeded } from './salaKit'

/*  LAS TEXTURAS DE LA SALA, PINTADAS A MANO EN UN LIENZO (salaVigilada/)
 *
 *  Nada se descarga: la tarima, el yeso, el zócalo, el nogal, el mármol, el cuero, la alfombra, los cuadros y lo que
 *  se ve por las ventanas se pintan al montar la escena, siempre igual porque el azar lleva semilla. Los colores son
 *  los de la casa (verde, marfil, óxido, ocre, tabaco, salvia) con los tonos de la madera y la piedra de verdad.
 */

// PLANK_METERS = «los metros de suelo que cubre un lienzo de tarima»; PLANK_WIDTH = «lo ancha que es una tabla»
export const PLANK_METERS = 2.4
const PLANK_WIDTH = 0.16

/** La tarima de roble: tablas de largo distinto, cada una con su tono, su veta y sus juntas. */
export function plankTexture(repeat: [number, number]) {
  const random = seeded(7)
  return paintTexture(
    1024,
    1024,
    (context, width, height) => {
      const pixelsPerMeter = width / PLANK_METERS
      const rowHeight = PLANK_WIDTH * pixelsPerMeter
      const rows = Math.round(height / rowHeight)
      const rowSize = height / rows
      for (let row = 0; row < rows; row += 1) {
        const y = row * rowSize
        let x = -random() * width * 0.5
        while (x < width) {
          const length = (0.7 + random() * 0.9) * pixelsPerMeter
          const light = 50 + random() * 12
          const hue = 28 + random() * 8
          // Cada tabla se pinta dos veces si cruza el borde, para que el lienzo empalme consigo mismo
          for (const shift of [0, width]) {
            const left = x - shift
            if (left + length < 0 || left > width) continue
            context.fillStyle = `hsl(${hue}, ${42 + random() * 10}%, ${light}%)`
            context.fillRect(left, y, length, rowSize)
            // La veta: líneas largas y finas, un poco onduladas
            for (let grain = 0; grain < 9; grain += 1) {
              const grainY = y + random() * rowSize
              context.strokeStyle = `rgba(92, 58, 28, ${0.05 + random() * 0.09})`
              context.lineWidth = 0.6 + random() * 1.4
              context.beginPath()
              context.moveTo(left, grainY)
              context.bezierCurveTo(left + length * 0.3, grainY + (random() - 0.5) * 6, left + length * 0.7, grainY + (random() - 0.5) * 6, left + length, grainY)
              context.stroke()
            }
            // La junta del final de la tabla
            context.fillStyle = 'rgba(70, 44, 20, 0.55)'
            context.fillRect(left + length - 1.5, y, 1.5, rowSize)
          }
          x += length
        }
        // La junta entre filas
        context.fillStyle = 'rgba(70, 44, 20, 0.5)'
        context.fillRect(0, y, width, 1.6)
      }
    },
    { repeat },
  )
}

/** El yeso marfil de las paredes: casi liso, con un moteado muy suave. */
export function plasterTexture(repeat: [number, number]) {
  const random = seeded(11)
  return paintTexture(
    512,
    512,
    (context, width, height) => {
      context.fillStyle = '#f1e8d6'
      context.fillRect(0, 0, width, height)
      for (let blot = 0; blot < 40; blot += 1) {
        const radius = 30 + random() * 90
        const x = random() * width
        const y = random() * height
        const glow = context.createRadialGradient(x, y, 0, x, y, radius)
        const tone = random() > 0.5 ? '255, 252, 242' : '214, 200, 172'
        glow.addColorStop(0, `rgba(${tone}, 0.12)`)
        glow.addColorStop(1, `rgba(${tone}, 0)`)
        context.fillStyle = glow
        context.fillRect(x - radius, y - radius, radius * 2, radius * 2)
      }
      for (let speck = 0; speck < 5000; speck += 1) {
        context.fillStyle = random() > 0.5 ? 'rgba(255, 255, 255, 0.06)' : 'rgba(120, 100, 70, 0.05)'
        context.fillRect(random() * width, random() * height, 1.4, 1.4)
      }
    },
    { repeat },
  )
}

/** El zócalo de madera pintada en el verde de la casa, de tablas verticales con su sombra y su brillo. */
export function wainscotTexture(repeat: [number, number]) {
  const random = seeded(13)
  return paintTexture(
    512,
    256,
    (context, width, height) => {
      context.fillStyle = '#2f5039'
      context.fillRect(0, 0, width, height)
      const boards = 4
      for (let board = 0; board < boards; board += 1) {
        const x = (board / boards) * width
        context.fillStyle = `rgba(255, 255, 255, ${0.02 + random() * 0.03})`
        context.fillRect(x + 3, 0, width / boards - 6, height)
        context.fillStyle = 'rgba(10, 24, 14, 0.55)'
        context.fillRect(x, 0, 2.5, height)
        context.fillStyle = 'rgba(255, 255, 255, 0.12)'
        context.fillRect(x + 2.5, 0, 1.2, height)
      }
    },
    { repeat },
  )
}

/** El nogal de sillas, bancos y mesas: un tono tabaco con vetas largas. */
export function walnutTexture() {
  const random = seeded(17)
  return paintTexture(512, 512, (context, width, height) => {
    context.fillStyle = '#6a4127'
    context.fillRect(0, 0, width, height)
    for (let grain = 0; grain < 140; grain += 1) {
      const y = random() * height
      context.strokeStyle = random() > 0.4 ? `rgba(40, 22, 10, ${0.08 + random() * 0.14})` : `rgba(160, 110, 70, ${0.06 + random() * 0.1})`
      context.lineWidth = 0.8 + random() * 2.4
      context.beginPath()
      context.moveTo(0, y)
      context.bezierCurveTo(width * 0.33, y + (random() - 0.5) * 22, width * 0.66, y + (random() - 0.5) * 22, width, y + (random() - 0.5) * 8)
      context.stroke()
    }
  })
}

/** El mármol blanco de la barra y de las mesas redondas: piedra marfil con vetas grises difuminadas. */
export function marbleTexture() {
  const random = seeded(19)
  return paintTexture(512, 512, (context, width, height) => {
    context.fillStyle = '#f3efe7'
    context.fillRect(0, 0, width, height)
    for (let vein = 0; vein < 14; vein += 1) {
      context.save()
      context.filter = `blur(${random() > 0.6 ? 2.5 : 0.6}px)`
      context.strokeStyle = `rgba(120, 112, 100, ${0.12 + random() * 0.22})`
      context.lineWidth = 0.6 + random() * 2.2
      context.beginPath()
      let x = random() * width
      let y = 0
      context.moveTo(x, y)
      while (y < height) {
        const nextX = x + (random() - 0.5) * 120
        const nextY = y + 40 + random() * 80
        context.quadraticCurveTo(x + (random() - 0.5) * 80, (y + nextY) / 2, nextX, nextY)
        x = nextX
        y = nextY
      }
      context.stroke()
      context.restore()
    }
  })
}

/** El cuero óxido de los bancos corridos: el color con poros y algún brillo de uso. */
export function leatherTexture() {
  const random = seeded(23)
  return paintTexture(256, 256, (context, width, height) => {
    context.fillStyle = '#93462a'
    context.fillRect(0, 0, width, height)
    for (let pore = 0; pore < 2600; pore += 1) {
      context.fillStyle = random() > 0.5 ? 'rgba(60, 20, 8, 0.12)' : 'rgba(220, 150, 110, 0.08)'
      context.fillRect(random() * width, random() * height, 1.6, 1.6)
    }
  })
}

/** La alfombra bajo las mesas del centro: lana arena con una cenefa verde, un filo ocre y un rombo apenas marcado. */
export function rugTexture() {
  const random = seeded(29)
  return paintTexture(1024, 768, (context, width, height) => {
    context.fillStyle = '#d9c8a4'
    context.fillRect(0, 0, width, height)
    context.strokeStyle = '#2f5039'
    context.lineWidth = 46
    context.strokeRect(23, 23, width - 46, height - 46)
    context.strokeStyle = '#c9952f'
    context.lineWidth = 8
    context.strokeRect(70, 70, width - 140, height - 140)
    context.strokeStyle = 'rgba(122, 92, 50, 0.16)'
    context.lineWidth = 3
    for (let column = 0; column < 9; column += 1) {
      for (let row = 0; row < 6; row += 1) {
        const x = 130 + column * ((width - 260) / 8)
        const y = 130 + row * ((height - 260) / 5)
        context.beginPath()
        context.moveTo(x, y - 22)
        context.lineTo(x + 22, y)
        context.lineTo(x, y + 22)
        context.lineTo(x - 22, y)
        context.closePath()
        context.stroke()
      }
    }
    // Las fibras de la lana
    for (let fiber = 0; fiber < 9000; fiber += 1) {
      context.fillStyle = random() > 0.5 ? 'rgba(255, 250, 235, 0.07)' : 'rgba(90, 66, 36, 0.06)'
      context.fillRect(random() * width, random() * height, 2, 1)
    }
  })
}

/** Lo que se ve por una ventana: el cielo de la tarde, árboles desenfocados y la acera, muy claro, como a contraluz. */
export function windowViewTexture(seed: number) {
  const random = seeded(seed)
  return paintTexture(256, 320, (context, width, height) => {
    const sky = context.createLinearGradient(0, 0, 0, height)
    sky.addColorStop(0, '#e4eef0')
    sky.addColorStop(0.55, '#f7f1df')
    sky.addColorStop(1, '#e8dcc2')
    context.fillStyle = sky
    context.fillRect(0, 0, width, height)
    context.filter = 'blur(9px)'
    for (let tree = 0; tree < 10; tree += 1) {
      context.fillStyle = random() > 0.5 ? 'rgba(122, 158, 98, 0.75)' : 'rgba(158, 184, 116, 0.7)'
      context.beginPath()
      context.arc(random() * width, height * (0.35 + random() * 0.25), 30 + random() * 40, 0, Math.PI * 2)
      context.fill()
    }
    context.fillStyle = 'rgba(206, 194, 170, 0.9)'
    context.fillRect(-20, height * 0.78, width + 40, height * 0.3)
    context.filter = 'none'
  })
}

/** Un cuadro abstracto para la pared de los bancos, con los colores de la casa sobre marfil. */
export function paintingTexture(seed: number) {
  const random = seeded(seed)
  const colors = ['#9a4a26', '#d9a441', '#4f6b57', '#6b4428', '#c8553d', '#7bbf2a']
  return paintTexture(300, 380, (context, width, height) => {
    context.fillStyle = '#f4ecda'
    context.fillRect(0, 0, width, height)
    for (let shape = 0; shape < 6; shape += 1) {
      context.fillStyle = colors[Math.floor(random() * colors.length)]
      context.globalAlpha = 0.85
      context.beginPath()
      if (random() > 0.5) {
        context.arc(random() * width, random() * height, 30 + random() * 70, 0, Math.PI * 2)
      } else {
        context.rect(random() * width * 0.7, random() * height * 0.8, 40 + random() * 120, 20 + random() * 90)
      }
      context.fill()
    }
    context.globalAlpha = 1
    context.strokeStyle = '#2f2a1e'
    context.lineWidth = 3
    context.beginPath()
    context.moveTo(width * 0.15, height * (0.2 + random() * 0.6))
    context.bezierCurveTo(width * 0.4, height * random(), width * 0.6, height * random(), width * 0.85, height * (0.2 + random() * 0.6))
    context.stroke()
  })
}

/** Los azulejos blancos de la cocina, en hilera, con su junta gris. */
export function tileTexture(repeat: [number, number]) {
  return paintTexture(
    256,
    256,
    (context, width, height) => {
      context.fillStyle = '#b9b5ac'
      context.fillRect(0, 0, width, height)
      const rows = 8
      const tileHeight = height / rows
      const tileWidth = width / 4
      for (let row = 0; row < rows; row += 1) {
        const offset = row % 2 ? tileWidth / 2 : 0
        for (let column = -1; column < 5; column += 1) {
          context.fillStyle = '#f6f4ee'
          context.fillRect(column * tileWidth + offset + 1.5, row * tileHeight + 1.5, tileWidth - 3, tileHeight - 3)
        }
      }
    },
    { repeat },
  )
}
