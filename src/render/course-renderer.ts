import type { Matrix4 } from '../math/matrix.ts'
import { buildSpireMesh, buildTorusMesh } from './meshes.ts'
import type { MeshPositions } from './meshes.ts'
import { HALO_FRAGMENT_SHADER, OBJECT_VERTEX_SHADER, SPIRE_FRAGMENT_SHADER } from '../shaders/course-objects.glsl.ts'
import type { UniformValue } from '../webgl/program.ts'
import { applyProgram, createShaderProgram } from '../webgl/program.ts'
import type { Halo, Spire } from '../world/course.ts'

const SPIRE_SHAPE_COUNT = 5
const HALO_RING_RADIUS = 3.3

interface Mesh {
  vertexArray: WebGLVertexArrayObject
  vertexCount: number
}

export const uploadMesh = (gl: WebGL2RenderingContext, positions: MeshPositions): Mesh => {
  const vertexArray = gl.createVertexArray()!
  gl.bindVertexArray(vertexArray)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)
  return { vertexArray, vertexCount: positions.length / 3 }
}

export const drawMesh = (gl: WebGL2RenderingContext, { vertexArray, vertexCount }: Mesh): void => {
  gl.bindVertexArray(vertexArray)
  gl.drawArrays(gl.TRIANGLES, 0, vertexCount)
  gl.bindVertexArray(null)
}

const spireToModelMatrix = ({ position, radius, height, shape }: Spire): Matrix4 => {
  const cosine = Math.cos(shape * 40) * radius
  const sine = Math.sin(shape * 40) * radius
  return new Float32Array([
    cosine, 0, -sine, 0,
    0, height, 0, 0,
    sine, 0, cosine, 0,
    position.x, position.y, position.z, 1,
  ])
}

const haloToModelMatrix = ({ position, headingRadians }: Halo): Matrix4 => {
  const cosine = Math.cos(headingRadians) * HALO_RING_RADIUS
  const sine = Math.sin(headingRadians) * HALO_RING_RADIUS
  return new Float32Array([
    cosine, 0, -sine, 0,
    0, HALO_RING_RADIUS, 0, 0,
    sine, 0, cosine, 0,
    position.x, position.y, position.z, 1,
  ])
}

export interface CourseObjects {
  spires: readonly Spire[]
  halos: readonly Halo[]
  spentIds: ReadonlySet<string>
}

export type DrawCourse = (objects: CourseObjects, uniforms: Record<string, UniformValue>) => void

export const createCourseRenderer = (gl: WebGL2RenderingContext): DrawCourse => {
  const spireProgram = createShaderProgram(gl, OBJECT_VERTEX_SHADER, SPIRE_FRAGMENT_SHADER)
  const haloProgram = createShaderProgram(gl, OBJECT_VERTEX_SHADER, HALO_FRAGMENT_SHADER)
  const spireMeshes = Array.from({ length: SPIRE_SHAPE_COUNT }, (_, index) =>
    uploadMesh(gl, buildSpireMesh(index / (SPIRE_SHAPE_COUNT - 1))),
  )
  const haloMesh = uploadMesh(gl, buildTorusMesh(0.07))

  return ({ spires, halos, spentIds }, uniforms) => {
    gl.enable(gl.DEPTH_TEST)
    for (const spire of spires) {
      applyProgram(gl, spireProgram, { ...uniforms, uModel: spireToModelMatrix(spire) })
      drawMesh(gl, spireMeshes[Math.floor(spire.shape * SPIRE_SHAPE_COUNT)])
    }
    for (const halo of halos) {
      applyProgram(gl, haloProgram, {
        ...uniforms,
        uModel: haloToModelMatrix(halo),
        uSpentShare: Number(spentIds.has(halo.id)),
      })
      drawMesh(gl, haloMesh)
    }
  }
}
