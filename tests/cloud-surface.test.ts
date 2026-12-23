import { describe, expect, test } from 'bun:test'
import type { CloudHole } from '../src/world/cloud-surface.ts'
import { createCloudSurface, findCanyonCenter } from '../src/world/cloud-surface.ts'

const HOLE: CloudHole = { z: 500, halfLength: 18, offsetFromCenter: 0, halfWidth: 16 }

const smoothSurface = createCloudSurface(() => [])
const surfaceWithHole = createCloudSurface(() => [HOLE])

describe('cloud surface', () => {
  test('rolls in swells tall enough to pump and gentle enough to ride', () => {
    const heights = Array.from({ length: 400 }, (_, metre) => {
      const z = 1000 + metre
      return smoothSurface.heightAt(findCanyonCenter(z), z)
    })
    const steepestStep = Math.max(...heights.slice(1).map((height, index) => Math.abs(height - heights[index])))

    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(6)
    expect(steepestStep).toBeLessThan(0.7)
  })

  test('rises into walls on both sides of the canyon', () => {
    const z = 1200
    const center = findCanyonCenter(z)
    const floorHeight = smoothSurface.heightAt(center, z)

    expect(smoothSurface.heightAt(center - 58, z)).toBeGreaterThan(floorHeight + 15)
    expect(smoothSurface.heightAt(center + 58, z)).toBeGreaterThan(floorHeight + 15)
  })

  test('carries the surfer everywhere except inside a hole', () => {
    const center = findCanyonCenter(HOLE.z)

    expect(surfaceWithHole.isSolidAt(center, HOLE.z)).toBe(false)
    expect(surfaceWithHole.isSolidAt(center + HOLE.halfWidth + 1, HOLE.z)).toBe(true)
    expect(surfaceWithHole.isSolidAt(center, HOLE.z - HOLE.halfLength - 1)).toBe(true)
  })

  test('kicks up in front of a hole so speed alone can launch over it', () => {
    const lipZ = HOLE.z - HOLE.halfLength - 2
    const center = findCanyonCenter(lipZ)

    expect(surfaceWithHole.heightAt(center, lipZ)).toBeGreaterThan(smoothSurface.heightAt(center, lipZ) + 2)
  })

  test('has an upward unit normal that leans away from a wall', () => {
    const z = 1200
    const normal = smoothSurface.normalAt(findCanyonCenter(z) + 42, z)

    expect(Math.hypot(normal.x, normal.y, normal.z)).toBeCloseTo(1, 5)
    expect(normal.y).toBeGreaterThan(0)
    expect(normal.x).toBeLessThan(-0.3)
  })
})
