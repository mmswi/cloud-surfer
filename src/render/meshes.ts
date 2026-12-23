import { valueNoise } from '../math/noise.ts'
import { lerp } from '../math/scalar.ts'

// Triangles as plain positions. Normals come from screen derivatives in the shader, which gives
// every facet one flat tone.
export type MeshPositions = Float32Array

type GridPoint = (column: number, row: number) => readonly [number, number, number]

const buildGridMesh = (columnCount: number, rowCount: number, pointAt: GridPoint): MeshPositions => {
  const positions: number[] = []
  for (let row = 0; row < rowCount; row++) {
    for (let column = 0; column < columnCount; column++) {
      const corner = pointAt(column, row)
      const right = pointAt(column + 1, row)
      const above = pointAt(column, row + 1)
      const opposite = pointAt(column + 1, row + 1)
      positions.push(...corner, ...right, ...above, ...right, ...opposite, ...above)
    }
  }
  return new Float32Array(positions)
}

// A rock spire: base radius 1, height 1, narrowing to a broken tip. Part of it lies below the cloud.
export const buildSpireMesh = (seed: number): MeshPositions => {
  const sideCount = 15
  const ringCount = 13
  return buildGridMesh(sideCount, ringCount, (column, row) => {
    const heightShare = row / ringCount
    const angle = ((column % sideCount) / sideCount) * Math.PI * 2 + heightShare * 0.5
    const ridges = valueNoise(Math.cos(angle) * 1.9 + seed * 13 + 9, Math.sin(angle) * 1.9 + heightShare * 2.2 + 9)
    const chips = valueNoise(Math.cos(angle) * 5 + seed * 7 + 30, Math.sin(angle) * 5 + heightShare * 9 + 30)
    const taper = row === ringCount ? 0.02 : lerp(1.12, 0.2, heightShare ** 0.85)
    const radius = taper * (0.62 + ridges * 0.5 + chips * 0.22)
    const bend = heightShare * heightShare * (seed - 0.5) * 0.5
    return [Math.cos(angle) * radius + bend, lerp(-0.35, 1, heightShare) + chips * 0.04, Math.sin(angle) * radius]
  })
}

export const buildTorusMesh = (tubeRadius: number): MeshPositions => {
  const aroundCount = 56
  const tubeCount = 10
  return buildGridMesh(aroundCount, tubeCount, (column, row) => {
    const around = (column / aroundCount) * Math.PI * 2
    const tube = (row / tubeCount) * Math.PI * 2
    const radius = 1 + Math.cos(tube) * tubeRadius
    return [Math.cos(around) * radius, Math.sin(around) * radius, Math.sin(tube) * tubeRadius]
  })
}
