import { smoothstep } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { vector } from '../math/vector.ts'
import { findCanyonCenter } from './cloud-surface.ts'

export interface Bird {
  position: Vector3
  headingRadians: number
  // -1 wings down, 1 wings up
  flap: number
}

const FLOCK_SIZE = 7
const METRES_BETWEEN_VISITS = 1300
const VISIT_LENGTH = 620
const FIRST_VISIT_AT = 260

// A V of geese that slides in from the side, flies along for a while and leaves again
export const findBirds = (surfer: Vector3, time: number): Bird[] => {
  const metresIntoVisit = (surfer.z - FIRST_VISIT_AT) % METRES_BETWEEN_VISITS
  const isVisiting = surfer.z > FIRST_VISIT_AT && metresIntoVisit < VISIT_LENGTH
  if (!isVisiting) return []

  const visitIndex = Math.floor((surfer.z - FIRST_VISIT_AT) / METRES_BETWEEN_VISITS)
  const side = visitIndex % 2 === 0 ? 1 : -1
  const away = 1 - smoothstep(0, 170, metresIntoVisit) + smoothstep(VISIT_LENGTH - 190, VISIT_LENGTH, metresIntoVisit)
  const leaderZ = surfer.z + 34 + away * 40
  const headingRadians = Math.atan(findCanyonCenter(leaderZ + 1) - findCanyonCenter(leaderZ))
  return Array.from({ length: FLOCK_SIZE }, (_, index) => {
    const rank = Math.ceil(index / 2)
    const wing = index % 2 === 0 ? 1 : -1
    const z = leaderZ - rank * 2.6
    return {
      position: vector(
        findCanyonCenter(z) + side * (9 + away * 75) + wing * rank * 2.3,
        15 + away * 26 + Math.sin(time * 0.9 + index) * 0.5 - rank * 0.2,
        z,
      ),
      headingRadians: headingRadians - side * away * 0.5,
      flap: Math.sin(time * 6.5 - rank * 0.7),
    }
  })
}
