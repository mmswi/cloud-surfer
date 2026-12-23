// One frame, back to front:
// sky and solid objects at full resolution, clouds at half resolution and smoothed over time, both
// joined by distance,
// then particles over the joined picture, then glow, then the output pass that turns light into
// screen colour.
import type { Particle } from '../effects/particles.ts'
import type { CameraBasis, Matrix4 } from '../math/matrix.ts'
import { createProjectionMatrix, createViewMatrix, multiply } from '../math/matrix.ts'
import type { Vector3 } from '../math/vector.ts'
import { dot, scale, toArray, vector } from '../math/vector.ts'
import { smoothstep } from '../math/scalar.ts'
import { CLOUD_HISTORY_FRAGMENT_SHADER } from '../shaders/cloud-history-pass.glsl.ts'
import { CLOUD_FRAGMENT_SHADER } from '../shaders/cloud-pass.glsl.ts'
import { COMPOSITE_FRAGMENT_SHADER } from '../shaders/composite-pass.glsl.ts'
import { OUTPUT_FRAGMENT_SHADER } from '../shaders/output-pass.glsl.ts'
import { SKY_FRAGMENT_SHADER } from '../shaders/sky-pass.glsl.ts'
import type { SurferFigure } from '../surfer/surfer-figure.ts'
import { createFullScreenProgram, drawFullScreen } from '../webgl/full-screen-pass.ts'
import type { RenderTarget } from '../webgl/render-target.ts'
import { bindRenderTarget, createRenderTarget, deleteRenderTarget } from '../webgl/render-target.ts'
import type { CloudSurface } from '../world/cloud-surface.ts'
import type { SkyPalette } from '../world/sky-palette.ts'
import { findSunDirection, toSkyUniforms } from '../world/sky-palette.ts'
import type { CourseObjects } from './course-renderer.ts'
import { createCourseRenderer } from './course-renderer.ts'
import type { SunOnScreen } from './glow-renderer.ts'
import { createGlowRenderer } from './glow-renderer.ts'
import { createNoiseVolume } from './noise-volume.ts'
import { createParticleRenderer } from './particle-renderer.ts'
import { createResolutionControl } from './resolution-control.ts'
import { createSurfaceTexture } from './surface-texture.ts'
import { createSurferRenderer } from './surfer-renderer.ts'

export interface Camera {
  eye: Vector3
  basis: CameraBasis
  tangentOfHalfFov: number
}

export interface WakeMark {
  x: number
  z: number
  radius: number
  strength: number
}

export interface FrameScene {
  camera: Camera
  figure: SurferFigure
  courseObjects: CourseObjects
  particles: readonly Particle[]
  newWakeMarks: readonly WakeMark[]
  palette: SkyPalette
  // 0 while the storm is far, 1 when it is about to catch the surfer
  stormDarkness: number
  // 1 at the moment of a lightning strike, fading to 0
  lightningFlash: number
  flowShare: number
  time: number
  frameSeconds: number
}

const LONGEST_PIXEL_SIDE = 1920
const CLOUD_RESOLUTION_SHARE = 0.5
const NEAR_PLANE = 0.3
const FAR_PLANE = 3000

// The camera shutter stays open this long, whatever the frame rate, so blur looks the same at any speed
const SHUTTER_SECONDS = 1 / 85
const CLOUD_HISTORY_SHARE = 0.82

interface FrameTargets {
  scene: RenderTarget
  clouds: RenderTarget
  // Written in turns: one holds this frame's smoothed clouds, the other those of the frame before
  cloudHistory: readonly [RenderTarget, RenderTarget]
  composite: RenderTarget
}

const createFrameTargets = (gl: WebGL2RenderingContext, width: number, height: number): FrameTargets => {
  const cloudSize = {
    width: Math.round(width * CLOUD_RESOLUTION_SHARE),
    height: Math.round(height * CLOUD_RESOLUTION_SHARE),
  }
  return {
    scene: createRenderTarget(gl, { width, height, colorCount: 2, hasDepth: true }),
    clouds: createRenderTarget(gl, { ...cloudSize, colorCount: 2 }),
    cloudHistory: [createRenderTarget(gl, cloudSize), createRenderTarget(gl, cloudSize)],
    composite: createRenderTarget(gl, { width, height }),
  }
}

const deleteFrameTargets = (
  gl: WebGL2RenderingContext,
  { scene, clouds, cloudHistory, composite }: FrameTargets,
): void => {
  for (const target of [scene, clouds, ...cloudHistory, composite]) deleteRenderTarget(gl, target)
}

const findSunOnScreen = ({ basis, tangentOfHalfFov }: Camera, palette: SkyPalette, aspect: number): SunOnScreen => {
  const [x, y, z] = findSunDirection(palette)
  const sunDirection = vector(x, y, z)
  const ahead = dot(sunDirection, basis.forward)
  if (ahead <= 0.05) return { uv: [0.5, 0.5], visibility: 0 }
  const across = dot(sunDirection, basis.right) / (ahead * tangentOfHalfFov * aspect)
  const above = dot(sunDirection, basis.up) / (ahead * tangentOfHalfFov)
  return {
    uv: [across * 0.5 + 0.5, above * 0.5 + 0.5],
    visibility: smoothstep(1.7, 0.8, Math.max(Math.abs(across), Math.abs(above))),
  }
}

export interface Renderer {
  render: (scene: FrameScene) => void
  // Must follow a change of course, or the baked holes of the old one stay visible
  forgetSurface: () => void
}

