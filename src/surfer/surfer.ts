// How the surfer moves. One step takes the rider, the input and the surface, and returns the rider a
// moment later with what happened on the way.
//
// Speed comes from gravity: riding down a swell gains it, riding up spends it. Diving makes gravity
// stronger, so diving down a slope and letting go before the climb gains more than it costs. When the
// surface falls away faster than gravity can pull the board down, the surfer is airborne.
import { approach, clamp, lerp, smoothstep } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { add, dot, length, normalize, scale, subtract, vector } from '../math/vector.ts'
import type { CloudSurface } from '../world/cloud-surface.ts'
import { findCanyonCenter } from '../world/cloud-surface.ts'

export interface SurferState {
  position: Vector3
  velocity: Vector3
  // Where the board points, measured from +z toward +x
  headingRadians: number
  // Smoothed steering, -1 to 1. Drives the lean of the body and the roll of the camera.
  lean: number
  // How far the board slides sideways compared to where it points, the source of the spray
  slip: number
  isAirborne: boolean
  airSeconds: number
  spinRadians: number
  spinSpeed: number
  flipRadians: number
  flipSpeed: number
  stunnedSeconds: number
  secondsSinceGround: number
  secondsSinceJumpPress: number
  hasFallen: boolean
}

export interface SurferInput {
  steer: number
  isDiving: boolean
  isFlipping: boolean
  isJumping: boolean
}

export const SURFER_EVENTS = {
  launched: 'launched',
  landed: 'landed',
  crashed: 'crashed',
  fell: 'fell',
} as const

export type SurferEvent =
  | { type: typeof SURFER_EVENTS.launched; isJump: boolean }
  | { type: typeof SURFER_EVENTS.landed; airSeconds: number; halfSpins: number; flips: number; impactSpeed: number }
  | { type: typeof SURFER_EVENTS.crashed; airSeconds: number }
  | { type: typeof SURFER_EVENTS.fell }

const GRAVITY = 21
const DIVE_GRAVITY_ON_CLOUD = 2.1
const DIVE_GRAVITY_IN_AIR = 2.3
const JUMP_SPEED = 10.5
// A press this long before touching down still jumps
const JUMP_PRESS_MEMORY_SECONDS = 0.13
// A crest can throw the surfer just before the player presses jump at the edge of a hole. For this
// long the jump still works.
const JUMP_AFTER_LAUNCH_SECONDS = 0.45
const LAUNCH_LOOKAHEAD_SECONDS = 0.12
const LAUNCH_CLEARANCE = 0.03
const EDGE_FORGIVENESS_DEPTH = 2.5
// Counted as a fall while the surfer is still inside the hole, where the camera can see them drop
const FALLEN_DEPTH = 8

const TURN_RATE = 2.3
const RETURN_RATE = 1.7
const WIDEST_TURN = 0.98
const GRIP_RATE = 4.2
const THRUST = 16
const DRAG_ABOVE_CRUISE = 0.2
const LANDING_SPEED_KEPT = 0.8

const SPIN_SPEED = 7.4
const FLIP_SPEED = 6.6
const SETTLE_RATE = 7
const SPIN_TOLERANCE = 1.0
const FLIP_TOLERANCE = 1.15
const CRASH_SPEED_KEPT = 0.5
const STUN_SECONDS = 0.8

const HALF_TURN = Math.PI
const FULL_TURN = Math.PI * 2

export const findSpeed = (surfer: SurferState): number => length(surfer.velocity)

export const findCanyonHeading = (z: number): number => Math.atan(findCanyonCenter(z + 0.5) - findCanyonCenter(z - 0.5))

const headingToDirection = (headingRadians: number): Vector3 =>
  vector(Math.sin(headingRadians), 0, Math.cos(headingRadians))

const alongSurface = (direction: Vector3, normal: Vector3): Vector3 =>
  normalize(subtract(direction, scale(normal, dot(direction, normal))))

