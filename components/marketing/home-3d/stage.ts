import { ACESFilmicToneMapping, CanvasTexture, DirectionalLight, type Material, type Mesh, PerspectiveCamera, PMREMGenerator, Scene, SRGBColorSpace, type Texture, WebGLRenderer } from "three"
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js"

/** What a React component holds of a running 3D scene. */
export type SceneHandle = {
  running: boolean
  setRunning: (running: boolean) => void
  dispose: () => void
}

type StageOptions = {
  fov: number
  /** Called on start and on every theme change. */
  paint: (stage: Stage, light: boolean) => void
  /** Places the camera; called on start and on every resize. */
  frame: (camera: PerspectiveCamera) => void
  /** One frame; `delta` is in seconds and capped, so a hidden tab never makes the scene jump. */
  draw: (delta: number) => void
}

export type Stage = {
  scene: Scene
  camera: PerspectiveCamera
  renderer: WebGLRenderer
  start: () => void
  dispose: () => void
}

/** The site is dark unless next-themes removes the class. */
const isLight = () => !document.documentElement.classList.contains("dark")

export const prefersCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** next/font gives Inter a hashed name, so the canvas takes the family the page really uses. */
export async function pageFont() {
  const family = getComputedStyle(document.body).fontFamily
  await Promise.all(["600", "700"].map((weight) => document.fonts.load(`${weight} 60px ${family}`, "Aя"))).catch(() => undefined)
  return family
}

export function canvasTexture(width: number, height: number, paint: (g: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas")
  canvas.width = width
  canvas.height = height
  const g = canvas.getContext("2d")
  if (!g) throw new Error("2D canvas is not available")
  paint(g)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return { texture, g }
}

/** Renderer, studio light, theme, size and a loop that only runs while the scene is on screen. */
export function createStage(box: HTMLElement, options: StageOptions): Stage {
  const renderer = new WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = ACESFilmicToneMapping
  const scene = new Scene()
  const camera = new PerspectiveCamera(options.fov, 2, 0.1, 100)
  const generator = new PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = generator.fromScene(room, 0.03)
  scene.environment = environment.texture
  room.dispose()
  generator.dispose()
  const key = new DirectionalLight(0xffffff, 2)
  key.position.set(-4, 7, 8)
  scene.add(key)

  let request = 0
  let last = 0
  const loop = (now: number) => {
    const delta = Math.min(0.05, (now - last) / 1000)
    last = now
    options.draw(delta)
    renderer.render(scene, camera)
    request = requestAnimationFrame(loop)
  }
  const once = () => {
    options.draw(0)
    renderer.render(scene, camera)
  }
  const resize = () => {
    const { clientWidth, clientHeight } = box
    if (!clientWidth || !clientHeight) return
    renderer.setSize(clientWidth, clientHeight, false)
    camera.aspect = clientWidth / clientHeight
    options.frame(camera)
    camera.updateProjectionMatrix()
    once()
  }

  const stage: Stage = {
    scene,
    camera,
    renderer,
    start() {
      options.paint(stage, isLight())
      box.append(renderer.domElement)
      resize()
      sizes.observe(box)
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
      view.observe(box)
    },
    dispose() {
      cancelAnimationFrame(request)
      sizes.disconnect()
      theme.disconnect()
      view.disconnect()
      scene.traverse((object) => {
        const mesh = object as Mesh
        mesh.geometry?.dispose()
        for (const material of ([] as Material[]).concat(mesh.material ?? [])) {
          ;(material as Material & { map?: Texture | null }).map?.dispose()
          material.dispose()
        }
      })
      environment.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    },
  }
  const sizes = new ResizeObserver(resize)
  const theme = new MutationObserver(() => {
    options.paint(stage, isLight())
    once()
  })
  const view = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(request)
    if (!entry?.isIntersecting) return
    last = performance.now()
    request = requestAnimationFrame(loop)
  })
  return stage
}
