import { lerp } from './scalar.ts'

const hashLatticePoint = (column: number, row: number): number => {
  let mixed = Math.imul(column, 0x27d4eb2d) ^ Math.imul(row, 0x165667b1)
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x85ebca6b)
  return ((mixed ^ (mixed >>> 13)) >>> 0) / 4294967296
}

// Smooth random height between 0 and 1, one independent value per unit cell
export const valueNoise = (x: number, y: number): number => {
  const column = Math.floor(x)
  const row = Math.floor(y)
  const cellX = x - column
  const cellY = y - row
  const easedX = cellX * cellX * (3 - 2 * cellX)
  const easedY = cellY * cellY * (3 - 2 * cellY)
  return lerp(
    lerp(hashLatticePoint(column, row), hashLatticePoint(column + 1, row), easedX),
    lerp(hashLatticePoint(column, row + 1), hashLatticePoint(column + 1, row + 1), easedX),
    easedY,
  )
}

// Rounded bumps with sharp creases between them, the outline of a cumulus
export const billowNoise = (x: number, y: number, octaveCount: number): number => {
  let total = 0
  let amplitude = 0.5
  let frequency = 1
  for (let octave = 0; octave < octaveCount; octave++) {
    const centered = valueNoise(x * frequency + octave * 17.3, y * frequency - octave * 9.1) * 2 - 1
    total += amplitude * (1 - Math.abs(centered))
    amplitude *= 0.5
    frequency *= 2.1
  }
  return total
}
