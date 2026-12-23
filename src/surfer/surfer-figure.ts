// The visible surfer: turns the physics state into a board direction, a pose and a moving scarf.
import type { CameraBasis } from '../math/matrix.ts'
import { approach, clamp } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { add, cross, dot, length, mix, normalize, scale, subtract, vector } from '../math/vector.ts'
import type { CloudSurface } from '../world/cloud-surface.ts'
import type { SurferPose } from './surfer-pose.ts'
import { computeSurferPose } from './surfer-pose.ts'
import type { SurferEvent, SurferInput, SurferState } from './surfer.ts'
import { SURFER_EVENTS } from './surfer.ts'

export interface SurferFigure {
  position: Vector3
  basis: CameraBasis
  pose: SurferPose
  scarf: Vector3[]
}

export const SURFER_SIZE = 1.3
const SCARF_POINT_COUNT = 14
const SCARF_SEGMENT = 0.13
const CARVE_ROLL = 0.62
const WORLD_UP = vector(0, 1, 0)

const turnToward = (from: Vector3, to: Vector3, radians: number): Vector3 =>
  add(scale(from, Math.cos(radians)), scale(to, Math.sin(radians)))

const levelAgainst = (direction: Vector3, up: Vector3): Vector3 =>
  normalize(subtract(direction, scale(up, dot(direction, up))))

const rotateBySpinFlipAndRoll = (
  ride: { up: Vector3; forward: Vector3 },
  surfer: SurferState,
  boardRoll: number,
): CameraBasis => {
  const right = cross(ride.up, ride.forward)
  const spunForward = turnToward(ride.forward, right, surfer.spinRadians)
  const spunRight = cross(ride.up, spunForward)
  const rolledUp = turnToward(ride.up, spunRight, boardRoll)
  const forward = turnToward(spunForward, rolledUp, surfer.flipRadians)
  const up = turnToward(rolledUp, scale(spunForward, -1), surfer.flipRadians)
  return { right: cross(up, forward), up, forward }
}

export interface SurferFigureUpdate {
  surfer: SurferState
  input: SurferInput
  events: readonly SurferEvent[]
  surface: CloudSurface
  seconds: number
}

export const createSurferFigure = (surfer: SurferState): ((update: SurferFigureUpdate) => SurferFigure) => {
  let time = 0
  let rideUp = WORLD_UP
  let rideForward = normalize(surfer.velocity)
  let crouch = 0.3
  let landingCrouch = 0
  let airShare = 0
  let grabShare = 0
  let tumbleShare = 0
  const scarf = Array.from({ length: SCARF_POINT_COUNT }, (_, index) =>
    add(surfer.position, vector(0, 2, -index * SCARF_SEGMENT)),
  )
  const scarfVelocities = scarf.map(() => vector(0, 0, 0))

  const moveScarf = (neck: Vector3, velocity: Vector3, surface: CloudSurface, seconds: number): void => {
    // The scarf is carried along with the ride and then pushed back by the wind. Simulated in still air
    // instead, one frame of travel would be longer than the whole scarf.
    const carried = scale(velocity, seconds)
    scarf.forEach((point, index) => {
      const share = index / SCARF_POINT_COUNT
      const windAndFlutter = vector(
        velocity.x * -2.1 + Math.sin(time * 13 - index * 0.75) * 40 * share - 26,
        velocity.y * -2.1 + Math.cos(time * 11 - index * 0.6) * 30 * share + 24,
        velocity.z * -2.1,
      )
      scarfVelocities[index] = scale(add(scarfVelocities[index], scale(windAndFlutter, seconds)), Math.exp(-5 * seconds))
      scarf[index] = add(add(point, carried), scale(scarfVelocities[index], seconds))
    })
    scarf[0] = neck
    for (let index = 1; index < SCARF_POINT_COUNT; index++) {
      const link = subtract(scarf[index], scarf[index - 1])
      scarf[index] = add(scarf[index - 1], scale(link, SCARF_SEGMENT / (length(link) || 1)))
      const lowestHeight = surface.heightAt(scarf[index].x, scarf[index].z) + 0.15
      scarf[index].y = Math.max(scarf[index].y, Math.min(lowestHeight, neck.y))
    }
  }

  return ({ surfer: currentSurfer, input, events, surface, seconds }) => {
    const { position, velocity, isAirborne, lean, headingRadians, stunnedSeconds } = currentSurfer
    time += seconds

    for (const event of events) {
      if (event.type === SURFER_EVENTS.landed) landingCrouch = clamp(event.impactSpeed / 14, 0.15, 0.8)
      if (event.type === SURFER_EVENTS.launched && event.isJump) landingCrouch = -0.35
    }
    const isTurningInAir = Math.abs(currentSurfer.flipSpeed) + Math.abs(currentSurfer.spinSpeed) > 1
    landingCrouch = approach(landingCrouch, 0, 5, seconds)
    crouch = approach(crouch, input.isDiving ? 0.95 : isTurningInAir ? 0.75 : 0.32 + Math.abs(lean) * 0.22, 9, seconds)
    airShare = approach(airShare, isAirborne ? 1 : 0, 9, seconds)
    grabShare = approach(grabShare, isAirborne && isTurningInAir ? 1 : 0, 11, seconds)
    tumbleShare = approach(tumbleShare, stunnedSeconds > 0 ? 1 : 0, 12, seconds)

    const targetUp = isAirborne ? WORLD_UP : surface.normalAt(position.x, position.z)
    rideUp = normalize(mix(rideUp, targetUp, 1 - Math.exp(-(isAirborne ? 3 : 14) * seconds)))
    const boardDirection = isAirborne
      ? normalize(add(velocity, vector(0, Math.abs(velocity.y) * 0.4, 0)))
      : vector(Math.sin(headingRadians), 0, Math.cos(headingRadians))
    rideForward = levelAgainst(mix(rideForward, boardDirection, 1 - Math.exp(-12 * seconds)), rideUp)

    const wobble = tumbleShare * Math.sin(time * 19) * 0.5
    const boardRoll = lean * CARVE_ROLL * (1 - airShare * 0.6) + wobble
    const basis = rotateBySpinFlipAndRoll({ up: rideUp, forward: rideForward }, currentSurfer, boardRoll)
    const pose = computeSurferPose({
      lean: lean * (1 - airShare * 0.7),
      crouch: clamp(crouch + landingCrouch, 0, 1.15),
      airShare,
      grabShare,
      tumbleShare,
      time,
    })

    const neck = add(pose.chest, vector(0, 0.2, -0.02))
    const neckInWorld = add(
      add(position, scale(basis.right, neck.x * SURFER_SIZE)),
      add(scale(basis.up, neck.y * SURFER_SIZE), scale(basis.forward, neck.z * SURFER_SIZE)),
    )
    moveScarf(neckInWorld, velocity, surface, seconds)
    return { position, basis, pose, scarf }
  }
}
