import { describe, expect, test } from 'bun:test'
import { createSurfer, stepSurfer } from '../src/surfer/surfer.ts'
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

  // Rides straight at the middle of every hole and reports how many riders came out on the far side
  const countHolesCleared = (jumpAtMetresFromLip: number | null) => {
    const courses = [1, 2, 3, 4, 5, 6, 7, 8].map(createTestCourse)
    const attempts = courses.flatMap((course) =>
      course.findStretch(500, 4000).holes.map((hole) => {
        const surface = createCloudSurface(course.findHolesNear)
        const lipZ = hole.z - hole.halfLength
        const start = createSurfer(surface, lipZ - 60)
        const x = start.position.x + hole.offsetFromCenter
        let surfer = { ...start, position: { x, y: surface.heightAt(x, lipZ - 60), z: lipZ - 60 } }
        let hasJumped = false
        while (!surfer.hasFallen && surfer.position.z < hole.z + hole.halfLength + 40) {
          const metresFromLip = surfer.position.z - lipZ
          const isJumping: boolean = jumpAtMetresFromLip !== null && !hasJumped && metresFromLip > jumpAtMetresFromLip
          hasJumped ||= isJumping
          // Steers along the hole's middle line, so only the jump decides the outcome
          const offset = surfer.position.x - findCanyonCenter(surfer.position.z) - hole.offsetFromCenter
          const input = { steer: surfer.isAirborne ? 0 : -offset * 0.2, isDiving: false, isFlipping: false, isJumping }
          surfer = stepSurfer({ surfer, input, surface, cruiseSpeed: 38, seconds: 1 / 120 }).surfer
        }
        return !surfer.hasFallen
      }),
    )
    return attempts.filter(Boolean).length / attempts.length
  }

  test('makes holes that swallow most riders who do not jump', () => {
    expect(countHolesCleared(null)).toBeLessThan(0.4)
  })

  test('makes holes that a jump clears, even a little early or a little late', () => {
    expect(countHolesCleared(-10)).toBeGreaterThan(0.85)
    expect(countHolesCleared(-3)).toBeGreaterThan(0.85)
    expect(countHolesCleared(3)).toBeGreaterThan(0.85)
  })
})
