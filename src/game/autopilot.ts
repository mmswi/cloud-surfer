// Rides the demo behind the title screen, and proves in the tests that a course can be survived.
import { clamp } from '../math/scalar.ts'
import type { SurferInput } from '../surfer/surfer.ts'
import { findCanyonHeading } from '../surfer/surfer.ts'
import { findCanyonCenter } from '../world/cloud-surface.ts'
import type { Course } from '../world/course.ts'
import type { Run } from './run.ts'

const LOOK_AHEAD = 75
const ROCK_MARGIN = 4.5

export const chooseAutopilotInput = (run: Run, course: Course): SurferInput => {
  const { position, velocity, headingRadians, isAirborne, airSeconds, spinRadians } = run.surfer
  const { holes, spires, lights } = course.findStretch(position.z, position.z + LOOK_AHEAD)
  const offsetFromCenter = position.x - findCanyonCenter(position.z)

  const nextRock = spires
    .filter((spire) => spire.position.z > position.z - 2)
    .sort((left, right) => left.position.z - right.position.z)[0]
  const nextHole = holes.find((hole) => hole.z + hole.halfLength > position.z)
  const nextLight = lights.find((light) => light.position.z > position.z + 14 && !run.spentIds.has(light.id))

  let targetOffset = nextLight ? nextLight.position.x - findCanyonCenter(nextLight.position.z) : 0
  if (nextHole) targetOffset = nextHole.offsetFromCenter
  if (nextRock) {
    const rockOffset = nextRock.position.x - findCanyonCenter(nextRock.position.z)
    const safeDistance = nextRock.radius + ROCK_MARGIN
    const isTargetBlocked = Math.abs(targetOffset - rockOffset) < safeDistance
    if (isTargetBlocked) {
      const passingSide = Math.abs(rockOffset) > 7 ? -Math.sign(rockOffset) : Math.sign(offsetFromCenter - rockOffset) || 1
      targetOffset = rockOffset + passingSide * safeDistance
    }
  }

  const headingError =
    clamp((targetOffset - offsetFromCenter) * 0.035, -0.7, 0.7) - (headingRadians - findCanyonHeading(position.z))
  const metresToLip = nextHole ? nextHole.z - nextHole.halfLength - position.z : Infinity
  const isAtLip = metresToLip < velocity.z * 0.1 && metresToLip > -4
  const isDescending = velocity.y < -2
  const hasRoomToSpin = isAirborne && airSeconds < 0.5 && velocity.y > 5 && Math.abs(spinRadians) < 5
  const steer = isAirborne ? Number(hasRoomToSpin) : clamp(headingError * 5, -1, 1)
  return {
    steer: Math.abs(steer) < 0.12 ? 0 : steer,
    isDiving: !isAirborne && isDescending && metresToLip > 60,
    isFlipping: false,
    isJumping: isAtLip,
  }
}
