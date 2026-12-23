import type { Vector3 } from './vector.ts'
import { cross, dot, normalize, subtract } from './vector.ts'

// Column-major, as WebGL reads them. The world is left-handed (x right, y up, z forward), so view
// space looks down +z and "farther along the run" is always a larger number.
export type Matrix4 = Float32Array

export interface CameraBasis {
  right: Vector3
  up: Vector3
  forward: Vector3
}

export const createCameraBasis = (eye: Vector3, target: Vector3, rollRadians: number): CameraBasis => {
  const forward = normalize(subtract(target, eye))
  const levelRight = normalize(cross({ x: 0, y: 1, z: 0 }, forward))
  const levelUp = cross(forward, levelRight)
  const cosine = Math.cos(rollRadians)
  const sine = Math.sin(rollRadians)
  return {
    forward,
    right: {
      x: levelRight.x * cosine + levelUp.x * sine,
      y: levelRight.y * cosine + levelUp.y * sine,
      z: levelRight.z * cosine + levelUp.z * sine,
    },
    up: {
      x: levelUp.x * cosine - levelRight.x * sine,
      y: levelUp.y * cosine - levelRight.y * sine,
      z: levelUp.z * cosine - levelRight.z * sine,
    },
  }
}

export const createViewMatrix = (eye: Vector3, { right, up, forward }: CameraBasis): Matrix4 =>
  new Float32Array([
    right.x, up.x, forward.x, 0,
    right.y, up.y, forward.y, 0,
    right.z, up.z, forward.z, 0,
    -dot(right, eye), -dot(up, eye), -dot(forward, eye), 1,
  ])

export const createProjectionMatrix = (
  tangentOfHalfFov: number,
  aspect: number,
  near: number,
  far: number,
): Matrix4 =>
  new Float32Array([
    1 / (tangentOfHalfFov * aspect), 0, 0, 0,
    0, 1 / tangentOfHalfFov, 0, 0,
    0, 0, (far + near) / (far - near), 1,
    0, 0, (-2 * far * near) / (far - near), 0,
  ])

export const multiply = (left: Matrix4, right: Matrix4): Matrix4 => {
  const product = new Float32Array(16)
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0
      for (let index = 0; index < 4; index++) sum += left[index * 4 + row] * right[column * 4 + index]
      product[column * 4 + row] = sum
    }
  }
  return product
}

// A model matrix from the three directions the object's own axes point to in the world
export const createModelMatrix = (position: Vector3, { right, up, forward }: CameraBasis, size = 1): Matrix4 =>
  new Float32Array([
    right.x * size, right.y * size, right.z * size, 0,
    up.x * size, up.y * size, up.z * size, 0,
    forward.x * size, forward.y * size, forward.z * size, 0,
    position.x, position.y, position.z, 1,
  ])
