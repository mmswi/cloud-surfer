// One frame, back to front:
// sky and solid objects at full resolution, clouds at half resolution, both joined by distance,
// then particles over the joined picture, then the output pass that turns light into screen colour.
import type { Particle } from '../effects/particles.ts'
import type { CameraBasis } from '../math/matrix.ts'
import { createProjectionMatrix, createViewMatrix, multiply } from '../math/matrix.ts'
import type { Vector3 } from '../math/vector.ts'
import { scale, toArray } from '../math/vector.ts'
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
import { toSkyUniforms } from '../world/sky-palette.ts'
import type { CourseObjects } from './course-renderer.ts'
import { createCourseRenderer } from './course-renderer.ts'
import { createNoiseVolume } from './noise-volume.ts'
import { createParticleRenderer } from './particle-renderer.ts'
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
  surferGlow: number
  courseObjects: CourseObjects
  particles: readonly Particle[]
  newWakeMarks: readonly WakeMark[]
  palette: SkyPalette
  time: number
}

const LONGEST_PIXEL_SIDE = 1920
const CLOUD_RESOLUTION_SHARE = 0.5
const NEAR_PLANE = 0.3
const FAR_PLANE = 3000

interface FrameTargets {
  scene: RenderTarget
  clouds: RenderTarget
  composite: RenderTarget
}

const createFrameTargets = (gl: WebGL2RenderingContext, width: number, height: number): FrameTargets => ({
  scene: createRenderTarget(gl, { width, height, colorCount: 2, hasDepth: true }),
  clouds: createRenderTarget(gl, {
    width: Math.round(width * CLOUD_RESOLUTION_SHARE),
    height: Math.round(height * CLOUD_RESOLUTION_SHARE),
    colorCount: 2,
  }),
  composite: createRenderTarget(gl, { width, height }),
})

export interface Renderer {
  render: (scene: FrameScene) => void
}

export const createRenderer = (canvas: HTMLCanvasElement, surface: CloudSurface): Renderer => {
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' })
  if (!gl) throw new Error('This browser has no WebGL2')
  if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('This GPU cannot render to float textures')

  const noise = createNoiseVolume(gl)
  const surfaceTexture = createSurfaceTexture(gl, surface)
  const cloudProgram = createFullScreenProgram(gl, CLOUD_FRAGMENT_SHADER)
  const skyProgram = createFullScreenProgram(gl, SKY_FRAGMENT_SHADER)
  const compositeProgram = createFullScreenProgram(gl, COMPOSITE_FRAGMENT_SHADER)
  const outputProgram = createFullScreenProgram(gl, OUTPUT_FRAGMENT_SHADER)
  const drawSurfer = createSurferRenderer(gl)
  const drawCourse = createCourseRenderer(gl)
  const drawParticles = createParticleRenderer(gl)

  let targets: FrameTargets | null = null
  let frame = 0

  const findTargetsForCanvasSize = (): FrameTargets => {
    const pixelScale = Math.min(
      window.devicePixelRatio,
      LONGEST_PIXEL_SIDE / Math.max(canvas.clientWidth, canvas.clientHeight),
    )
    const width = Math.max(2, Math.round(canvas.clientWidth * pixelScale))
    const height = Math.max(2, Math.round(canvas.clientHeight * pixelScale))
    if (targets?.scene.width === width && targets.scene.height === height) return targets

    canvas.width = width
    canvas.height = height
    if (targets) for (const target of [targets.scene, targets.clouds, targets.composite]) deleteRenderTarget(gl, target)
    targets = createFrameTargets(gl, width, height)
    return targets
  }

  return {
    render: ({ camera, figure, surferGlow, courseObjects, particles, newWakeMarks, palette, time }) => {
      const { scene, clouds, composite } = findTargetsForCanvasSize()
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
      }

      bindRenderTarget(gl, scene)
      drawFullScreen(gl, skyProgram, uniforms)
      gl.clear(gl.DEPTH_BUFFER_BIT)
      drawCourse(courseObjects, uniforms)
      drawSurfer(figure, surferGlow, uniforms)

      bindRenderTarget(gl, clouds)
      drawFullScreen(gl, cloudProgram, uniforms)

      const distanceUniforms = { uSceneDistance: scene.colors[1], uCloudDistance: clouds.colors[1] }
      bindRenderTarget(gl, composite)
      drawFullScreen(gl, compositeProgram, {
        ...distanceUniforms,
        uSceneColor: scene.colors[0],
        uCloudColor: clouds.colors[0],
      })
      drawParticles(particles, { ...uniforms, ...distanceUniforms })

      bindRenderTarget(gl, null)
      drawFullScreen(gl, outputProgram, { uComposite: composite.colors[0] })
    },
  }
}
