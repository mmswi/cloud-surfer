import { describe, expect, test } from 'bun:test'
import { DAY_LENGTH, findSkyAt } from '../src/world/day-cycle.ts'
import { GOLDEN_HOUR } from '../src/world/sky-palette.ts'

const METRES_PER_FRAME = 1
const distances = Array.from({ length: DAY_LENGTH }, (_, metre) => metre)

describe('day cycle', () => {
  test('opens in golden hour and returns to it after a full day', () => {
    expect(findSkyAt(0)).toEqual(GOLDEN_HOUR)
    expect(findSkyAt(DAY_LENGTH)).toEqual(GOLDEN_HOUR)
  })

  test('passes through a starry night', () => {
    expect(distances.some((distance) => findSkyAt(distance).starShare === 1)).toBe(true)
  })

  test('never lets the light jump while it can be seen', () => {
    for (const distance of distances) {
      const here = findSkyAt(distance)
      const nextFrame = findSkyAt(distance + METRES_PER_FRAME)
      const isLightVisible = here.sunElevationDegrees > -3
      expect(Math.abs(nextFrame.sunLight[0] - here.sunLight[0])).toBeLessThan(0.01)
      if (isLightVisible) {
        expect(Math.abs(nextFrame.sunAzimuthDegrees - here.sunAzimuthDegrees)).toBeLessThan(0.1)
      }
    }
  })
})
