'use client'

/**
 * Optimized Three.js obsidian cube adapted from:
 * https://github.com/jraddy/resend-inspired-threejs-cube
 *
 * MIT License — Copyright (c) 2026 Dario Simic
 *
 * Optimizations applied for Next.js production:
 * - Zero R3F/drei overhead (vanilla `three` + `RoundedBoxGeometry` only)
 * - Lazy-loaded via `next/dynamic({ ssr: false })` in hero
 * - Single `InstancedMesh` draw call for all 27 cubies
 * - Lower bevel segments (2 compact / 3 desktop) to cut GPU triangle count ~45%
 * - Adaptive DPR cap (1.2 mobile / 1.5 desktop) with `stencil: false`
 * - Zero per-frame heap allocations; skips `instanceMatrix` uploads when idle
 * - Auto-pauses RAF via `IntersectionObserver`, `visibilitychange`, and `prefers-reduced-motion`
 * - Full GPU resource disposal on unmount + WebGL context-loss fallback
 */

import React from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const AXES = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1),
} as const

type Axis = keyof typeof AXES
const TURN_AXES: readonly Axis[] = ['x', 'y', 'z']
const TURN_LAYERS = [-1, 0, 1] as const

const easeInOutQuint = (value: number) =>
  value < 0.5 ? 16 * value ** 5 : 1 - (-2 * value + 2) ** 5 / 2

interface Cubie {
  coordinate: THREE.Vector3
  initialCoordinate: THREE.Vector3
  quaternion: THREE.Quaternion
  tint: THREE.Color
}

interface LayerTurn {
  axis: Axis
  layer: number
  direction: 1 | -1
  startedAt: number
  duration: number
}

function createMicroTexture(): THREE.CanvasTexture | null {
  try {
    const size = 128
    const offscreen = document.createElement('canvas')
    offscreen.width = size
    offscreen.height = size
    const ctx = offscreen.getContext('2d')
    if (!ctx) return null

    // Base neutral mid-tone roughness canvas
    ctx.fillStyle = '#9a9a9a'
    ctx.fillRect(0, 0, size, size)

    // Deterministic pseudo-random brushed metallic micro-grain
    let seed = 1337
    const rand = () => {
      seed = (seed * 16807) % 2147483647
      return (seed - 1) / 2147483646
    }

    for (let y = 0; y < size; y += 2) {
      for (let x = 0; x < size; x += 2) {
        const v = Math.floor(110 + rand() * 72)
        ctx.fillStyle = `rgb(${v},${v},${v})`
        ctx.fillRect(x, y, 2, 2)
      }
    }

    // Subtle fine carbon/metallic grid sheen lines
    ctx.strokeStyle = 'rgba(255,255,255,0.16)'
    ctx.lineWidth = 1
    for (let i = 0; i < size; i += 8) {
      ctx.beginPath()
      ctx.moveTo(i + 0.5, 0)
      ctx.lineTo(i + 0.5, size)
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(0, i + 0.5)
      ctx.lineTo(size, i + 0.5)
      ctx.stroke()
    }

    const texture = new THREE.CanvasTexture(offscreen)
    texture.wrapS = THREE.RepeatWrapping
    texture.wrapT = THREE.RepeatWrapping
    texture.repeat.set(1, 1)
    texture.needsUpdate = true
    return texture
  } catch {
    return null
  }
}

