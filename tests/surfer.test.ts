import { describe, expect, test } from 'bun:test'
import type { SurferEvent, SurferInput, SurferState } from '../src/surfer/surfer.ts'
import { createSurfer, SURFER_EVENTS, stepSurfer } from '../src/surfer/surfer.ts'
import type { CloudHole, CloudSurface } from '../src/world/cloud-surface.ts'
import { createCloudSurface, findCanyonCenter } from '../src/world/cloud-surface.ts'
import { createCourse } from '../src/world/course.ts'

const STEP_SECONDS = 1 / 120
const CRUISE_SPEED = 36
const NO_INPUT: SurferInput = { steer: 0, isDiving: false, isFlipping: false, isJumping: false }
// A hole placed right behind a crest, the way the course places them
const HOLE: CloudHole = createCourse(6, createCloudSurface(() => []).heightAt).findStretch(0, 1200).holes[0]

type Rider = (surfer: SurferState, surface: CloudSurface, seconds: number) => SurferInput

const ride = (surface: CloudSurface, seconds: number, chooseInput: Rider, startZ = 0) => {
  let surfer = createSurfer(surface, startZ)
  const events: SurferEvent[] = []
  const speeds: number[] = []
  for (let elapsed = 0; elapsed < seconds; elapsed += STEP_SECONDS) {
    const step = stepSurfer({
      surfer,
      input: chooseInput(surfer, surface, elapsed),
      surface,
      cruiseSpeed: CRUISE_SPEED,
      seconds: STEP_SECONDS,
    })
    surfer = step.surfer
    events.push(...step.events)
    speeds.push(Math.hypot(surfer.velocity.x, surfer.velocity.y, surfer.velocity.z))
  }
  const averageSpeed = speeds.reduce((sum, speed) => sum + speed, 0) / speeds.length
  return { surfer, events, averageSpeed, eventTypes: events.map((event) => event.type) }
}

const isHeadingDownhill = (surfer: SurferState, surface: CloudSurface): boolean =>
  surface.heightAt(surfer.position.x, surfer.position.z + 4) < surface.heightAt(surfer.position.x, surfer.position.z)

const smoothSurface = createCloudSurface(() => [])
const surfaceWithHole = createCloudSurface(() => [HOLE])

describe('surfer', () => {
  test('follows the canyon without any input', () => {
    const { surfer } = ride(smoothSurface, 20, () => NO_INPUT)

    expect(surfer.position.z).toBeGreaterThan(500)
    expect(Math.abs(surfer.position.x - findCanyonCenter(surfer.position.z))).toBeLessThan(20)
  })

  test('goes faster by diving down the slopes than by coasting', () => {
    const coasting = ride(smoothSurface, 40, () => NO_INPUT)
    const pumping = ride(smoothSurface, 40, (surfer, surface) => ({
      ...NO_INPUT,
      isDiving: isHeadingDownhill(surfer, surface),
    }))

    expect(pumping.averageSpeed).toBeGreaterThan(coasting.averageSpeed * 1.12)
  })

  test('steers up a wall', () => {
    const { surfer } = ride(smoothSurface, 5, (_, __, seconds) => ({ ...NO_INPUT, steer: seconds > 3.4 ? 1 : 0 }))

    expect(surfer.position.x - findCanyonCenter(surfer.position.z)).toBeGreaterThan(18)
  })

  test('jumps and lands again', () => {
    const { events } = ride(smoothSurface, 3, (_, __, seconds) => ({ ...NO_INPUT, isJumping: seconds < 0.05 }))
    const landing = events.find((event) => event.type === SURFER_EVENTS.landed)

    expect(events[0].type).toBe(SURFER_EVENTS.launched)
    expect(landing?.airSeconds).toBeGreaterThan(0.6)
  })

  test('lands a full spin when the key is released in time', () => {
    const { events } = ride(smoothSurface, 3, (surfer, _, seconds) => ({
      ...NO_INPUT,
      isJumping: seconds < 0.05,
      steer: surfer.isAirborne && Math.abs(surfer.spinRadians) < Math.PI * 1.6 ? 1 : 0,
    }))
    const landing = events.find((event) => event.type === SURFER_EVENTS.landed)

    expect(landing?.halfSpins).toBe(2)
  })

  test('crashes and loses speed when it lands in the middle of a flip', () => {
    const { events, surfer } = ride(smoothSurface, 1.4, (current, _, seconds) => ({
      ...NO_INPUT,
      isJumping: seconds < 0.05,
      isFlipping: current.isAirborne && current.airSeconds > 0.45,
    }))

    expect(events.some((event) => event.type === SURFER_EVENTS.crashed)).toBe(true)
    expect(surfer.velocity.z).toBeLessThan(CRUISE_SPEED * 0.75)
  })

  test('falls through a hole when it drops into one', () => {
    const { eventTypes } = ride(surfaceWithHole, 6, () => ({ ...NO_INPUT, isDiving: true }), HOLE.z - 80)

    expect(eventTypes).toContain(SURFER_EVENTS.fell)
  })

  test('clears the hole with a jump off its lip', () => {
    const { eventTypes, surfer } = ride(
      surfaceWithHole,
      6,
      (current) => ({ ...NO_INPUT, isJumping: current.position.z > HOLE.z - HOLE.halfLength - 7 }),
      HOLE.z - 80,
    )

    expect(eventTypes).not.toContain(SURFER_EVENTS.fell)
    expect(surfer.position.z).toBeGreaterThan(HOLE.z + HOLE.halfLength)
  })
})
