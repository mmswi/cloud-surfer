import { clamp } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { normalize, vector } from '../math/vector.ts'
import { findCanyonCenter } from './cloud-surface.ts'
import type { Whale } from './course.ts'

const LEAP_STARTS_AHEAD = 230
const LEAP_ENDS_AHEAD = -25
const LEAP_HALF_WIDTH = 62
const LEAP_HEIGHT = 50
const DEPTH_BEFORE_LEAP = 16

export interface WhaleLeap {
  whale: Whale
  position: Vector3
  forward: Vector3
  // 0 as it leaves the clouds on one side, 1 as it dives in on the other
  share: number
}

// The leap follows the surfer's approach, not the clock, so everyone sees it at its best whatever
// their speed.
export const findWhaleLeap = (whale: Whale, surferZ: number): WhaleLeap | null => {
  const share = (LEAP_STARTS_AHEAD - (whale.z - surferZ)) / (LEAP_STARTS_AHEAD - LEAP_ENDS_AHEAD)
  if (share <= 0 || share >= 1) return null
  const across = clamp(share, 0, 1) * 2 - 1
  return {
    whale,
    share,
    position: vector(
      findCanyonCenter(whale.z) + whale.side * across * LEAP_HALF_WIDTH,
      LEAP_HEIGHT * (1 - across * across) + 20 - DEPTH_BEFORE_LEAP,
      whale.z,
    ),
    forward: normalize(vector(whale.side * LEAP_HALF_WIDTH, -2 * across * LEAP_HEIGHT, -14)),
  }
}