export const createSurfer = (surface: CloudSurface, z: number): SurferState => {
  const x = findCanyonCenter(z)
  const headingRadians = findCanyonHeading(z)
  return {
    position: vector(x, surface.heightAt(x, z), z),
    velocity: scale(headingToDirection(headingRadians), 30),
    headingRadians,
    lean: 0,
    slip: 0,
    isAirborne: false,
    airSeconds: 0,
    spinRadians: 0,
    spinSpeed: 0,
    flipRadians: 0,
    flipSpeed: 0,
    stunnedSeconds: 0,
    secondsSinceGround: 0,
    secondsSinceJumpPress: Infinity,
    hasFallen: false,
  }
}

const turnHeading = (surfer: SurferState, steer: number, seconds: number): number => {
  const canyonHeading = findCanyonHeading(surfer.position.z)
  const offset = surfer.headingRadians - canyonHeading
  const isSteering = Math.abs(steer) > 0.05
  const turnedOffset = isSteering ? offset + steer * TURN_RATE * seconds : approach(offset, 0, RETURN_RATE, seconds)

  // Past the top of the wall the board can only point back toward the canyon
  const offsetFromCenter = surfer.position.x - findCanyonCenter(surfer.position.z)
  const widestOutwardTurn = lerp(WIDEST_TURN, -0.4, smoothstep(44, 64, Math.abs(offsetFromCenter)))
  const isRightOfCenter = offsetFromCenter > 0
  const allowedOffset = isRightOfCenter
    ? clamp(turnedOffset, -WIDEST_TURN, widestOutwardTurn)
    : clamp(turnedOffset, -widestOutwardTurn, WIDEST_TURN)
  return canyonHeading + approach(offset, allowedOffset, 30, seconds)
}

// The wind at the surfer's back pulls the speed toward cruise from both sides
const computeCruiseAcceleration = (speed: number, cruiseSpeed: number): number =>
  speed < cruiseSpeed ? THRUST * (1 - speed / cruiseSpeed) : (cruiseSpeed - speed) * DRAG_ABOVE_CRUISE

// True when the surface ahead drops faster than the surfer would. Diving presses the board down and
// holds it to the cloud over crests that would throw it otherwise.
const isCrestFallingAway = (position: Vector3, velocity: Vector3, isDiving: boolean, surface: CloudSurface): boolean => {
  const gravity = GRAVITY * (isDiving ? DIVE_GRAVITY_ON_CLOUD : 1)
  const ahead = add(position, scale(velocity, LAUNCH_LOOKAHEAD_SECONDS))
  const heightAhead = ahead.y - 0.5 * gravity * LAUNCH_LOOKAHEAD_SECONDS ** 2
  return heightAhead - surface.heightAt(ahead.x, ahead.z) > LAUNCH_CLEARANCE
}

// Someone who flies out over the towers is blown back toward the canyon
const computeWindTowardCanyon = (position: Vector3): number => {
  const offsetFromCenter = position.x - findCanyonCenter(position.z)
  return -Math.sign(offsetFromCenter) * 26 * smoothstep(36, 60, Math.abs(offsetFromCenter))
}

interface VelocityOnCloudArgs {
  surfer: SurferState
  headingRadians: number
  normal: Vector3
  isDiving: boolean
  cruiseSpeed: number
  seconds: number
}

const computeVelocityOnCloud = ({
  surfer,
  headingRadians,
  normal,
  isDiving,
  cruiseSpeed,
  seconds,
}: VelocityOnCloudArgs): Vector3 => {
  const speed = findSpeed(surfer)
  const boardDirection = alongSurface(headingToDirection(headingRadians), normal)
  const travelDirection = alongSurface(surfer.velocity, normal)
  const gripShare = 1 - Math.exp(-GRIP_RATE * seconds)
  const grippedDirection = normalize(
    add(scale(travelDirection, 1 - gripShare), scale(boardDirection, gripShare)),
  )

  const speedChange = computeCruiseAcceleration(speed, cruiseSpeed) * seconds
  const gravity = GRAVITY * (isDiving ? DIVE_GRAVITY_ON_CLOUD : 1)
  const pullAlongSlope = vector(
    normal.x * normal.y * gravity * seconds,
    (normal.y * normal.y - 1) * gravity * seconds,
    normal.z * normal.y * gravity * seconds,
  )
  return add(scale(grippedDirection, speed + speedChange), pullAlongSlope)
}

