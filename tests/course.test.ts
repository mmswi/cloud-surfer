import { describe, expect, test } from 'bun:test'
import { CANYON_HALF_WIDTH, createCloudSurface, findCanyonCenter } from '../src/world/cloud-surface.ts'
import { createCourse } from '../src/world/course.ts'

const smoothSurface = createCloudSurface(() => [])
const createTestCourse = (seed: number) => createCourse(seed, smoothSurface.heightAt)
const RUN_LENGTH = 24_000

describe('course', () => {
  test('is the same for the same seed and different for another', () => {
    const stretch = (seed: number) => createTestCourse(seed).findStretch(1000, 4000)

    expect(stretch(7)).toEqual(stretch(7))
    expect(stretch(7)).not.toEqual(stretch(8))
  })

  test('keeps the first seconds free of danger', () => {
    const { holes, spires } = createTestCourse(3).findStretch(0, 280)

    expect(holes).toHaveLength(0)
    expect(spires).toHaveLength(0)
  })

  test('gets more dangerous with distance', () => {
    const countSpires = (from: number, to: number) =>
      [1, 2, 3, 4, 5].reduce((sum, seed) => sum + createTestCourse(seed).findStretch(from, to).spires.length, 0)

    expect(countSpires(16_000, 20_000)).toBeGreaterThan(countSpires(300, 4300) * 1.3)
  })

  test('always leaves a lane at least six metres wide between spires', () => {
    for (const seed of [1, 2, 3, 4]) {
      const { spires } = createTestCourse(seed).findStretch(0, RUN_LENGTH)
      for (const spire of spires) {
        const blockers = spires
          .filter((other) => Math.abs(other.position.z - spire.position.z) < 12)
          .map((other) => {
            const offset = other.position.x - findCanyonCenter(other.position.z)
            return { from: offset - other.radius, to: offset + other.radius }
          })
          .sort((left, right) => left.from - right.from)
        const edges = [-CANYON_HALF_WIDTH, ...blockers.map(({ to }) => to)]
        const nextEdges = [...blockers.map(({ from }) => from), CANYON_HALF_WIDTH]
        const widestLane = Math.max(...edges.map((edge, index) => nextEdges[index] - edge))

        expect(widestLane).toBeGreaterThan(6)
      }
    }
  })

  test('starts every hole right behind a crest, so the launch is natural', () => {
    const { holes } = createTestCourse(5).findStretch(0, RUN_LENGTH)

    expect(holes.length).toBeGreaterThan(10)
    for (const hole of holes) {
      const lipZ = hole.z - hole.halfLength
      const heightAt = (z: number) => smoothSurface.heightAt(findCanyonCenter(z), z)
      expect(heightAt(lipZ)).toBeGreaterThan(heightAt(lipZ - 40))
    }
  })
})
