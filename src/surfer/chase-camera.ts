import { createCameraBasis } from '../math/matrix.ts'
import { approach, clamp, lerp, smoothstep } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { add, vector } from '../math/vector.ts'
import type { Camera } from '../render/renderer.ts'
import type { CloudSurface } from '../world/cloud-surface.ts'
import type { SurferState } from './surfer.ts'
import { findSpeed } from './surfer.ts'

const DISTANCE_BEHIND = 8.8
const HEIGHT_ABOVE = 3.5
const LOWEST_CLEARANCE = 2.3
const SLOW_SPEED = 28
const FAST_SPEED = 66

export interface ChaseCamera {
  // sideShift moves the surfer that many metres to the right of the picture's middle
  follow: (surfer: SurferState, surface: CloudSurface, seconds: number, sideShift?: number) => Camera
  // Stays where it is and turns after the surfer: used while they drop through a hole
  watchFall: (surfer: SurferState, camera: Camera) => Camera
  shake: (strength: number) => void
}

// The camera keeps an exact distance and is late only in angle and height. A camera late in position
// would fall further behind the faster the surfer goes.
export const createChaseCamera = (surfer: SurferState): ChaseCamera => {
  let yaw = surfer.headingRadians
  let followedHeight = surfer.position.y
  let roll = 0
  let speedShare = 0
  let airShare = 0
  let shakeStrength = 0
  let shakeTime = 0

  return {
    shake: (strength) => {
      shakeStrength = Math.max(shakeStrength, strength)
    },

    watchFall: ({ position }, camera) => ({
      ...camera,
      basis: createCameraBasis(camera.eye, add(position, vector(0, 1, 0)), 0),
    }),

    follow: (currentSurfer, surface, seconds, sideShift = 0) => {
      const { position, velocity, lean, isAirborne } = currentSurfer
      const travelYaw = Math.atan2(velocity.x, velocity.z)
      yaw = approach(yaw, travelYaw * 0.82, 3.4, seconds)
      followedHeight = approach(followedHeight, position.y, isAirborne ? 5 : 11, seconds)
      followedHeight = clamp(followedHeight, position.y - 4, position.y + 2.5)
      roll = approach(roll, isAirborne ? lean * 0.05 : lean * 0.2, 4, seconds)
      speedShare = approach(speedShare, smoothstep(SLOW_SPEED, FAST_SPEED, findSpeed(currentSurfer)), 2.5, seconds)
      airShare = approach(airShare, isAirborne ? 1 : 0, 2.2, seconds)
      shakeStrength = approach(shakeStrength, 0, 5, seconds)
      shakeTime += seconds

      const forward = vector(Math.sin(yaw), 0, Math.cos(yaw))
      const right = vector(forward.z, 0, -forward.x)
      const distanceBehind = DISTANCE_BEHIND + airShare * 2.2 - speedShare * 0.9
      const eyeShift = lean * 0.7 + sideShift
      const eye: Vector3 = {
        x: position.x - forward.x * distanceBehind - right.x * eyeShift,
        y: followedHeight + HEIGHT_ABOVE + airShare * 0.5,
        z: position.z - forward.z * distanceBehind - right.z * eyeShift,
      }
      eye.y = Math.max(eye.y, surface.heightAt(eye.x, eye.z) + LOWEST_CLEARANCE)
      const shakeOffset = vector(
        Math.sin(shakeTime * 61) * shakeStrength * 0.35,
        Math.sin(shakeTime * 47 + 1) * shakeStrength * 0.4,
        0,
      )
      const lookAhead = 9
      const target: Vector3 = {
        x: position.x + forward.x * lookAhead - right.x * sideShift,
        y: lerp(followedHeight + 1.9, position.y + 1.1, 0.5 + airShare * 0.3),
        z: position.z + forward.z * lookAhead - right.z * sideShift,
      }
      const shakenEye = add(eye, shakeOffset)
      return {
        eye: shakenEye,
        basis: createCameraBasis(shakenEye, target, -roll),
        tangentOfHalfFov: lerp(0.58, 0.82, speedShare),
      }
    },
  }
}