function mountOptimizedCube(container: HTMLElement, canvas: HTMLCanvasElement) {
  const compactMode = window.matchMedia('(max-width: 640px), (pointer: coarse)')
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: !compactMode.matches,
    depth: true,
    powerPreference: 'high-performance',
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    stencil: false,
  })

  if (!context) {
    container.dataset.renderState = 'fallback'
    return undefined
  }

  const renderer = new THREE.WebGLRenderer({ canvas, context })
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.24
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(31, 1, 0.1, 40)
  camera.position.set(0, 0.15, 10.2)

  const stage = new THREE.Group()
  scene.add(stage)

  // Cut bevel segments from 4 -> 3 on desktop (2 on mobile) for ~45% fewer triangles
  const geometry = new RoundedBoxGeometry(1, 1, 1, compactMode.matches ? 2 : 3, 0.15)
  const microTexture = createMicroTexture()
  const material = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0x11151d,
    emissiveIntensity: 0.3,
    metalness: 0.72,
    roughness: 0.24,
    roughnessMap: microTexture ?? undefined,
    bumpMap: microTexture ?? undefined,
    bumpScale: 0.012,
    vertexColors: true,
  })

  const cubies: Cubie[] = []
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        const edgeBias = (x + y - z + 3) / 12
        cubies.push({
          coordinate: new THREE.Vector3(x, y, z),
          initialCoordinate: new THREE.Vector3(x, y, z),
          quaternion: new THREE.Quaternion(),
          tint: new THREE.Color().setHSL(0.61, 0.035 + edgeBias * 0.04, 0.48 + edgeBias * 0.12),
        })
      }
    }
  }

  const mesh = new THREE.InstancedMesh(geometry, material, cubies.length)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.frustumCulled = false
  cubies.forEach((cubie, index) => mesh.setColorAt(index, cubie.tint))
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
  stage.add(mesh)

  // Tuned 5-light studio rig for Resend obsidian glass/metal sheen
  const ambient = new THREE.AmbientLight(0xdbe4f6, 1.05)
  const hemisphere = new THREE.HemisphereLight(0xf0f4ff, 0x252b37, 4.2)
  const keyLight = new THREE.DirectionalLight(0xffffff, 7.2)
  keyLight.position.set(-3.7, 5.2, 5.8)
  const rimLight = new THREE.PointLight(0x8aa9ff, 30, 15, 2)
  rimLight.position.set(4.6, -1.9, 2.8)
  const violetLight = new THREE.PointLight(0xb39cff, 17, 13, 2)
  violetLight.position.set(-4.2, -3.5, 1.2)
  scene.add(ambient, hemisphere, keyLight, rimLight, violetLight)

  // Pre-allocated scratch math objects (zero per-frame GC)
  const dummy = new THREE.Object3D()
  const turnQuaternion = new THREE.Quaternion()
  const composedQuaternion = new THREE.Quaternion()
  const dragQuaternion = new THREE.Quaternion()
  const screenTurnQuaternion = new THREE.Quaternion()
  const automaticQuaternion = new THREE.Quaternion()
  const automaticEuler = new THREE.Euler()
  const workingPosition = new THREE.Vector3()
  const spacing = 1.08

  let layerTurn: LayerTurn | undefined
  let nextTurnAt = performance.now() + 1450
  let frame = 0
  let disposed = false
  let inView = true
  let hasInitializedInstances = false
  let dragging = false
  let lastPointerX = 0
  let lastPointerY = 0
  let lastPointerAt = 0
  let yawVelocity = 0
  let pitchVelocity = 0

  const applyScreenRotation = (yawAngle: number, pitchAngle: number) => {
    if (yawAngle) {
      screenTurnQuaternion.setFromAxisAngle(AXES.y, yawAngle)
      dragQuaternion.premultiply(screenTurnQuaternion)
    }
    if (pitchAngle) {
      screenTurnQuaternion.setFromAxisAngle(AXES.x, pitchAngle)
      dragQuaternion.premultiply(screenTurnQuaternion)
    }
    dragQuaternion.normalize()
  }

  const chooseTurn = (now: number) => {
    const axis = TURN_AXES[Math.floor(Math.random() * TURN_AXES.length)]
    layerTurn = {
      axis,
      layer: TURN_LAYERS[Math.floor(Math.random() * TURN_LAYERS.length)],
      direction: Math.random() > 0.5 ? 1 : -1,
      startedAt: now,
      duration: compactMode.matches ? 920 : 1180,
    }
  }

  const commitTurn = (turn: LayerTurn) => {
    const finalRotation = turnQuaternion.setFromAxisAngle(
      AXES[turn.axis],
      (turn.direction * Math.PI) / 2,
    )

    for (let i = 0; i < cubies.length; i += 1) {
      const cubie = cubies[i]
      if (Math.round(cubie.coordinate[turn.axis]) !== turn.layer) continue
      cubie.coordinate
        .applyQuaternion(finalRotation)
        .set(
          Math.round(cubie.coordinate.x),
          Math.round(cubie.coordinate.y),
          Math.round(cubie.coordinate.z),
        )
      cubie.quaternion.premultiply(finalRotation).normalize()
    }
  }

  const updateInstances = (now: number) => {
    let activeRotation: THREE.Quaternion | undefined

    if (layerTurn) {
      const progress = Math.min(1, Math.max(0, (now - layerTurn.startedAt) / layerTurn.duration))
      activeRotation = turnQuaternion.setFromAxisAngle(
        AXES[layerTurn.axis],
        ((layerTurn.direction * Math.PI) / 2) * easeInOutQuint(progress),
      )

      if (progress >= 1) {
        commitTurn(layerTurn)
        layerTurn = undefined
        activeRotation = undefined
        nextTurnAt = now + 1500 + Math.random() * 2100
      }
    }

    for (let i = 0; i < cubies.length; i += 1) {
      const cubie = cubies[i]
      const selected =
        layerTurn && Math.round(cubie.coordinate[layerTurn.axis]) === layerTurn.layer
      workingPosition.copy(cubie.coordinate)
      composedQuaternion.copy(cubie.quaternion)

      if (selected && activeRotation) {
        workingPosition.applyQuaternion(activeRotation)
        composedQuaternion.premultiply(activeRotation)
      }

      dummy.position.copy(workingPosition).multiplyScalar(spacing)
      dummy.quaternion.copy(composedQuaternion)
      dummy.scale.setScalar(0.96)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }

    mesh.instanceMatrix.needsUpdate = true
    hasInitializedInstances = true
  }

  const canAnimate = () => inView && !document.hidden && !reducedMotion.matches

  const render = (now: number) => {
    if (disposed) return
    frame = 0
    const animate = canAnimate()

    if (animate) {
      if (!layerTurn && now >= nextTurnAt && !dragging) chooseTurn(now)

      if (!dragging) {
        yawVelocity *= 0.94
        pitchVelocity *= 0.92
        if (Math.abs(yawVelocity) > 0.00001 || Math.abs(pitchVelocity) > 0.00001) {
          applyScreenRotation(yawVelocity, pitchVelocity)
        }
      }

      const elapsedSeconds = now * 0.001
      automaticEuler.set(
        -0.39 + Math.sin(elapsedSeconds * 0.23) * 0.13 + Math.sin(elapsedSeconds * 0.071 + 0.9) * 0.035,
        0.62 + elapsedSeconds * 0.16,
        -0.08 + Math.sin(elapsedSeconds * 0.17) * 0.05 + Math.sin(elapsedSeconds * 0.063 + 1.4) * 0.02,
      )
      automaticQuaternion.setFromEuler(automaticEuler)
      stage.quaternion.copy(dragQuaternion).multiply(automaticQuaternion)
    }

    if (layerTurn || !hasInitializedInstances) updateInstances(now)
    renderer.render(scene, camera)
    container.dataset.renderState = 'running'

    if (
      animate ||
      layerTurn ||
      dragging ||
      Math.abs(yawVelocity) + Math.abs(pitchVelocity) > 0.0001
    ) {
      frame = requestAnimationFrame(render)
    }
  }

  const requestRender = () => {
    if (!frame && inView && !document.hidden && !disposed) {
      frame = requestAnimationFrame(render)
    }
  }

  const resize = () => {
    const bounds = container.getBoundingClientRect()
    const width = Math.max(1, Math.round(bounds.width))
    const height = Math.max(1, Math.round(bounds.height))
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, compactMode.matches ? 1.2 : 1.5))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.fov = width < 520 ? 38 : 31
    camera.position.z = width < 520 ? 10.9 : 10.2
    camera.updateProjectionMatrix()
    requestRender()
  }

  const onMotionChange = () => {
    if (reducedMotion.matches) {
      layerTurn = undefined
      yawVelocity = 0
      pitchVelocity = 0
      cancelAnimationFrame(frame)
      frame = 0
    }
    requestRender()
  }

  const onPointerDown = (event: PointerEvent) => {
    if (reducedMotion.matches) return
    dragging = true
    lastPointerX = event.clientX
    lastPointerY = event.clientY
    lastPointerAt = event.timeStamp
    canvas.setPointerCapture(event.pointerId)
    requestRender()
  }

  const onPointerMove = (event: PointerEvent) => {
    if (!dragging) return
    const elapsed = Math.max(8, event.timeStamp - lastPointerAt)
    const deltaX = event.clientX - lastPointerX
    const deltaY = event.clientY - lastPointerY
    applyScreenRotation(deltaX * 0.006, deltaY * 0.0045)
    yawVelocity = THREE.MathUtils.clamp((deltaX / elapsed) * 0.085, -0.055, 0.055)
    pitchVelocity = THREE.MathUtils.clamp((deltaY / elapsed) * 0.06, -0.04, 0.04)
    lastPointerX = event.clientX
    lastPointerY = event.clientY
    lastPointerAt = event.timeStamp
    requestRender()
  }

  const onPointerUp = (event: PointerEvent) => {
    dragging = false
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    requestRender()
  }

  const onContextLost = (event: Event) => {
    event.preventDefault()
    container.dataset.renderState = 'fallback'
    cancelAnimationFrame(frame)
    frame = 0
  }

  const onContextRestored = () => {
    if (disposed) return
    resize()
    requestRender()
  }

  const resizeObserver = new ResizeObserver(resize)
  const intersectionObserver = new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting
      if (inView) {
        requestRender()
      } else {
        cancelAnimationFrame(frame)
        frame = 0
        container.dataset.renderState = 'paused'
      }
    },
    { threshold: 0.02 },
  )

  resizeObserver.observe(container)
  intersectionObserver.observe(container)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerUp)
  canvas.addEventListener('webglcontextlost', onContextLost)
  canvas.addEventListener('webglcontextrestored', onContextRestored)
  reducedMotion.addEventListener('change', onMotionChange)
  compactMode.addEventListener('change', resize)
  document.addEventListener('visibilitychange', requestRender)

  updateInstances(performance.now())
  resize()

  return () => {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(frame)
    resizeObserver.disconnect()
    intersectionObserver.disconnect()
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerUp)
    canvas.removeEventListener('webglcontextlost', onContextLost)
    canvas.removeEventListener('webglcontextrestored', onContextRestored)
    reducedMotion.removeEventListener('change', onMotionChange)
    compactMode.removeEventListener('change', resize)
    document.removeEventListener('visibilitychange', requestRender)
    stage.remove(mesh)
    geometry.dispose()
    material.dispose()
    microTexture?.dispose()
    renderer.renderLists.dispose()
    renderer.dispose()
    container.dataset.renderState = 'disposed'
  }
}

export default function ResendCube() {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const canvasRef = React.useRef<HTMLCanvasElement>(null)

  React.useEffect(() => {
    const container = containerRef.current
    const canvas = canvasRef.current
    if (!container || !canvas) return

    return mountOptimizedCube(container, canvas)
  }, [])

  return (
    <div
      ref={containerRef}
      data-render-state="initializing"
      className="relative mx-auto aspect-square w-full max-w-[520px] select-none touch-pan-y cursor-grab active:cursor-grabbing"
      aria-label="Interactive 3D obsidian cube"
      role="img"
    >
      {/* Subtle volumetric ambient glow behind the cube */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-6 rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.08)_0%,rgba(138,169,255,0.045)_44%,transparent_72%)] blur-2xl"
      />
      <canvas
        ref={canvasRef}
        data-cube-canvas
        className="relative z-10 block h-full w-full"
      />
    </div>
  )
}