interface AirTurn {
  radians: number
  speed: number
}

// While the key is held the turn runs at full speed. Released, it settles on the nearest whole turn,
// so a trick fails only when the surfer lands with the key still held.
const stepAirTurn = (turn: AirTurn, heldSpeed: number, wholeTurn: number, seconds: number): AirTurn => {
  if (heldSpeed !== 0) {
    const speed = approach(turn.speed, heldSpeed, 12, seconds)
    return { radians: turn.radians + speed * seconds, speed }
  }
  const nearestWhole = Math.round(turn.radians / wholeTurn) * wholeTurn
  return { radians: approach(turn.radians, nearestWhole, SETTLE_RATE, seconds), speed: 0 }
}

const distanceToWholeTurn = (radians: number, wholeTurn: number): number =>
  Math.abs(radians - Math.round(radians / wholeTurn) * wholeTurn)

interface SurferStepArgs {
  surfer: SurferState
  input: SurferInput
  surface: CloudSurface
  cruiseSpeed: number
  seconds: number
}

export interface SurferStep {
  surfer: SurferState
  events: SurferEvent[]
}

export const stepSurfer = ({ surfer, input, surface, cruiseSpeed, seconds }: SurferStepArgs): SurferStep => {
  const events: SurferEvent[] = []
  const isStunned = surfer.stunnedSeconds > 0
  const steer = isStunned ? 0 : input.steer
  const isDiving = input.isDiving && !isStunned
  const next: SurferState = {
    ...surfer,
    lean: approach(surfer.lean, steer, 7, seconds),
    stunnedSeconds: Math.max(0, surfer.stunnedSeconds - seconds),
    secondsSinceJumpPress: input.isJumping && !isStunned ? 0 : surfer.secondsSinceJumpPress + seconds,
    secondsSinceGround: surfer.isAirborne ? surfer.secondsSinceGround + seconds : 0,
  }

  // ---------- Steering and forces ----------
  if (surfer.isAirborne) {
    const gravity = GRAVITY * (isDiving ? DIVE_GRAVITY_IN_AIR : 1)
    const windPush = Math.max(0, computeCruiseAcceleration(findSpeed(surfer), cruiseSpeed))
    next.velocity = add(surfer.velocity, vector((steer * 7 + computeWindTowardCanyon(surfer.position)) * seconds, -gravity * seconds, windPush * seconds))
    next.airSeconds = surfer.airSeconds + seconds
    next.slip = approach(surfer.slip, 0, 8, seconds)
    next.headingRadians = approach(
      surfer.headingRadians, Math.atan2(next.velocity.x, next.velocity.z), 3, seconds,
    )

    const spin = stepAirTurn(
      { radians: surfer.spinRadians, speed: surfer.spinSpeed }, steer * SPIN_SPEED, HALF_TURN, seconds,
    )
    const flip = stepAirTurn(
      { radians: surfer.flipRadians, speed: surfer.flipSpeed },
      input.isFlipping && !isStunned ? FLIP_SPEED : 0,
      FULL_TURN,
      seconds,
    )
    next.spinRadians = spin.radians
    next.spinSpeed = spin.speed
    next.flipRadians = flip.radians
    next.flipSpeed = flip.speed
  } else {
    const normal = surface.normalAt(surfer.position.x, surfer.position.z)
    next.headingRadians = turnHeading(surfer, steer, seconds)
    next.velocity = computeVelocityOnCloud({
      surfer, headingRadians: next.headingRadians, normal, isDiving, cruiseSpeed, seconds,
    })
    const travelHeading = Math.atan2(next.velocity.x, next.velocity.z)
    next.slip = approach(surfer.slip, next.headingRadians - travelHeading, 10, seconds)
    // The body unwinds from a landed half spin back to riding forward
    next.spinRadians = approach(surfer.spinRadians, 0, 6, seconds)
    next.flipRadians = approach(surfer.flipRadians, 0, 9, seconds)
  }

  // ---------- Jump ----------
  const hasGroundToPushFrom = next.secondsSinceGround < JUMP_AFTER_LAUNCH_SECONDS
  const wantsJump = next.secondsSinceJumpPress < JUMP_PRESS_MEMORY_SECONDS
  if (hasGroundToPushFrom && wantsJump) {
    next.velocity = vector(next.velocity.x, Math.max(next.velocity.y, 0) * 0.85 + JUMP_SPEED, next.velocity.z)
    next.secondsSinceJumpPress = Infinity
    next.secondsSinceGround = Infinity
    if (!surfer.isAirborne) next.airSeconds = 0
    next.isAirborne = true
    events.push({ type: SURFER_EVENTS.launched, isJump: true })
  }

  // ---------- Move, then meet the cloud ----------
  next.position = add(surfer.position, scale(next.velocity, seconds))
  const { x, z } = next.position
  const surfaceHeight = surface.heightAt(x, z)
  const clearance = next.position.y - surfaceHeight
  const isOverSolidCloud = surface.isSolidAt(x, z)
  const canCarry = isOverSolidCloud && !next.hasFallen && clearance > -EDGE_FORGIVENESS_DEPTH

  if (canCarry && clearance <= 0) {
    const normal = surface.normalAt(x, z)
    const speedIntoCloud = Math.max(0, -dot(next.velocity, normal))
    const slidingVelocity = add(next.velocity, scale(normal, speedIntoCloud))
    // On the cloud the surface only redirects the board. After a fall it also absorbs part of the hit.
    const speedLost = next.isAirborne ? speedIntoCloud * (1 - LANDING_SPEED_KEPT) : 0
    const speed = Math.max(0, length(next.velocity) - speedLost)
    next.velocity = scale(normalize(slidingVelocity), speed)
    next.position = vector(x, surfaceHeight, z)

    if (next.isAirborne) {
      const isSpinClean = distanceToWholeTurn(next.spinRadians, HALF_TURN) < SPIN_TOLERANCE
      const isFlipClean = distanceToWholeTurn(next.flipRadians, FULL_TURN) < FLIP_TOLERANCE
      if (isSpinClean && isFlipClean) {
        events.push({
          type: SURFER_EVENTS.landed,
          airSeconds: next.airSeconds,
          halfSpins: Math.abs(Math.round(next.spinRadians / HALF_TURN)),
          flips: Math.abs(Math.round(next.flipRadians / FULL_TURN)),
          impactSpeed: speedIntoCloud,
        })
      } else {
        next.velocity = scale(next.velocity, CRASH_SPEED_KEPT)
        next.stunnedSeconds = STUN_SECONDS
        events.push({ type: SURFER_EVENTS.crashed, airSeconds: next.airSeconds })
      }
      next.isAirborne = false
      next.airSeconds = 0
      next.spinRadians -= Math.round(next.spinRadians / FULL_TURN) * FULL_TURN
      next.flipRadians -= Math.round(next.flipRadians / FULL_TURN) * FULL_TURN
      next.spinSpeed = 0
      next.flipSpeed = 0
    }
  } else if (!next.isAirborne) {
    const isStillTouching = canCarry && !isCrestFallingAway(next.position, next.velocity, isDiving, surface)
    if (isStillTouching) {
      next.position = vector(x, surfaceHeight, z)
    } else {
      next.isAirborne = true
      next.airSeconds = 0
      events.push({ type: SURFER_EVENTS.launched, isJump: false })
    }
  }

  const isDeepBelowClouds = clearance < -FALLEN_DEPTH
  if (isDeepBelowClouds && !next.hasFallen) {
    next.hasFallen = true
    events.push({ type: SURFER_EVENTS.fell })
  }
  return { surfer: next, events }
}
