export interface Vector3 {
  x: number
  y: number
  z: number
}

export const vector = (x: number, y: number, z: number): Vector3 => ({ x, y, z })

export const add = (left: Vector3, right: Vector3): Vector3 =>
  vector(left.x + right.x, left.y + right.y, left.z + right.z)

export const subtract = (left: Vector3, right: Vector3): Vector3 =>
  vector(left.x - right.x, left.y - right.y, left.z - right.z)

export const scale = (source: Vector3, factor: number): Vector3 =>
  vector(source.x * factor, source.y * factor, source.z * factor)

export const dot = (left: Vector3, right: Vector3): number =>
  left.x * right.x + left.y * right.y + left.z * right.z

export const cross = (left: Vector3, right: Vector3): Vector3 =>
  vector(
    left.y * right.z - left.z * right.y,
    left.z * right.x - left.x * right.z,
    left.x * right.y - left.y * right.x,
  )

export const length = (source: Vector3): number => Math.hypot(source.x, source.y, source.z)

export const normalize = (source: Vector3): Vector3 => scale(source, 1 / (length(source) || 1))

export const mix = (from: Vector3, to: Vector3, amount: number): Vector3 =>
  add(from, scale(subtract(to, from), amount))

export const toArray = (source: Vector3): [number, number, number] => [source.x, source.y, source.z]
