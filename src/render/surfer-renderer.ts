import type { Vector3 } from '../math/vector.ts'
import { add, scale, subtract, toArray } from '../math/vector.ts'
import {
  JOINT_ORDER,
  SCARF_FRAGMENT_SHADER,
  SCARF_VERTEX_SHADER,
  SURFER_FRAGMENT_SHADER,
  SURFER_VERTEX_SHADER,
} from '../shaders/surfer.glsl.ts'
import type { SurferFigure } from '../surfer/surfer-figure.ts'
import { SURFER_SIZE } from '../surfer/surfer-figure.ts'
import type { UniformValue } from '../webgl/program.ts'
import { applyProgram, createShaderProgram } from '../webgl/program.ts'

const FIGURE_RADIUS = 1.5
const FLOATS_PER_SCARF_VERTEX = 7

const buildScarfVertices = (points: readonly Vector3[]): Float32Array => {
  const vertices = new Float32Array(points.length * 2 * FLOATS_PER_SCARF_VERTEX)
  points.forEach((point, index) => {
    const tangent = subtract(points[Math.min(index + 1, points.length - 1)], points[Math.max(index - 1, 0)])
    // The sign says which edge of the ribbon this is, the size how far along it we are (plus 1)
    const along = 1 + index / (points.length - 1)
    vertices.set([...toArray(point), along, ...toArray(tangent)], index * 2 * FLOATS_PER_SCARF_VERTEX)
    vertices.set([...toArray(point), -along, ...toArray(tangent)], (index * 2 + 1) * FLOATS_PER_SCARF_VERTEX)
  })
  return vertices
}

export type DrawSurfer = (figure: SurferFigure, glow: number, uniforms: Record<string, UniformValue>) => void

export const createSurferRenderer = (gl: WebGL2RenderingContext): DrawSurfer => {
  const surferProgram = createShaderProgram(gl, SURFER_VERTEX_SHADER, SURFER_FRAGMENT_SHADER)
  const scarfProgram = createShaderProgram(gl, SCARF_VERTEX_SHADER, SCARF_FRAGMENT_SHADER)
  const scarfVertexArray = gl.createVertexArray()
  const scarfBuffer = gl.createBuffer()
  const stride = FLOATS_PER_SCARF_VERTEX * 4
  gl.bindVertexArray(scarfVertexArray)
  gl.bindBuffer(gl.ARRAY_BUFFER, scarfBuffer)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, stride, 0)
  gl.enableVertexAttribArray(1)
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 16)
  gl.bindVertexArray(null)

  return ({ position, basis, pose, scarf }, glow, uniforms) => {
    gl.enable(gl.DEPTH_TEST)
    gl.depthMask(true)

    applyProgram(gl, surferProgram, {
      ...uniforms,
      uFigurePosition: toArray(position),
      uFigureCenter: toArray(add(position, scale(basis.up, 0.78 * SURFER_SIZE))),
      uFigureRadius: FIGURE_RADIUS * SURFER_SIZE,
      uFigureSize: SURFER_SIZE,
      uBoardRight: toArray(basis.right),
      uBoardUp: toArray(basis.up),
      uBoardForward: toArray(basis.forward),
      uGlow: glow,
      uJoints: JOINT_ORDER.flatMap((joint) => toArray(pose[joint])),
    })
    gl.bindVertexArray(null)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)

    applyProgram(gl, scarfProgram, { ...uniforms, uGlow: glow })
    gl.bindVertexArray(scarfVertexArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, scarfBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, buildScarfVertices(scarf), gl.DYNAMIC_DRAW)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, scarf.length * 2)
    gl.bindVertexArray(null)
  }
}
