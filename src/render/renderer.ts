import type { CameraBasis } from '../math/matrix.ts'
import type { Vector3 } from '../math/vector.ts'
import { scale, toArray } from '../math/vector.ts'
import { CLOUD_FRAGMENT_SHADER } from '../shaders/cloud-pass.glsl.ts'
import { OUTPUT_FRAGMENT_SHADER } from '../shaders/output-pass.glsl.ts'
import { SKY_FRAGMENT_SHADER } from '../shaders/sky-pass.glsl.ts'
import { createFullScreenProgram, drawFullScreen } from '../webgl/full-screen-pass.ts'
import type { RenderTarget } from '../webgl/render-target.ts'
import { bindRenderTarget, createRenderTarget, deleteRenderTarget } from '../webgl/render-target.ts'
import type { CloudSurface } from '../world/cloud-surface.ts'
import type { SkyPalette } from '../world/sky-palette.ts'
import { toSkyUniforms } from '../world/sky-palette.ts'
import { createNoiseVolume } from './noise-volume.ts'
import { createSurfaceTexture } from './surface-texture.ts'

export interface Camera {
  eye: Vector3
  basis: CameraBasis
  tangentOfHalfFov: number
}

export interface FrameScene {
  camera: Camera
  palette: SkyPalette
  time: number
}

const LONGEST_PIXEL_SIDE = 1920
const CLOUD_RESOLUTION_SHARE = 0.5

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
  const outputProgram = createFullScreenProgram(gl, OUTPUT_FRAGMENT_SHADER)

  let sceneTarget: RenderTarget | null = null
  let cloudTarget: RenderTarget | null = null
  let frame = 0

  const resizeTargets = (): { sceneTarget: RenderTarget; cloudTarget: RenderTarget } => {
    const pixelScale = Math.min(
      window.devicePixelRatio,
      LONGEST_PIXEL_SIDE / Math.max(canvas.clientWidth, canvas.clientHeight),
    )
    const width = Math.max(2, Math.round(canvas.clientWidth * pixelScale))
    const height = Math.max(2, Math.round(canvas.clientHeight * pixelScale))
    if (sceneTarget && cloudTarget && sceneTarget.width === width && sceneTarget.height === height) {
      return { sceneTarget, cloudTarget }
    }
    canvas.width = width
    canvas.height = height
    if (sceneTarget) deleteRenderTarget(gl, sceneTarget)
    if (cloudTarget) deleteRenderTarget(gl, cloudTarget)
    sceneTarget = createRenderTarget(gl, { width, height, hasDepth: true })
    cloudTarget = createRenderTarget(gl, {
      width: Math.round(width * CLOUD_RESOLUTION_SHARE),
      height: Math.round(height * CLOUD_RESOLUTION_SHARE),
      colorCount: 2,
    })
    return { sceneTarget, cloudTarget }
  }

  return {
    render: ({ camera, palette, time }) => {
      const targets = resizeTargets()
      surfaceTexture.bakeRowsAround(camera.eye.z)
      frame += 1

      const aspect = targets.sceneTarget.width / targets.sceneTarget.height
      const sharedUniforms = {
        ...toSkyUniforms(palette),
        uEye: toArray(camera.eye),
        uCameraRight: toArray(scale(camera.basis.right, camera.tangentOfHalfFov * aspect)),
        uCameraUp: toArray(scale(camera.basis.up, camera.tangentOfHalfFov)),
        uCameraForward: toArray(camera.basis.forward),
        uNoise: noise,
        uSurface: surfaceTexture.binding,
        uTime: time,
        uFrame: frame,
      }

      bindRenderTarget(gl, targets.sceneTarget)
      drawFullScreen(gl, skyProgram, sharedUniforms)
      bindRenderTarget(gl, targets.cloudTarget)
      drawFullScreen(gl, cloudProgram, sharedUniforms)
      bindRenderTarget(gl, null)
      drawFullScreen(gl, outputProgram, {
        uSky: targets.sceneTarget.colors[0],
        uCloudColor: targets.cloudTarget.colors[0],
      })
    },
  }
}
