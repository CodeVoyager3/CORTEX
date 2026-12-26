'use client'

/**
 * The Cortex mark (components/brand/cortex-logo.tsx) as an animated 3D model.
 * Each of the 8 petals is a metal tube swept along the same Bezier curves as the SVG.
 */

import React from 'react'
import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

// Same coordinates as CortexMark (viewBox 0 0 64 64, centre 32,32):
// start point, then two cubic segments as [c1x, c1y, c2x, c2y, x, y].
const PETALS: number[][] = [
  [32, 10, 39, 10, 41, 18, 32, 32, 23, 18, 25, 10, 32, 10],
  [47.5, 16.5, 47.5, 23.5, 41.5, 28, 32, 32, 36, 22.5, 40.5, 16.5, 47.5, 16.5],
  [54, 32, 54, 39, 46, 41, 32, 32, 46, 23, 54, 25, 54, 32],
  [47.5, 47.5, 40.5, 47.5, 36, 41.5, 32, 32, 41.5, 36, 47.5, 40.5, 47.5, 47.5],
  [32, 54, 25, 54, 23, 46, 32, 32, 41, 46, 39, 54, 32, 54],
  [16.5, 47.5, 16.5, 40.5, 22.5, 36, 32, 32, 28, 41.5, 23.5, 47.5, 16.5, 47.5],
  [10, 32, 10, 25, 18, 23, 32, 32, 18, 41, 10, 39, 10, 32],
  [16.5, 16.5, 23.5, 16.5, 28, 22.5, 32, 32, 22.5, 28, 16.5, 23.5, 16.5, 16.5],
]

const SCALE = 1 / 10 // 64 SVG units -> 6.4 world units
const STROKE_RADIUS = (3.2 / 2) * SCALE

// SVG's y axis points down, three.js points up.
const point = (x: number, y: number) =>
  new THREE.Vector3((x - 32) * SCALE, (32 - y) * SCALE, 0)

function petalCurve(d: number[]) {
  const path = new THREE.CurvePath<THREE.Vector3>()
  let start = point(d[0], d[1])
  for (let i = 2; i < d.length; i += 6) {
    const end = point(d[i + 4], d[i + 5])
    path.add(
      new THREE.CubicBezierCurve3(start, point(d[i], d[i + 1]), point(d[i + 2], d[i + 3]), end),
    )
    start = end
  }
  return path
}

const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2

