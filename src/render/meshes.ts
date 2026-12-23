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
    // The foot reaches deep into the cloud: seen from below a crest, a short one would hang in the air
    const heightAboveCloud = row === 0 ? -1.3 : lerp(-0.35, 1, heightShare) + chips * 0.04
    return [Math.cos(angle) * radius + bend, heightAboveCloud, Math.sin(angle) * radius]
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

// A hot-air balloon around its own centre, radius 1, with the basket hanging below
export const buildBalloonMesh = (): MeshPositions => {
  const sideCount = 24
  const ringCount = 16
  const envelope = buildGridMesh(sideCount, ringCount, (column, row) => {
    const around = (column / sideCount) * Math.PI * 2
    const fromTop = (row / ringCount) * Math.PI
    const isLowerHalf = fromTop > Math.PI / 2
    const radius = Math.max(0.16, Math.sin(fromTop)) * (row === 0 ? 0 : 1)
    const height = Math.cos(fromTop) * (isLowerHalf ? 1.3 : 1)
    return [Math.cos(around) * radius, height, Math.sin(around) * radius]
  })
  const basket = buildGridMesh(4, 1, (column, row) => {
    const around = (column / 4) * Math.PI * 2
    return [Math.cos(around) * 0.17, -1.85 + row * 0.24, Math.sin(around) * 0.17]
  })
  return new Float32Array([...envelope, ...basket])
}

const whaleThicknessAt = (bodyShare: number): number => {
  // Blunt head, widest at a third of the length, thin before the tail
  const head = Math.sqrt(Math.min(1, bodyShare / 0.16))
  const tail = lerp(1, 0.09, Math.max(0, (bodyShare - 0.3) / 0.7) ** 1.15)
  return 0.155 * head * tail
}

// A whale of length 1 along z, nose at +0.5. The shader bends the body as it leaps.
export const buildWhaleMesh = (): MeshPositions => {
  const sideCount = 28
  const ringCount = 44
  const body = buildGridMesh(sideCount, ringCount, (column, row) => {
    const bodyShare = row / ringCount
    const around = (column / sideCount) * Math.PI * 2
    const thickness = whaleThicknessAt(bodyShare)
    const isBelly = Math.sin(around) < 0
    return [
      Math.cos(around) * thickness,
      Math.sin(around) * thickness * (isBelly ? 0.85 : 0.95),
      0.5 - bodyShare,
    ]
  })

  // Fins and flukes are thin closed blades: across from root to tip, along from front to back edge
  const buildBlade = (pointAt: (tipShare: number, chordShare: number) => readonly [number, number, number]): number[] => {
    const upper = buildGridMesh(10, 4, (column, row) => {
      const [x, y, z] = pointAt(column / 10, row / 4)
      return [x, y + Math.sin((row / 4) * Math.PI) * 0.011 * (1 - column / 10), z]
    })
    const lower = buildGridMesh(10, 4, (column, row) => {
      const [x, y, z] = pointAt(column / 10, row / 4)
      return [x, y - Math.sin((row / 4) * Math.PI) * 0.011 * (1 - column / 10), z]
    })
    return [...upper, ...lower]
  }
  const blades = [-1, 1].flatMap((side) => [
    ...buildBlade((tipShare, chordShare) => [
      side * (0.1 + tipShare * 0.27),
      -0.05 - tipShare * 0.07,
      0.2 - tipShare * 0.16 - chordShare * 0.1 * (1 - tipShare * 0.85),
    ]),
    ...buildBlade((tipShare, chordShare) => [
      side * tipShare * 0.19,
      tipShare * 0.012,
      -0.46 - tipShare * 0.11 - chordShare * 0.085 * (1 - tipShare * 0.9),
    ]),
  ])
  return new Float32Array([...body, ...blades])
}

// Two bent wings and a sliver of body; the shader flaps everything away from the middle
export const buildBirdMesh = (): MeshPositions =>
  new Float32Array(
    [-1, 1].flatMap((side) => [
      0, 0, 0.3, side * 0.55, 0.08, 0.12, 0, 0, -0.18,
      side * 0.55, 0.08, 0.12, side * 0.5, 0.06, -0.1, 0, 0, -0.18,
      side * 0.55, 0.08, 0.12, side * 1.25, 0, -0.22, side * 0.5, 0.06, -0.1,
      0, 0.05, 0.42, side * 0.07, 0, 0.1, 0, 0.03, -0.45,
    ]),
  )

// A pole with a pennant at its top; the shader makes the pennant flutter
export const buildFlagMesh = (): MeshPositions => {
  const pole = buildGridMesh(5, 1, (column, row) => {
    const around = (column / 5) * Math.PI * 2
    return [Math.cos(around) * 0.06, lerp(-2, 7, row), Math.sin(around) * 0.06]
  })
  const pennant = buildGridMesh(10, 2, (column, row) => {
    const alongShare = column / 10
    return [alongShare * 2.9, 6.9 - (row / 2) * 1.5 * (1 - alongShare) - alongShare * 0.75, 0]
  })
  return new Float32Array([...pole, ...pennant])
}