export const createRenderer = (canvas: HTMLCanvasElement, surface: CloudSurface): Renderer => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('This browser has no WebGL2')
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This GPU cannot render to float textures')

  const noise = createNoiseVolume(gl)
  const surfaceTexture = createSurfaceTexture(gl, surface)
  const cloudProgram = createFullScreenProgram(gl, CLOUD_FRAGMENT_SHADER)
  const cloudHistoryProgram = createFullScreenProgram(gl, CLOUD_HISTORY_FRAGMENT_SHADER)
  const skyProgram = createFullScreenProgram(gl, SKY_FRAGMENT_SHADER)
  const compositeProgram = createFullScreenProgram(gl, COMPOSITE_FRAGMENT_SHADER)
  const outputProgram = createFullScreenProgram(gl, OUTPUT_FRAGMENT_SHADER)
  const drawSurfer = createSurferRenderer(gl)
  const drawCourse = createCourseRenderer(gl)
  const drawParticles = createParticleRenderer(gl)
  const glow = createGlowRenderer(gl)
  const resolutionControl = createResolutionControl()

  let targets: FrameTargets | null = null
  let previousViewProjection: Matrix4 | null = null
  let hasCloudHistory = false
  let frame = 0

  const findTargetsForCanvasSize = (resolutionShare: number): FrameTargets => {
    const fullPixelScale = Math.min(
      window.devicePixelRatio,
      LONGEST_PIXEL_SIDE / Math.max(canvas.clientWidth, canvas.clientHeight),
    )
    const pixelScale = fullPixelScale * resolutionShare
    const width = Math.max(2, Math.round(canvas.clientWidth * pixelScale))
    const height = Math.max(2, Math.round(canvas.clientHeight * pixelScale))
    if (targets?.scene.width === width && targets.scene.height === height) return targets

    canvas.width = width
    canvas.height = height
    if (targets) deleteFrameTargets(gl, targets)
    targets = createFrameTargets(gl, width, height)
    hasCloudHistory = false
    glow.resize(width, height)
    return targets
  }

  return {
    forgetSurface: () => {
      surfaceTexture.forgetRows()
      previousViewProjection = null
      hasCloudHistory = false
    },

    render: (frameScene) => {
      const { camera, figure, courseObjects, particles, newWakeMarks, palette, time, flowShare } = frameScene
      const { scene, clouds, cloudHistory, composite } = findTargetsForCanvasSize(resolutionControl.measure(frameScene.frameSeconds))
      surfaceTexture.bakeRowsAround(camera.eye.z)
      for (const { x, z, radius, strength } of newWakeMarks) surfaceTexture.paintWake(x, z, radius, strength)
      frame += 1

      const aspect = scene.width / scene.height
      const viewProjection = multiply(
        createProjectionMatrix(camera.tangentOfHalfFov, aspect, NEAR_PLANE, FAR_PLANE),
        createViewMatrix(camera.eye, camera.basis),
      )
      const uniforms = {
        ...toSkyUniforms(palette),
        uEye: toArray(camera.eye),
        uCameraRight: toArray(scale(camera.basis.right, camera.tangentOfHalfFov * aspect)),
        uCameraUp: toArray(scale(camera.basis.up, camera.tangentOfHalfFov)),
        uCameraForward: toArray(camera.basis.forward),
        uViewProjection: viewProjection,
        uSurferPosition: toArray(figure.position),
        uScreenSize: [scene.width, scene.height],
        uNoise: noise,
        uSurface: surfaceTexture.binding,
        uTime: time,
        uFrame: frame,
        uPreviousViewProjection: previousViewProjection ?? viewProjection,
      }

      bindRenderTarget(gl, scene)
      drawFullScreen(gl, skyProgram, uniforms)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      drawCourse(courseObjects, uniforms)
      drawSurfer(figure, flowShare, uniforms)

      bindRenderTarget(gl, clouds)
      drawFullScreen(gl, cloudProgram, uniforms)

      const smoothClouds = cloudHistory[frame % 2]
      bindRenderTarget(gl, smoothClouds)
      drawFullScreen(gl, cloudHistoryProgram, {
        ...uniforms,
        uCloudColor: clouds.colors[0],
        uCloudDistance: clouds.colors[1],
        uCloudHistory: cloudHistory[(frame + 1) % 2].colors[0],
        uHistoryShare: hasCloudHistory ? CLOUD_HISTORY_SHARE : 0,
      })
      hasCloudHistory = true

      const distanceUniforms = { uSceneDistance: scene.colors[1], uCloudDistance: clouds.colors[1] }
      bindRenderTarget(gl, composite)
      drawFullScreen(gl, compositeProgram, {
        ...uniforms,
        ...distanceUniforms,
        uShutterShare: Math.min(1.5, SHUTTER_SECONDS / Math.max(frameScene.frameSeconds, 0.001)),
        uSceneColor: scene.colors[0],
        uCloudColor: smoothClouds.colors[0],
      })
      drawParticles(particles, { ...uniforms, ...distanceUniforms })

      previousViewProjection = viewProjection

      const { bloom, shafts } = glow.render(composite, findSunOnScreen(camera, palette, aspect), frame)
      bindRenderTarget(gl, null)
      drawFullScreen(gl, outputProgram, {
        uComposite: composite.colors[0],
        uBloom: bloom,
        uShafts: shafts,
        uTexel: [1 / composite.width, 1 / composite.height],
        uFrame: frame,
        uStormDarkness: frameScene.stormDarkness,
        uFlowShare: flowShare,
        uFlash: frameScene.lightningFlash,
      })
    },
  }
}