function mountMark(container: HTMLElement, canvas: HTMLCanvasElement) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  let renderer: THREE.WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  } catch {
    container.dataset.renderState = 'fallback'
    return undefined
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 50)
  camera.position.z = 13

  // Studio reflections, so the metal has something to reflect.
  const pmrem = new THREE.PMREMGenerator(renderer)
  const room = new RoomEnvironment()
  const environment = pmrem.fromScene(room, 0.04)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.55

  const keyLight = new THREE.DirectionalLight(0xffffff, 2.4)
  keyLight.position.set(-4, 5, 6)
  const blueLight = new THREE.PointLight(0x8aa9ff, 40, 16, 2)
  blueLight.position.set(4.5, -2.5, 2.5)
  const violetLight = new THREE.PointLight(0xb39cff, 25, 14, 2)
  violetLight.position.set(-4.5, -3, 1.5)
  scene.add(keyLight, blueLight, violetLight)

  const stage = new THREE.Group()
  scene.add(stage)

  const metal = new THREE.MeshStandardMaterial({ color: 0xededed, metalness: 1, roughness: 0.22 })

  const geometries: THREE.BufferGeometry[] = []
  const tipGeometry = new THREE.SphereGeometry(STROKE_RADIUS, 24, 16)
  geometries.push(tipGeometry)
  const petals = PETALS.map((data) => {
    const geometry = new THREE.TubeGeometry(petalCurve(data), 160, STROKE_RADIUS, 24, true)
    geometries.push(geometry)

    // Each petal hinges at the centre, around the axis at right angles to its direction.
    const tipX = data[0] - 32
    const tipY = 32 - data[1]
    const hinge = new THREE.Vector3(-tipY, tipX, 0).normalize()

    const mesh = new THREE.Mesh(geometry, metal)
    // Round off the tip, like stroke-linejoin="round" in the SVG.
    const tip = new THREE.Mesh(tipGeometry, metal)
    tip.position.copy(point(data[0], data[1]))
    mesh.add(tip)
    stage.add(mesh)
    return { mesh, hinge }
  })

  const coreGeometry = new THREE.SphereGeometry(STROKE_RADIUS * 2, 32, 24)
  geometries.push(coreGeometry)
  const core = new THREE.Mesh(coreGeometry, metal)
  stage.add(core)

  let frame = 0
  let disposed = false
  let inView = true
  let startedAt: number | undefined
  let dragging = false
  let lastX = 0
  let lastY = 0
  let dragYaw = 0
  let dragPitch = 0

  const render = (now: number) => {
    frame = 0
    if (disposed) return
    startedAt ??= now
    const still = reducedMotion.matches
    const time = still ? 0 : (now - startedAt) / 1000

    petals.forEach(({ mesh, hinge }, i) => {
      // Bloom in one petal at a time, then a slow wave travels round the mark.
      const intro = still ? 1 : Math.min(1, Math.max(0, (time - i * 0.09) / 0.9))
      const wave = still ? 0 : Math.sin(time * 1.5 - (i * Math.PI) / 4) * 0.2
      mesh.scale.setScalar(Math.max(0.001, easeOutBack(intro)))
      // Negative angle lifts the tip towards the camera.
      mesh.quaternion.setFromAxisAngle(hinge, -((1 - intro) * 1.3 + wave * intro + 0.1))
    })

    if (!dragging) {
      dragYaw *= 0.94
      dragPitch *= 0.94
    }
    // Sway instead of a full spin, so it always reads as the logo.
    stage.rotation.set(
      (still ? 0 : Math.sin(time * 0.45) * 0.2 - 0.12) + dragPitch,
      (still ? 0 : Math.sin(time * 0.6) * 0.5) + dragYaw,
      still ? 0 : Math.sin(time * 0.25) * 0.12,
    )
    stage.position.y = still ? 0 : Math.sin(time * 0.9) * 0.1

    renderer.render(scene, camera)
    container.dataset.renderState = 'running'
    if (!still && inView && !document.hidden) frame = requestAnimationFrame(render)
  }

  const requestRender = () => {
    if (!frame && inView && !document.hidden && !disposed) {
      frame = requestAnimationFrame(render)
    }
  }

  const resize = () => {
    const { width, height } = container.getBoundingClientRect()
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
    renderer.setSize(Math.max(1, width), Math.max(1, height), false)
    camera.aspect = Math.max(1, width) / Math.max(1, height)
    camera.updateProjectionMatrix()
    requestRender()
  }

  const onPointerDown = (event: PointerEvent) => {
    if (reducedMotion.matches) return
    dragging = true
    lastX = event.clientX
    lastY = event.clientY
    canvas.setPointerCapture(event.pointerId)
  }
  const onPointerMove = (event: PointerEvent) => {
    if (!dragging) return
    dragYaw += (event.clientX - lastX) * 0.008
    dragPitch += (event.clientY - lastY) * 0.006
    lastX = event.clientX
    lastY = event.clientY
  }
  const onPointerUp = () => {
    dragging = false
  }

  const resizeObserver = new ResizeObserver(resize)
  const intersectionObserver = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting
    requestRender()
  })
  resizeObserver.observe(container)
  intersectionObserver.observe(container)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  document.addEventListener('visibilitychange', requestRender)
  reducedMotion.addEventListener('change', requestRender)
  resize()

  return () => {
    disposed = true
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    intersectionObserver.disconnect()
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerUp)
    document.removeEventListener('visibilitychange', requestRender)
    reducedMotion.removeEventListener('change', requestRender)
    geometries.forEach((g) => g.dispose())
    metal.dispose()
    environment.dispose()
    room.dispose()
    pmrem.dispose()
    renderer.dispose()
  }
}

export default function CortexMark3D() {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const canvasRef = React.useRef<HTMLCanvasElement>(null)

  React.useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return
    return mountMark(container, canvas)
  }, [])

  return (
    <div
      ref={containerRef}
      className="relative mx-auto aspect-square w-full max-w-[520px] cursor-grab touch-pan-y select-none active:cursor-grabbing"
      aria-label="Animated 3D Cortex logo"
      role="img"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.08)_0%,rgba(138,169,255,0.045)_44%,transparent_72%)] blur-2xl"
      />
      <canvas ref={canvasRef} className="relative z-10 block h-full w-full" />
    </div>
  )
}
