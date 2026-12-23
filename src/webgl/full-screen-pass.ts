import type { ShaderProgram, UniformValue } from './program.ts'
import { applyProgram, createShaderProgram } from './program.ts'

// One triangle larger than the screen, built from the vertex index, so the pass needs no buffers.
const FULL_SCREEN_VERTEX_SHADER = `
out vec2 vUv;
void main() {
  vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}`

export const createFullScreenProgram = (gl: WebGL2RenderingContext, fragmentSource: string): ShaderProgram =>
  createShaderProgram(gl, FULL_SCREEN_VERTEX_SHADER, fragmentSource)

export const drawFullScreen = (
  gl: WebGL2RenderingContext,
  program: ShaderProgram,
  uniforms: Record<string, UniformValue>,
): void => {
  applyProgram(gl, program, uniforms)
  gl.bindVertexArray(null)
  gl.disable(gl.DEPTH_TEST)
  gl.disable(gl.BLEND)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
}
