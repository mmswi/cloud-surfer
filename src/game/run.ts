// One run from the first push to the end. Rides the surfer forward, applies the course to them and
// keeps the score. Every change the player should see or hear is also returned as an event.
import { clamp, lerp } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { add, length, scale, subtract, vector } from '../math/vector.ts'
import type { SurferEvent, SurferInput, SurferState } from '../surfer/surfer.ts'
import { createSurfer, findSpeed, stepSurfer, SURFER_EVENTS } from '../surfer/surfer.ts'
import type { CloudSurface } from '../world/cloud-surface.ts'
import type { Course, Halo, Spire } from '../world/course.ts'

export const RUN_ENDINGS = { storm: 'storm', fell: 'fell' } as const
export type RunEnding = (typeof RUN_ENDINGS)[keyof typeof RUN_ENDINGS]

export const RUN_EVENTS = {
  lightCollected: 'lightCollected',
  haloCrossed: 'haloCrossed',
  trickLanded: 'trickLanded',
  hitRock: 'hitRock',
  passedRockClosely: 'passedRockClosely',
  brokeRock: 'brokeRock',
  balloonBounced: 'balloonBounced',
  whalePassed: 'whalePassed',
  flowStarted: 'flowStarted',
  flowEnded: 'flowEnded',
  ended: 'ended',
} as const

export type RunEvent =
  | { type: typeof RUN_EVENTS.lightCollected; position: Vector3; streak: number }
  | { type: typeof RUN_EVENTS.haloCrossed; position: Vector3; points: number }
  | { type: typeof RUN_EVENTS.trickLanded; name: string; points: number }
  | { type: typeof RUN_EVENTS.hitRock }
  | { type: typeof RUN_EVENTS.passedRockClosely; points: number }
  | { type: typeof RUN_EVENTS.brokeRock; position: Vector3 }
  | { type: typeof RUN_EVENTS.balloonBounced; position: Vector3 }
  | { type: typeof RUN_EVENTS.whalePassed; points: number }
  | { type: typeof RUN_EVENTS.flowStarted }
  | { type: typeof RUN_EVENTS.flowEnded }
  | { type: typeof RUN_EVENTS.ended; ending: RunEnding }

export interface Run {
  surfer: SurferState
  distance: number
  score: number
  multiplier: number
  secondsUntilMultiplierDrops: number
  lightStreak: number
  secondsSinceLight: number
  // Metres between the storm front and the surfer. The run ends at zero.
  stormGap: number
  // Fills from 0 to 1; at 1 flow starts
  flowCharge: number
  flowSecondsLeft: number
  // Lights, halos and rocks already dealt with
  spentIds: ReadonlySet<string>
  // Rocks smashed in flow. They are gone, while a rock that was only hit or passed still stands.
  brokenRockIds: ReadonlySet<string>
  ending: RunEnding | null
}

export const START_STORM_GAP = 170
export const LONGEST_STORM_GAP = 240
export const FLOW_SECONDS = 7
export const HIGHEST_MULTIPLIER = 9

const START_CRUISE_SPEED = 35
const CRUISE_SPEED_GAIN = 17
const CRUISE_SPEED_GAIN_LENGTH = 8000
const FLOW_CRUISE_BONUS = 15
// The storm's speed as a share of coasting speed. A coasting surfer averages about 0.96.
const STORM_SPEED_SHARE_AT_START = 1.03
const STORM_SPEED_SHARE_AT_WORST = 1.12
const STORM_WORST_AT_DISTANCE = 10_000

