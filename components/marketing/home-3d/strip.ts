import { CatmullRomCurve3, Group, Mesh, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, PlaneGeometry, PointLight, Raycaster, Texture, TubeGeometry, Vector2, Vector3, SRGBColorSpace } from "three"
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js"
import { canvasTexture, createStage, prefersCalm, type SceneHandle } from "./stage"

export type StripOptions = {
  count: number
  /** Size of one glass plate and the distance between two of them. */
  width: number
  height: number
  gap: number
  /** Camera height, distance and the height it looks at. */
  camera: { y: number; z: number; look: number }
  /** Draws what stands on plate `index`; the canvas is `FACE_WIDTH` wide. */
  face: (g: CanvasRenderingContext2D, index: number, light: boolean) => void
  /** Optional picture that floats in front of the plate. */
  picture?: { src: (index: number, light: boolean) => string; width: number; height: number; y: number }
  onCentre: (index: number) => void
  /** `x` and `y` run from 0 to 1 over the plate, from the top left. */
  onTap?: (index: number, x: number, y: number) => void
}

export type StripHandle = SceneHandle & {
  /** The plate that plays its recording: it glides to the middle, comes forward and waits. */
  setPlaying: (index: number) => void
  /** The plate that has keyboard focus: it glides to the middle. */
  setFocused: (index: number) => void
}

export const FACE_WIDTH = 840
const FACE = 0.92
const SPEED = 0.85

