import { CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, SphereGeometry, TorusGeometry, Vector3 } from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { canvasTexture, createStage, prefersCalm, type SceneHandle } from "./stage"

export type RedheadLabels = { letter: string; explanation: string; wrong: string; fixed: string; rightDate: string; wrongDate: string }

const WIDTH = 2.75
const HEIGHT = 1.95
const LOOP = 10
const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x))

type Verdict = { ok: boolean; text: string }

/**
 * A red helmet with a headlamp compares the date in the letter with the date in the explanation,
 * catches the wrong one, and the plate turns over with the corrected date. One round takes 10 s.
 */
export function createRedheadScene(box: HTMLElement, labels: RedheadLabels, font: string): SceneHandle {
  const calm = prefersCalm()
  let running = !calm
  let time = 0
  let light = false
  let look = ""

  const face = (label: string, value: string, verdict: Verdict | null, color: string) =>
    canvasTexture(1100, 780, (g) => {
      g.fillStyle = g.strokeStyle = color
      g.textAlign = "center"
      g.globalAlpha = 0.78
      g.font = `600 82px ${font}`
      g.fillText(label, 550, 170)
      g.globalAlpha = 1
      g.font = `700 178px ${font}`
      g.fillText(value, 550, 430)
      if (!verdict) return
      g.font = `600 92px ${font}`
      const x = 550 - (g.measureText(verdict.text).width + 110) / 2
      g.textAlign = "left"
      g.fillText(verdict.text, x + 110, 650)
      g.lineWidth = 17
      g.lineCap = g.lineJoin = "round"
      g.beginPath()
      const lines = verdict.ok ? [[4, 620, 30, 648, 76, 588]] : [[10, 590, 66, 646], [66, 590, 10, 646]]
      for (const [startX, startY, ...rest] of lines) {
        g.moveTo(x + startX!, startY!)
        for (let i = 0; i < rest.length; i += 2) g.lineTo(x + rest[i]!, rest[i + 1]!)
      }
      g.stroke()
    }).texture
  const facesFor = (isLight: boolean) => {
    const ink = isLight ? "#111111" : "#ffffff"
    return {
      letter: face(labels.letter, labels.rightDate, null, ink),
      ask: face(labels.explanation, labels.wrongDate, null, ink),
      bad: face(labels.explanation, labels.wrongDate, { ok: false, text: labels.wrong }, isLight ? "#ffffff" : "#1a1200"),
      ok: face(labels.explanation, labels.rightDate, { ok: true, text: labels.fixed }, ink),
    }
  }
  const textures = { light: facesFor(true), dark: facesFor(false) }
  type Look = keyof typeof textures.light

  const slab = new RoundedBoxGeometry(WIDTH, HEIGHT, 0.3, 6, 0.14)
  const frame = new RoundedBoxGeometry(WIDTH + 0.11, HEIGHT + 0.11, 0.2, 6, 0.1)
  const plane = new PlaneGeometry(WIDTH * 0.94, HEIGHT * 0.94)
  const plate = (x: number) => {
    const body = new Group()
    const glass = new MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06, roughness: 0.18 })
    const edge = new MeshStandardMaterial({ metalness: 1, roughness: 0.2 })
    const front = new MeshBasicMaterial({ transparent: true, toneMapped: false })
    const shown = new Mesh(plane, front)
    shown.position.z = 0.156
    body.add(new Mesh(slab, glass), new Mesh(frame, edge), shown)
    body.position.set(x, -0.95, 0)
    return { body, glass, edge, front }
  }
  const letter = plate(-1.62)
  const answer = plate(1.62)
  const dress = ({ glass, edge, front }: typeof letter, state: Look) => {
    const bad = state === "bad"
    front.map = textures[light ? "light" : "dark"][state]
    front.needsUpdate = true
    glass.color.set(bad ? (light ? 0x17181d : 0xffb52e) : light ? 0xffffff : 0x10173f)
    glass.metalness = light || bad ? 0 : 0.35
    edge.color.set(bad ? (light ? 0x3a3b42 : 0xffd27a) : light ? 0xc9c9cf : 0x9fb0ff)
  }

  const helmet = new Group()
  const shell = new MeshPhysicalMaterial({ color: 0xc4121f, clearcoat: 1, clearcoatRoughness: 0.05, roughness: 0.28, side: DoubleSide })
  const dark = new MeshStandardMaterial({ color: 0x22242c, roughness: 0.5, metalness: 0.4 })
  const dome = new Mesh(new SphereGeometry(1, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2), shell)
  dome.scale.set(1, 0.92, 1.16)
  const brim = new Mesh(new CylinderGeometry(1.24, 1.3, 0.1, 64), shell)
  brim.scale.set(0.96, 1, 1.2)
  brim.position.z = 0.08
  const band = new Mesh(new TorusGeometry(1.02, 0.05, 12, 64), dark)
  band.rotation.x = Math.PI / 2
  band.scale.set(1, 1.16, 1.3)
  band.position.y = 0.13
  const socket = new Mesh(new CylinderGeometry(0.27, 0.22, 0.26, 40), dark)
  socket.rotation.x = Math.PI / 2
  socket.position.set(0, 0.36, 1.2)
  const lamp = new Mesh(new CircleGeometry(0.22, 40), new MeshBasicMaterial({ color: 0xfff6da, toneMapped: false }))
  lamp.position.set(0, 0.36, 1.335)
  helmet.add(dome, brim, band, socket, lamp)
  for (const x of [-0.34, 0, 0.34]) {
    const ridge = new Mesh(new TorusGeometry(Math.sqrt(1 - x * x), 0.06, 12, 48, Math.PI), shell)
    ridge.rotation.y = Math.PI / 2
    ridge.scale.set(1.17, 0.94, 1)
    ridge.position.x = x
    helmet.add(ridge)
  }
  helmet.scale.setScalar(0.92)

  const fade = canvasTexture(8, 256, (g) => {
    const gradient = g.createLinearGradient(0, 0, 0, 256)
    gradient.addColorStop(0, "rgba(255,255,255,.95)")
    gradient.addColorStop(1, "rgba(255,255,255,0)")
    g.fillStyle = gradient
    g.fillRect(0, 0, 8, 256)
  }).texture
  const beamLight = new MeshBasicMaterial({ map: fade, transparent: true, depthWrite: false, side: DoubleSide, toneMapped: false })
  const beam = new Mesh(new CylinderGeometry(0.2, 1.15, 1, 48, 1, true), beamLight)
  const from = new Vector3()
  const to = new Vector3()
  const down = new Vector3(0, -1, 0)

  const stage = createStage(box, {
    fov: 28,
    paint({ scene, renderer }, isLight) {
      light = isLight
      look = ""
      beamLight.color.set(light ? 0xa8a292 : 0xffe9b0)
      renderer.toneMappingExposure = 1.05
      scene.environmentIntensity = light ? 0.5 : 0.42
    },
    frame(camera) {
      const k = Math.tan((14 * Math.PI) / 180)
      camera.position.set(0, 0.35, Math.max(2.35 / k, 3.3 / (k * camera.aspect)) + 0.3)
      camera.lookAt(0, 0.1, 0)
    },
    draw(delta) {
      if (running) time += delta
      const c = calm ? 9 : time % LOOP // without motion: the corrected end state
      const state: Look = c < 3 ? "ask" : c < 5.9 ? "bad" : "ok"
      if (look !== state) {
        look = state
        dress(letter, "letter")
        dress(answer, state)
      }
      const turn = ease(c - 5.4)
      letter.body.rotation.y = 0.1
      answer.body.rotation.set(0, -0.1 + (turn < 0.5 ? turn : turn - 1) * Math.PI, c > 3 && c < 3.6 ? Math.sin(c * 42) * 0.035 : 0)
      answer.body.position.z = Math.sin(turn * Math.PI) * 0.9 + (c > 3 && c < 5.4 ? 0.25 * ease((c - 3) * 3) : 0)

      const side = -1 + 2 * ease((c - 1.6) / 0.7)
      const lit = c < 0.3 ? 0 : c < 5.3 ? Math.min(1, (c - 0.3) * 3) : Math.max(0, 1 - (c - 5.3) * 3)
      helmet.position.set(0, 1.05 + Math.sin(time * 1.3) * 0.04, 0.2)
      helmet.rotation.set(0.22, side * 0.55 * (c > 8 ? 1 - ease(c - 8) : 1), 0)
      helmet.updateMatrixWorld()
      helmet.localToWorld(from.set(0, 0.36, 1.34))
      to.set(side * 1.62, -0.75, 0.3)
      beam.position.copy(from).lerp(to, 0.5)
      beam.scale.set(1, from.distanceTo(to), 1)
      beam.quaternion.setFromUnitVectors(down, to.sub(from).normalize())
      beamLight.opacity = calm ? 0 : lit * (light ? 0.42 : 0.5)
    },
  })
  stage.scene.add(letter.body, answer.body, helmet, beam)
  stage.start()
  return {
    running,
    setRunning: (value) => (running = value),
    dispose() {
      for (const set of Object.values(textures)) for (const texture of Object.values(set)) texture.dispose()
      stage.dispose()
    },
  }
}