const LIGHT_REACH = 2.3
const LIGHT_REACH_IN_FLOW = 10
const LIGHT_POINTS = 10
const LIGHT_FLOW_CHARGE = 0.024
const LIGHT_STREAK_SECONDS = 1.6
const HALO_RADIUS = 3.6
const HALO_POINTS = 150
const HALO_SPEED_BOOST = 11
const CLOSE_PASS_METRES = 1.9
const CLOSE_PASS_POINTS = 40
const BODY_RADIUS = 0.55
const BALLOON_THROW_SPEED = 20
const BALLOON_PUSH = 1.12
const BALLOON_POINTS = 50
const WHALE_POINTS = 250
const ROCK_STORM_PENALTY = 14
const CRASH_STORM_PENALTY = 8
const LIGHT_STORM_METRES = 2
const HALO_STORM_METRES = 12
const HIGHEST_TRICK_STORM_METRES = 22
const MULTIPLIER_SECONDS = 9

const HALF_SPIN_POINTS = 60
const FLIP_POINTS = 160
const LONG_AIR_SECONDS = 1.5
const LONG_AIR_POINTS = 80

export const createRun = (surface: CloudSurface, startZ = 0): Run => ({
  surfer: createSurfer(surface, startZ),
  distance: startZ,
  score: 0,
  multiplier: 1,
  secondsUntilMultiplierDrops: 0,
  lightStreak: 0,
  secondsSinceLight: Infinity,
  stormGap: START_STORM_GAP,
  flowCharge: 0,
  flowSecondsLeft: 0,
  spentIds: new Set(),
  brokenRockIds: new Set(),
  ending: null,
})

export const isInFlow = (run: Run): boolean => run.flowSecondsLeft > 0

const computeCruiseSpeed = (distance: number): number =>
  START_CRUISE_SPEED + CRUISE_SPEED_GAIN * (1 - Math.exp(-distance / CRUISE_SPEED_GAIN_LENGTH))

interface Trick {
  name: string
  points: number
  // Only what the player turned on purpose holds the storm back; crests give long air to anyone
  rotationPoints: number
}

const FLIP_NAMES = ['', 'Backflip', 'Double backflip', 'Triple backflip'] as const

// Null for a plain hop: a landing without a spin, a flip or long air is not a trick
const describeTrick = (halfSpins: number, flips: number, airSeconds: number): Trick | null => {
  const hasLongAir = airSeconds > LONG_AIR_SECONDS
  const parts = [
    flips > 0 ? FLIP_NAMES[Math.min(flips, FLIP_NAMES.length - 1)] : '',
    halfSpins > 0 ? `${halfSpins * 180}` : '',
  ].filter(Boolean)
  if (parts.length === 0 && !hasLongAir) return null
  const rotationPoints = halfSpins * halfSpins * 0.5 * HALF_SPIN_POINTS + flips * flips * FLIP_POINTS
  return {
    name: parts.join(' ') || 'Big air',
    points: Math.round(rotationPoints + (hasLongAir ? LONG_AIR_POINTS : 0)),
    rotationPoints,
  }
}

// How far the body is from the rock's side at the surfer's height. Rocks narrow toward the top.
const findRockClearance = ({ position, radius, height }: Spire, body: Vector3): number => {
  const heightShare = clamp((body.y - position.y) / height, 0, 1)
  const isAboveRock = body.y > position.y + height
  if (isAboveRock) return Infinity
  const radiusAtBody = radius * (1 - heightShare * 0.75)
  return Math.hypot(body.x - position.x, body.z - position.z) - radiusAtBody - BODY_RADIUS
}

const isCrossingHalo = (halo: Halo, from: Vector3, to: Vector3): boolean => {
  const facing = vector(Math.sin(halo.headingRadians), 0, Math.cos(halo.headingRadians))
  const sideOf = (point: Vector3): number =>
    (point.x - halo.position.x) * facing.x + (point.z - halo.position.z) * facing.z
  const isPassingPlane = sideOf(from) < 0 && sideOf(to) >= 0
  return isPassingPlane && length(subtract(add(to, vector(0, 1, 0)), halo.position)) < HALO_RADIUS
}

interface RunStepArgs {
  run: Run
  input: SurferInput
  course: Course
  surface: CloudSurface
  seconds: number
}