/** A moving strip of glass plates on two metal rails, with a reflection below. */
export function createStrip(box: HTMLElement, options: StripOptions): StripHandle {
  const { count, width, height, gap } = options
  const total = count * 2
  const length = total * gap
  const calm = prefersCalm()
  let light = false

  const glass = new MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.06 })
  const edge = new MeshStandardMaterial({ metalness: 1, roughness: 0.18 })
  const rail = new MeshStandardMaterial({ metalness: 1, roughness: 0.28 })
  const rim = new PointLight(0x5a6cff, 60, 30)
  rim.position.set(5, 3, -3)

  const faceHeight = Math.round((FACE_WIDTH * height) / width)
  const faces = Array.from({ length: count }, () => {
    const { texture, g } = canvasTexture(FACE_WIDTH, faceHeight, () => undefined)
    return { texture, g, material: new MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }) }
  })
  const paintFaces = () =>
    faces.forEach(({ g, texture }, index) => {
      g.clearRect(0, 0, FACE_WIDTH, faceHeight)
      options.face(g, index, light)
      texture.needsUpdate = true
    })

  const picture = options.picture
  const pictures = picture ? faces.map(() => new MeshBasicMaterial({ transparent: true, toneMapped: false, opacity: 0, depthWrite: false })) : []
  const loaded = new Map<string, Texture>()
  const showPicture = (index: number) => {
    const material = pictures[index]
    if (!picture || !material) return
    const src = picture.src(index, light)
    const show = (texture: Texture) => {
      if (src !== picture.src(index, light)) return
      material.map = texture
      material.opacity = 1
      material.needsUpdate = true
    }
    const known = loaded.get(src)
    if (known) return show(known)
    const image = new Image()
    image.onload = () => {
      const texture = new Texture(image)
      texture.colorSpace = SRGBColorSpace
      texture.anisotropy = 8
      texture.needsUpdate = true
      loaded.set(src, texture)
      show(texture)
    }
    image.src = src
  }

  const world = new Group()
  const mirror = new Group()
  mirror.scale.y = -1
  mirror.position.y = -height - 0.42
  const slab = new RoundedBoxGeometry(width, height, 0.3, 6, 0.14)
  const frame = new RoundedBoxGeometry(width + 0.09, height + 0.09, 0.2, 6, 0.1)
  const plane = new PlaneGeometry(width * FACE, height * FACE)
  const picturePlane = picture ? new PlaneGeometry(picture.width, picture.height) : null
  const hits: Mesh[] = []
  const sets = [world, mirror].map((parent) =>
    Array.from({ length: total }, (_, index) => {
      const plate = new Group()
      const body = new Mesh(slab, glass)
      plate.add(body, new Mesh(frame, edge))
      if (parent === world) {
        const front = new Mesh(plane, faces[index % count]!.material)
        front.position.z = 0.153
        plate.add(front)
        if (picture && picturePlane) {
          const shown = new Mesh(picturePlane, pictures[index % count]!)
          shown.position.set(0, picture.y, 0.36)
          plate.add(shown)
        }
        body.userData.index = index
        hits.push(body)
      }
      parent.add(plate)
      return plate
    }),
  )
  const bend = (s: number) => -s * s * 0.034
  const wave = (s: number) => Math.sin(s * 0.42) * 0.1
  const railPoints = (y: number) => Array.from({ length: 61 }, (_, i) => new Vector3((i - 30) * 0.5, y + wave((i - 30) * 0.5), bend((i - 30) * 0.5) - 0.2))
  for (const y of [height * 0.25, -height * 0.25]) world.add(new Mesh(new TubeGeometry(new CatmullRomCurve3(railPoints(y)), 160, 0.055, 10), rail))

  const lift = Array<number>(total).fill(0)
  let shift = length / 2 // plate 0 starts in the middle
  let running = !calm
  let playing = -1
  let focused = -1
  let hovered = -1
  let centre = -1
  let drag: { x: number; y: number; shift: number; hit: ReturnType<typeof pick>; far: boolean } | null = null
  const place = (index: number) => ((((index * gap + shift) % length) + length) % length) - length / 2

  const stage = createStage(box, {
    fov: 26,
    paint({ scene, renderer }, isLight) {
      light = isLight
      glass.color.set(light ? 0xffffff : 0x10173f)
      glass.roughness = light ? 0.22 : 0.16
      glass.metalness = light ? 0 : 0.35
      edge.color.set(light ? 0xc9c9cf : 0x9fb0ff)
      rail.color.set(light ? 0x9b9ba3 : 0x6f7fd8)
      rim.intensity = light ? 0 : 60
      scene.environmentIntensity = light ? 0.85 : 0.7
      renderer.toneMappingExposure = light ? 1.05 : 1.1
      paintFaces()
      pictures.forEach((_, index) => showPicture(index))
    },
    frame(camera) {
      camera.position.set(0, options.camera.y, options.camera.z)
      camera.lookAt(0, options.camera.look, 0)
    },
    draw(delta) {
      const goal = playing >= 0 ? playing : focused
      if (!drag) {
        if (goal >= 0) {
          const [a, b] = [place(goal), place(goal + count)]
          shift -= (Math.abs(a) < Math.abs(b) ? a : b) * (calm ? 1 : Math.min(1, delta * 4))
        } else if (running && hovered < 0) shift -= delta * SPEED
      }
      let nearest = Infinity
      let middle = 0
      for (let index = 0; index < total; index++) {
        const s = place(index)
        const up = hovered === index || (playing === index % count && Math.abs(s) < gap / 2)
        lift[index]! += ((up ? 1 : 0) - lift[index]!) * Math.min(1, delta * 8)
        for (const set of sets) {
          set[index]!.position.set(s, wave(s), bend(s) + lift[index]! * 0.35)
          set[index]!.rotation.set(0, s * 0.068, Math.cos(s * 0.42) * 0.035 * (1 - lift[index]!))
        }
        if (Math.abs(s) < nearest) {
          nearest = Math.abs(s)
          middle = index % count
        }
      }
      if (middle !== centre) {
        centre = middle
        options.onCentre(middle)
      }
    },
  })
  stage.scene.add(world, mirror, rim)

  const ray = new Raycaster()
  function pick(event: PointerEvent) {
    const area = box.getBoundingClientRect()
    ray.setFromCamera(new Vector2(((event.clientX - area.left) / area.width) * 2 - 1, 1 - ((event.clientY - area.top) / area.height) * 2), stage.camera)
    const hit = ray.intersectObjects(hits)[0]
    if (!hit) return null
    const point = hit.object.worldToLocal(hit.point.clone())
    return { index: hit.object.userData.index as number, x: point.x / width + 0.5, y: 0.5 - point.y / height }
  }
  const events = new AbortController()
  const listen = <K extends keyof HTMLElementEventMap>(type: K, handler: (event: HTMLElementEventMap[K]) => void) => box.addEventListener(type, handler, { signal: events.signal })
  listen("pointerdown", (event) => {
    if (event.button !== 0) return
    drag = { x: event.clientX, y: event.clientY, shift, hit: pick(event), far: false }
    box.setPointerCapture(event.pointerId)
  })
  listen("pointermove", (event) => {
    if (drag) {
      if (Math.abs(event.clientX - drag.x) > 7) drag.far = true
      if (drag.far) shift = drag.shift + (event.clientX - drag.x) * 0.012
    } else if (event.pointerType === "mouse" && options.onTap) {
      hovered = pick(event)?.index ?? -1
      box.style.cursor = hovered < 0 ? "" : "pointer"
    }
  })
  listen("pointerleave", () => (hovered = -1))
  listen("pointercancel", () => (drag = null))
  listen("pointerup", (event) => {
    const from = drag
    drag = null
    if (from?.hit && !from.far && Math.abs(event.clientY - from.y) < 8) options.onTap?.(from.hit.index % count, from.hit.x, from.hit.y)
  })

  stage.start()
  return {
    running,
    setRunning: (value) => (running = value),
    setPlaying(index) {
      playing = index
      paintFaces()
    },
    setFocused: (index) => (focused = index),
    dispose() {
      events.abort()
      loaded.forEach((texture) => texture.dispose())
      stage.dispose()
    },
  }
}
