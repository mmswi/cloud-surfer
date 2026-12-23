// Where every joint of the body is, in board space: x right, y up from the deck, z toward the nose.
// The rider stands sideways like a surfer, front foot near the nose, chest turned to the right.
import { clamp } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { add, dot, length, mix, normalize, scale, subtract, vector } from '../math/vector.ts'

export interface PoseDrivers {
  lean: number
  crouch: number
  airShare: number
  grabShare: number
  tumbleShare: number
  time: number
}

export interface SurferPose {
  hip: Vector3
  chest: Vector3
  head: Vector3
  frontFoot: Vector3
  frontKnee: Vector3
  backFoot: Vector3
  backKnee: Vector3
  frontShoulder: Vector3
  frontElbow: Vector3
  frontHand: Vector3
  backShoulder: Vector3
  backElbow: Vector3
  backHand: Vector3
}

const LEG_HALF = 0.43
const ARM_HALF = 0.3

// Two bones of equal length between a root and a tip. The joint bends toward the hint.
const placeBentJoint = (root: Vector3, tip: Vector3, boneLength: number, bendToward: Vector3): Vector3 => {
  const reach = subtract(tip, root)
  const reachLength = clamp(length(reach), 0.01, boneLength * 1.99)
  const axis = normalize(reach)
  const bend = normalize(subtract(bendToward, scale(axis, dot(bendToward, axis))))
  const bendDistance = Math.sqrt(boneLength * boneLength - (reachLength * reachLength) / 4)
  return add(add(root, scale(axis, reachLength / 2)), scale(bend, bendDistance))
}

export const computeSurferPose = (drivers: PoseDrivers): SurferPose => {
  const { lean, crouch, airShare, grabShare, tumbleShare, time } = drivers
  const breathing = Math.sin(time * 2.1) * 0.012
  const flail = tumbleShare * Math.sin(time * 23) * 0.35

  const frontFoot = vector(0.02, 0.09, 0.4)
  const backFoot = vector(-0.02, 0.09, -0.42)
  const hip = vector(lean * 0.2 - 0.06 - crouch * 0.1, 0.84 - crouch * 0.34 + breathing, -0.06 - crouch * 0.06)
  const chest = add(
    hip,
    vector(lean * 0.12 + 0.05 + crouch * 0.12, 0.44 - crouch * 0.1, 0.07 + crouch * 0.17),
  )
  const head = add(chest, vector(0.03 - lean * 0.05 + crouch * 0.05, 0.33, 0.06 + crouch * 0.07))

  const shoulderLine = normalize(vector(-0.45, lean * -0.18, 0.9))
  const frontShoulder = add(chest, add(scale(shoulderLine, 0.19), vector(0, 0.1, 0)))
  const backShoulder = add(chest, add(scale(shoulderLine, -0.19), vector(0, 0.1, 0)))

  const balance = Math.sin(time * 3.3) * 0.03
  const frontHandRiding = add(frontShoulder, vector(-0.24 + lean * 0.1, -0.12 - lean * 0.22 + balance, 0.42))
  const backHandRiding = add(backShoulder, vector(0.14 + lean * 0.22, 0.02 + lean * 0.24 - balance, -0.44))
  const frontHandFlying = add(frontShoulder, vector(-0.28, 0.3 + balance, 0.34))
  const backHandFlying = add(backShoulder, vector(0.28, 0.32 - balance, -0.32))
  const frontHandTucked = add(frontShoulder, vector(-0.05, -0.32, -0.34))
  const backHandTucked = add(backShoulder, vector(0.16, -0.3, -0.36))
  const boardEdge = vector(0.24, 0.1, 0.06)

  const divingArms = clamp(crouch * 1.3 - 0.35, 0, 1) * (1 - airShare)
  const frontHand = add(
    mix(mix(mix(frontHandRiding, frontHandTucked, divingArms), frontHandFlying, airShare), boardEdge, grabShare),
    vector(flail, Math.abs(flail), 0),
  )
  const backHand = add(
    mix(mix(backHandRiding, backHandTucked, divingArms), backHandFlying, airShare),
    vector(-flail, Math.abs(flail), flail),
  )

  const kneeDirection = vector(0.9, 0.25, 0.15)
  return {
    hip,
    chest,
    head,
    frontFoot,
    frontKnee: placeBentJoint(add(hip, vector(0, 0, 0.08)), frontFoot, LEG_HALF, kneeDirection),
    backFoot,
    backKnee: placeBentJoint(add(hip, vector(0, 0, -0.08)), backFoot, LEG_HALF, kneeDirection),
    frontShoulder,
    frontElbow: placeBentJoint(frontShoulder, frontHand, ARM_HALF, vector(-0.3, -1, 0.1)),
    frontHand,
    backShoulder,
    backElbow: placeBentJoint(backShoulder, backHand, ARM_HALF, vector(0.2, -1, -0.2)),
    backHand,
  }
}
