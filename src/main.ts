import { startFrameLoop } from './frame-loop.ts'
import { createFullScreenProgram, drawFullScreen } from './webgl/full-screen-pass.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!
const gl = canvas.getContext('webgl2')!
const program = createFullScreenProgram(
  gl,
  `in vec2 vUv;
  out vec4 color;
  void main() { color = vec4(mix(vec3(0.95, 0.72, 0.54), vec3(0.25, 0.45, 0.75), vUv.y), 1.0); }`,
)

startFrameLoop({ onStep: () => {}, onRender: () => drawFullScreen(gl, program, {}) })
