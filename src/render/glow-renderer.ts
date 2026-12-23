import { GROW_FRAGMENT_SHADER, SHAFT_FRAGMENT_SHADER, SHRINK_FRAGMENT_SHADER } from '../shaders/glow-passes.glsl.ts'
import { createFullScreenProgram, drawFullScreen } from '../webgl/full-screen-pass.ts'
import type { TextureBinding } from '../webgl/program.ts'
import type { RenderTarget } from '../webgl/render-target.ts'
import { bindRenderTarget, createRenderTarget, deleteRenderTarget } from '../webgl/render-target.ts'

const LEVEL_COUNT = 5
const BLOOM_THRESHOLD = 1.55
const SHAFT_LEVEL = 1

export interface SunOnScreen {
  uv: readonly [number, number]
  // 0 when the sun is behind the camera, 1 when it is well inside the picture
  visibility: number
}

export interface GlowRenderer {
  resize: (width: number, height: number) => void
  render: (source: RenderTarget, sun: SunOnScreen, frame: number) => { bloom: TextureBinding; shafts: TextureBinding }
}

const texelOf = ({ width, height }: RenderTarget): [number, number] => [1 / width, 1 / height]

export const createGlowRenderer = (gl: WebGL2RenderingContext): GlowRenderer => {
  const shrinkProgram = createFullScreenProgram(gl, SHRINK_FRAGMENT_SHADER)
  const growProgram = createFullScreenProgram(gl, GROW_FRAGMENT_SHADER)
  const shaftProgram = createFullScreenProgram(gl, SHAFT_FRAGMENT_SHADER)
  let shrunk: RenderTarget[] = []
  let grown: RenderTarget[] = []
  let shafts: RenderTarget | null = null

  return {
    resize: (width, height) => {
      for (const target of [...shrunk, ...grown, ...(shafts ? [shafts] : [])]) deleteRenderTarget(gl, target)
      const createLevel = (level: number): RenderTarget =>
        createRenderTarget(gl, {
          width: Math.max(2, width >> (level + 1)),
          height: Math.max(2, height >> (level + 1)),
        })
      shrunk = Array.from({ length: LEVEL_COUNT }, (_, level) => createLevel(level))
      grown = Array.from({ length: LEVEL_COUNT - 1 }, (_, level) => createLevel(level))
      shafts = createLevel(SHAFT_LEVEL)
    },

    render: (source, sun, frame) => {
      shrunk.forEach((target, level) => {
        const larger = level === 0 ? source : shrunk[level - 1]
        bindRenderTarget(gl, target)
        drawFullScreen(gl, shrinkProgram, {
          uSource: larger.colors[0],
          uSourceTexel: texelOf(larger),
          uThreshold: level === 0 ? BLOOM_THRESHOLD : 0,
        })
      })
      for (let level = LEVEL_COUNT - 2; level >= 0; level--) {
        const smaller = level === LEVEL_COUNT - 2 ? shrunk[level + 1] : grown[level + 1]
        bindRenderTarget(gl, grown[level])
        drawFullScreen(gl, growProgram, {
          uSource: smaller.colors[0],
          uSameSize: shrunk[level].colors[0],
          uSourceTexel: texelOf(smaller),
        })
      }

      const shaftTarget = shafts!
      bindRenderTarget(gl, shaftTarget)
      drawFullScreen(gl, shaftProgram, {
        uSource: shrunk[SHAFT_LEVEL].colors[0],
        uSunOnScreen: sun.uv,
        uSunVisibility: sun.visibility,
        uFrame: frame,
      })
      return { bloom: grown[0].colors[0], shafts: shaftTarget.colors[0] }
    },
  }
}