export interface RunStep {
  run: Run
  events: RunEvent[]
  surferEvents: SurferEvent[]
}

export const stepRun = ({ run, input, course, surface, seconds }: RunStepArgs): RunStep => {
  const events: RunEvent[] = []
  const hasFlow = isInFlow(run)
  const cruiseSpeed = computeCruiseSpeed(run.distance)
  const ride = stepSurfer({
    surfer: run.surfer,
    input,
    surface,
    cruiseSpeed: cruiseSpeed + (hasFlow ? FLOW_CRUISE_BONUS : 0),
    seconds,
  })
  const next: Run = { ...run, surfer: ride.surfer }
  const travelled = Math.max(0, next.surfer.position.z - run.distance)
  next.distance = run.distance + travelled
  next.score += travelled

  const spend = (id: string): void => {
    next.spentIds = new Set([...next.spentIds, id].slice(-160))
  }
  const award = (points: number, flowCharge: number): number => {
    const awarded = points * next.multiplier * (hasFlow ? 2 : 1)
    next.score += awarded
    if (!hasFlow) next.flowCharge += flowCharge
    return awarded
  }
  const raiseMultiplier = (): void => {
    next.multiplier = Math.min(HIGHEST_MULTIPLIER, next.multiplier + 1)
    next.secondsUntilMultiplierDrops = MULTIPLIER_SECONDS
  }
  const losePace = (stormMetres: number): void => {
    next.multiplier = 1
    next.secondsUntilMultiplierDrops = 0
    next.stormGap -= stormMetres
  }

  // ---------- Tricks and crashes ----------
  for (const event of ride.events) {
    if (event.type === SURFER_EVENTS.crashed) losePace(CRASH_STORM_PENALTY)
    if (event.type !== SURFER_EVENTS.landed) continue
    const trick = describeTrick(event.halfSpins, event.flips, event.airSeconds)
    if (!trick) continue
    const points = award(trick.points, clamp(trick.points / 1400, 0.03, 0.3))
    raiseMultiplier()
    next.stormGap += Math.min(trick.rotationPoints / 14, HIGHEST_TRICK_STORM_METRES)
    events.push({ type: RUN_EVENTS.trickLanded, name: trick.name, points })
  }

  // ---------- What the course holds here ----------
  const { position } = next.surfer
  const body = add(position, vector(0, 1, 0))
  const { lights, halos, spires, balloons, whales } = course.findStretch(position.z - 12, position.z + 12)

  next.secondsSinceLight += seconds
  if (next.secondsSinceLight > LIGHT_STREAK_SECONDS) next.lightStreak = 0
  const lightReach = hasFlow ? LIGHT_REACH_IN_FLOW : LIGHT_REACH
  for (const light of lights) {
    if (next.spentIds.has(light.id) || length(subtract(light.position, body)) > lightReach) continue
    spend(light.id)
    award(LIGHT_POINTS, LIGHT_FLOW_CHARGE)
    next.stormGap += LIGHT_STORM_METRES
    next.lightStreak += 1
    next.secondsSinceLight = 0
    events.push({ type: RUN_EVENTS.lightCollected, position: light.position, streak: next.lightStreak })
  }

  for (const halo of halos) {
    if (next.spentIds.has(halo.id) || !isCrossingHalo(halo, run.surfer.position, position)) continue
    spend(halo.id)
    const { velocity } = next.surfer
    const speed = findSpeed(next.surfer)
    next.surfer = { ...next.surfer, velocity: scale(velocity, (speed + HALO_SPEED_BOOST) / speed) }
    const points = award(HALO_POINTS, 0.12)
    next.stormGap += HALO_STORM_METRES
    raiseMultiplier()
    events.push({ type: RUN_EVENTS.haloCrossed, position: halo.position, points })
  }

  for (const spire of spires) {
    if (next.spentIds.has(spire.id)) continue
    const clearance = findRockClearance(spire, body)
    if (clearance <= 0) {
      spend(spire.id)
      if (hasFlow) {
        next.brokenRockIds = new Set([...next.brokenRockIds, spire.id])
        award(HALO_POINTS, 0)
        events.push({ type: RUN_EVENTS.brokeRock, position: body })
        continue
      }
      const side = Math.sign(position.x - spire.position.x) || 1
      const { velocity } = next.surfer
      next.surfer = {
        ...next.surfer,
        velocity: vector(velocity.x * 0.3 + side * 9, Math.max(4, velocity.y), velocity.z * 0.5),
        stunnedSeconds: 0.7,
        isAirborne: true,
        airSeconds: 0,
        flipRadians: 0,
      }
      losePace(ROCK_STORM_PENALTY)
      events.push({ type: RUN_EVENTS.hitRock })
      continue
    }
    const hasPassed = position.z > spire.position.z
    if (hasPassed && clearance < CLOSE_PASS_METRES + Math.abs(position.z - spire.position.z)) {
      spend(spire.id)
      const sideClearance = Math.abs(position.x - spire.position.x) - spire.radius
      if (sideClearance < CLOSE_PASS_METRES) {
        const points = award(CLOSE_PASS_POINTS, 0.05)
        raiseMultiplier()
        events.push({ type: RUN_EVENTS.passedRockClosely, points })
      }
    }
  }

  for (const balloon of balloons) {
    const isTouching = length(subtract(body, balloon.position)) < balloon.radius + BODY_RADIUS + 0.5
    if (next.spentIds.has(balloon.id) || !isTouching) continue
    spend(balloon.id)
    const { velocity } = next.surfer
    next.surfer = {
      ...next.surfer,
      velocity: vector(velocity.x, BALLOON_THROW_SPEED, velocity.z * BALLOON_PUSH),
      isAirborne: true,
      airSeconds: 0,
      secondsSinceGround: Infinity,
    }
    award(BALLOON_POINTS, 0.05)
    events.push({ type: RUN_EVENTS.balloonBounced, position: balloon.position })
  }

  for (const whale of whales) {
    if (next.spentIds.has(whale.id) || position.z < whale.z) continue
    spend(whale.id)
    events.push({ type: RUN_EVENTS.whalePassed, points: award(WHALE_POINTS, 0.1) })
  }

  // ---------- Multiplier, flow, storm ----------
  next.secondsUntilMultiplierDrops -= seconds
  if (next.multiplier > 1 && next.secondsUntilMultiplierDrops <= 0) {
    next.multiplier -= 1
    next.secondsUntilMultiplierDrops = MULTIPLIER_SECONDS * 0.4
  }

  if (hasFlow) {
    next.flowSecondsLeft = Math.max(0, run.flowSecondsLeft - seconds)
    next.flowCharge = next.flowSecondsLeft / FLOW_SECONDS
    if (!isInFlow(next)) events.push({ type: RUN_EVENTS.flowEnded })
  } else if (next.flowCharge >= 1) {
    next.flowCharge = 1
    next.flowSecondsLeft = FLOW_SECONDS
    events.push({ type: RUN_EVENTS.flowStarted })
  }

  const stormSpeedShare = lerp(
    STORM_SPEED_SHARE_AT_START,
    STORM_SPEED_SHARE_AT_WORST,
    clamp(next.distance / STORM_WORST_AT_DISTANCE, 0, 1),
  )
  const stormAdvance = cruiseSpeed * stormSpeedShare * seconds
  next.stormGap = Math.min(LONGEST_STORM_GAP, next.stormGap + travelled - stormAdvance)

  const hasFallen = next.surfer.hasFallen
  const isCaughtByStorm = next.stormGap <= 0
  if (hasFallen || isCaughtByStorm) {
    next.ending = hasFallen ? RUN_ENDINGS.fell : RUN_ENDINGS.storm
    events.push({ type: RUN_EVENTS.ended, ending: next.ending })
  }
  return { run: next, events, surferEvents: ride.events }
}
