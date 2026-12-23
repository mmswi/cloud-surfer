import type { Matrix4 } from '../math/matrix.ts'
import { createCameraBasis, createModelMatrix } from '../math/matrix.ts'
import type { Vector3 } from '../math/vector.ts'
import { add } from '../math/vector.ts'
import {
  BALLOON_FRAGMENT_SHADER,
  BIRD_FRAGMENT_SHADER,
  BIRD_VERTEX_SHADER,
  FLAG_FRAGMENT_SHADER,
  FLAG_VERTEX_SHADER,
  HALO_FRAGMENT_SHADER,
  OBJECT_VERTEX_SHADER,
  SPIRE_FRAGMENT_SHADER,
  WHALE_FRAGMENT_SHADER,
  WHALE_VERTEX_SHADER,
} from '../shaders/course-objects.glsl.ts'
import type { UniformValue } from '../webgl/program.ts'
import { applyProgram, createShaderProgram } from '../webgl/program.ts'
import type { Bird } from '../world/birds.ts'
import type { Balloon, Halo, Spire } from '../world/course.ts'
import type { WhaleLeap } from '../world/whale.ts'
import type { MeshPositions } from './meshes.ts'
import { buildBalloonMesh, buildBirdMesh, buildFlagMesh, buildSpireMesh, buildTorusMesh, buildWhaleMesh } from './meshes.ts'

const SPIRE_SHAPE_COUNT = 5
const HALO_RING_RADIUS = 3.3
const WHALE_LENGTH = 46
const WHALE_BEND = 0.55
const BIRD_SIZE = 0.95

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

// Upright and turned around the vertical axis, the same size in every direction
const turnedModelMatrix = (position: Vector3, headingRadians: number, size: number): Matrix4 => {
  const cosine = Math.cos(headingRadians) * size
  const sine = Math.sin(headingRadians) * size
  return new Float32Array([
    cosine, 0, -sine, 0,
    0, size, 0, 0,
    sine, 0, cosine, 0,
    position.x, position.y, position.z, 1,
  ])
}

export interface WarningFlag {
  position: Vector3
  // The pennant points away from the hole on both sides
  side: number
}

export interface CourseObjects {
  spires: readonly Spire[]
  halos: readonly Halo[]
  balloons: readonly Balloon[]
  whaleLeap: WhaleLeap | null
  birds: readonly Bird[]
  warningFlags: readonly WarningFlag[]
  spentIds: ReadonlySet<string>
}

export type DrawCourse = (objects: CourseObjects, uniforms: Record<string, UniformValue>) => void

export const createCourseRenderer = (gl: WebGL2RenderingContext): DrawCourse => {
  const spireProgram = createShaderProgram(gl, OBJECT_VERTEX_SHADER, SPIRE_FRAGMENT_SHADER)
  const haloProgram = createShaderProgram(gl, OBJECT_VERTEX_SHADER, HALO_FRAGMENT_SHADER)
  const spireMeshes = Array.from({ length: SPIRE_SHAPE_COUNT }, (_, index) =>
    uploadMesh(gl, buildSpireMesh(index / (SPIRE_SHAPE_COUNT - 1))),
  )
  const balloonProgram = createShaderProgram(gl, OBJECT_VERTEX_SHADER, BALLOON_FRAGMENT_SHADER)
  const whaleProgram = createShaderProgram(gl, WHALE_VERTEX_SHADER, WHALE_FRAGMENT_SHADER)
  const birdProgram = createShaderProgram(gl, BIRD_VERTEX_SHADER, BIRD_FRAGMENT_SHADER)
  const haloMesh = uploadMesh(gl, buildTorusMesh(0.07))
  const balloonMesh = uploadMesh(gl, buildBalloonMesh())
  const whaleMesh = uploadMesh(gl, buildWhaleMesh())
  const birdMesh = uploadMesh(gl, buildBirdMesh())
  const flagProgram = createShaderProgram(gl, FLAG_VERTEX_SHADER, FLAG_FRAGMENT_SHADER)
  const flagMesh = uploadMesh(gl, buildFlagMesh())

  return ({ spires, halos, balloons, whaleLeap, birds, warningFlags, spentIds }, uniforms) => {
    gl.enable(gl.DEPTH_TEST)
    for (const spire of spires) {
      applyProgram(gl, spireProgram, { ...uniforms, uModel: spireToModelMatrix(spire) })
      drawMesh(gl, spireMeshes[Math.floor(spire.shape * SPIRE_SHAPE_COUNT)])
    }
    for (const halo of halos) {
      applyProgram(gl, haloProgram, {
        ...uniforms,
        uModel: turnedModelMatrix(halo.position, halo.headingRadians, HALO_RING_RADIUS),
        uSpentShare: Number(spentIds.has(halo.id)),
      })
      drawMesh(gl, haloMesh)
    }
    for (const { position, side } of warningFlags) {
      const headingRadians = side > 0 ? 0 : Math.PI
      applyProgram(gl, flagProgram, { ...uniforms, uModel: turnedModelMatrix(position, headingRadians, 1) })
      drawMesh(gl, flagMesh)
    }
    for (const { position, radius, colorSeed } of balloons) {
      applyProgram(gl, balloonProgram, {
        ...uniforms,
        uModel: turnedModelMatrix(position, colorSeed * 6, radius),
        uColorSeed: colorSeed,
      })
      drawMesh(gl, balloonMesh)
    }
    if (whaleLeap) {
      const { position, forward, share } = whaleLeap
      const basis = createCameraBasis(position, add(position, forward), 0)
      applyProgram(gl, whaleProgram, {
        ...uniforms,
        uModel: createModelMatrix(position, basis, WHALE_LENGTH),
        uBend: Math.sin(share * Math.PI) * WHALE_BEND,
      })
      drawMesh(gl, whaleMesh)
    }
    for (const { position, headingRadians, flap } of birds) {
      applyProgram(gl, birdProgram, {
        ...uniforms,
        uModel: turnedModelMatrix(position, headingRadians, BIRD_SIZE),
        uFlap: flap,
      })
      drawMesh(gl, birdMesh)
    }
  }
}
