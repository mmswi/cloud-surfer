import { describe, expect, test } from 'bun:test'
import { chooseAutopilotInput } from '../src/game/autopilot.ts'
import type { Run, RunEvent } from '../src/game/run.ts'
import { createRun, RUN_ENDINGS, RUN_EVENTS, START_STORM_GAP, stepRun } from '../src/game/run.ts'
import type { SurferInput } from '../src/surfer/surfer.ts'
import { createCloudSurface, findCanyonCenter } from '../src/world/cloud-surface.ts'
import type { Course, CourseStretch } from '../src/world/course.ts'
import { createCourse } from '../src/world/course.ts'

const STEP_SECONDS = 1 / 120
const NO_INPUT: SurferInput = { steer: 0, isDiving: false, isFlipping: false, isJumping: false }

const createFixedCourse = (parts: Partial<CourseStretch>): Course => {
  const stretch: CourseStretch = {
    holes: [], spires: [], lights: [], halos: [], balloons: [], whales: [], ...parts,
  }
  return { findStretch: () => stretch, findHolesNear: () => stretch.holes }
}

const play = (
  course: Course,
  seconds: number,
  chooseInput: (run: Run) => SurferInput = () => NO_INPUT,
  startingFrom: Partial<Run> = {},
) => {
  const surface = createCloudSurface(course.findHolesNear)
  let run: Run = { ...createRun(surface), ...startingFrom }
  const events: RunEvent[] = []
  for (let elapsed = 0; elapsed < seconds && !run.ending; elapsed += STEP_SECONDS) {
    const step = stepRun({ run, input: chooseInput(run), course, surface, seconds: STEP_SECONDS })
    run = step.run
    events.push(...step.events)
  }
  return { run, eventTypes: events.map((event) => event.type) }
}

const smoothSurface = createCloudSurface(() => [])
const onPath = (z: number, lift = 0) => {
  const x = findCanyonCenter(z)
  return { x, y: smoothSurface.heightAt(x, z) + lift, z }
}
const emptyCourse = createFixedCourse({})

describe('run', () => {
  test('collects a light once and scores it', () => {
    const { run, eventTypes } = play(createFixedCourse({ lights: [{ id: 'a', position: onPath(60, 1) }] }), 4)

    expect(eventTypes.filter((type) => type === RUN_EVENTS.lightCollected)).toHaveLength(1)
    expect(run.score).toBeGreaterThan(Math.floor(run.distance))
  })

  test('lets the storm gain on a coasting surfer until it ends the run', () => {
    const { run } = play(emptyCourse, 240)

    expect(run.ending).toBe(RUN_ENDINGS.storm)
  })

  test('gives a coasting beginner at least half a minute before the storm arrives', () => {
    expect(play(emptyCourse, 30).run.ending).toBeNull()
  })

  test('hitting a rock costs speed, the multiplier and storm distance', () => {
    const rock = { id: 'rock', position: onPath(90), radius: 4, height: 20, shape: 0 }
    const { run, eventTypes } = play(createFixedCourse({ spires: [rock] }), 3.4)

    expect(eventTypes).toContain(RUN_EVENTS.hitRock)
    expect(run.brokenRockIds.size).toBe(0)
    expect(run.multiplier).toBe(1)
    expect(run.stormGap).toBeLessThan(START_STORM_GAP - 10)
    expect(run.ending).toBeNull()
  })

  test('a balloon throws the surfer higher than a jump and does no harm', () => {
    const balloon = { id: 'balloon', position: onPath(60), radius: 4, colorSeed: 0 }
    let highestClearance = 0
    const { eventTypes, run } = play(createFixedCourse({ balloons: [balloon] }), 4, ({ surfer }) => {
      const { x, y, z } = surfer.position
      highestClearance = Math.max(highestClearance, y - smoothSurface.heightAt(x, z))
      return NO_INPUT
    })

    expect(eventTypes).toContain(RUN_EVENTS.balloonBounced)
    expect(highestClearance).toBeGreaterThan(8)
    expect(run.stormGap).toBeGreaterThan(play(emptyCourse, 4).run.stormGap)
  })

  test('riding past a leaping whale pays once', () => {
    const { eventTypes } = play(createFixedCourse({ whales: [{ id: 'whale', z: 80, side: 1 }] }), 5)

    expect(eventTypes.filter((type) => type === RUN_EVENTS.whalePassed)).toHaveLength(1)
  })

  test('falling through a hole ends the run', () => {
    const hole = { z: 120, halfLength: 30, offsetFromCenter: 0, halfWidth: 24 }
    const { run } = play(createFixedCourse({ holes: [hole] }), 12, () => ({ ...NO_INPUT, isDiving: true }))

    expect(run.ending).toBe(RUN_ENDINGS.fell)
  })

  test('the light that fills the charge starts flow, and flow breaks the rock in the way', () => {
    const course = createFixedCourse({
      lights: [{ id: 'a', position: onPath(40, 1) }],
      spires: [{ id: 'rock', position: onPath(90), radius: 4, height: 20, shape: 0 }],
    })
    const { run, eventTypes } = play(course, 4, () => NO_INPUT, { flowCharge: 0.99 })

    expect(eventTypes).toContain(RUN_EVENTS.flowStarted)
    expect(eventTypes).toContain(RUN_EVENTS.brokeRock)
    expect(eventTypes).not.toContain(RUN_EVENTS.hitRock)
    expect([...run.brokenRockIds]).toEqual(['rock'])
  })

  test('is survivable: the autopilot rides three kilometres on most courses', () => {
    const distances = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
      const course = createCourse(seed, smoothSurface.heightAt)
      return play(course, 110, (run) => chooseAutopilotInput(run, course)).run.distance
    })

    expect(distances.filter((distance) => distance > 3000).length).toBeGreaterThanOrEqual(6)
  })
})
