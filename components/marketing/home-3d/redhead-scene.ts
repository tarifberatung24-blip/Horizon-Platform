import { CircleGeometry, CylinderGeometry, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, SphereGeometry, TorusGeometry } from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { createStage, type SceneHandle } from "./stage"

const LOOP = 7
const ease = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x * x * (3 - 2 * x))

/** A padlock comes out of the red helmet, stands on top of it and snaps shut. One round takes 7 s; a drag turns both. */
export function createRedheadScene(box: HTMLElement): SceneHandle {
  let time = 0
  let turn = 0
  let drag: { x: number; turn: number } | null = null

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

  const brass = new MeshPhysicalMaterial({ color: 0xd9a032, metalness: 0.9, roughness: 0.24, clearcoat: 1, clearcoatRoughness: 0.1 })
  const steel = new MeshStandardMaterial({ color: 0xdfe3ee, metalness: 1, roughness: 0.16 })
  const lock = new Group()
  const body = new Mesh(new RoundedBoxGeometry(1.8, 1.42, 0.62, 8, 0.2), brass)
  const plate = new Mesh(new CylinderGeometry(0.36, 0.36, 0.05, 48), steel)
  plate.rotation.x = Math.PI / 2
  plate.position.z = 0.32
  const hole = new Mesh(new CircleGeometry(0.12, 32), dark)
  hole.position.set(0, 0.07, 0.352)
  const slot = new Mesh(new CylinderGeometry(0.05, 0.09, 0.26, 24), dark)
  slot.scale.z = 0.1
  slot.position.set(0, -0.09, 0.35)
  // The shackle turns around its left leg, as on a real padlock.
  const shackle = new Group()
  const reach = 0.52
  const bow = new Mesh(new TorusGeometry(reach, 0.125, 20, 64, Math.PI), steel)
  bow.position.set(reach, 0.3, 0)
  const longLeg = new Mesh(new CylinderGeometry(0.125, 0.125, 1.1, 32), steel)
  longLeg.position.y = -0.25
  const shortLeg = new Mesh(new CylinderGeometry(0.125, 0.125, 0.5, 32), steel)
  shortLeg.position.set(reach * 2, 0.05, 0)
  shackle.add(bow, longLeg, shortLeg)
  lock.add(body, plate, hole, slot, shackle)

  const stage = createStage(box, {
    fov: 28,
    paint({ scene, renderer }, light) {
      renderer.toneMappingExposure = 1.05
      scene.environmentIntensity = light ? 0.6 : 0.5
    },
    frame(camera) {
      const k = Math.tan((14 * Math.PI) / 180)
      camera.position.set(0, 0.95, Math.max(2.15 / k, 1.7 / (k * camera.aspect)) + 0.4)
      camera.lookAt(0, 0.33, 0)
    },
    draw(delta) {
      time += delta
      const c = time % LOOP
      const out = ease((c - 0.4) / 1.1) * (1 - ease((c - 6) / 0.8))
      const swing = 1 - ease((c - 1.9) / 0.45)
      const lift = 1 - ease((c - 2.4) / 0.16)
      const snap = c > 2.55 && c < 3.1 ? Math.sin((c - 2.55) * 40) * (3.1 - c) * 0.07 : 0
      if (!drag) turn *= Math.exp(-delta * 1.5) // let go: back to the front

      group.rotation.y = turn
      helmet.position.y = -0.95 - Math.abs(snap) * 0.6
      helmet.rotation.set(0.12, -0.35 + Math.sin(time * 0.8) * 0.08, 0)
      // It stands on the crown, which is at -0.05; before and after it is small enough to fit inside the helmet.
      lock.position.y = -0.75 + out * (1.24 + lift * 0.16) + snap
      lock.scale.setScalar(0.05 + out * 0.75)
      lock.visible = out > 0.02
      lock.rotation.set(0, -0.3 + Math.sin(time * 0.8) * 0.08, 0)
      shackle.position.set(-reach, 0.72 + lift * 0.36, 0)
      shackle.rotation.y = -swing * 0.75
    },
  })
  const group = new Group()
  group.add(helmet, lock)
  stage.scene.add(group)

  const events = new AbortController()
  const { signal } = events
  box.addEventListener("pointerdown", (event) => {
    drag = { x: event.clientX, turn }
    box.setPointerCapture(event.pointerId)
  }, { signal })
  box.addEventListener("pointermove", (event) => {
    if (drag) turn = drag.turn + (event.clientX - drag.x) * 0.012
  }, { signal })
  for (const type of ["pointerup", "pointercancel"] as const) box.addEventListener(type, () => (drag = null), { signal })

  stage.start()
  return {
    dispose() {
      events.abort()
      stage.dispose()
    },
  }
}
