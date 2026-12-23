// The shape of the sea of clouds. The physics rides this function and the renderer bakes the same
// function into a texture, so the board always touches the cloud you see.
//
// A canyon winds along z. Its floor rolls in swells: riding down one gains speed, its crest launches.
// Its sides rise into walls to climb, and beyond them stand cumulus towers nobody rides.
// A hole is an ellipse with no cloud in it: the surfer falls through unless they jump.
import { billowNoise } from '../math/noise.ts'
import { smoothstep } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { normalize } from '../math/vector.ts'

export interface CloudHole {
  z: number
  halfLength: number
  offsetFromCenter: number
  halfWidth: number
}

export interface CloudColumn {
  height: number
  // 1 where cloud is solid, 0 in the middle of a hole
  support: number
  // How far the drawn billows may stand away from the ridden height, in metres
  billowDepth: number
}

export interface CloudSurface {
  heightAt: (x: number, z: number) => number
  isSolidAt: (x: number, z: number) => boolean
  normalAt: (x: number, z: number) => Vector3
  columnAt: (x: number, z: number) => CloudColumn
}

export const CANYON_HALF_WIDTH = 24
const WALL_WIDTH = 36
const WALL_HEIGHT = 27
const TOWERS_START = 66
const TOWERS_FULL = 170
const TOWER_HEIGHT = 74
const LIP_HEIGHT = 4.2
const LIP_LENGTH = 9
const NORMAL_SAMPLE_DISTANCE = 0.35

export const findCanyonCenter = (z: number): number => 46 * Math.sin(z * 0.0043) + 20 * Math.sin(z * 0.0109)

const computeSwellHeight = (x: number, z: number): number => {
  // The run opens on a calm slope so the first seconds are easy
  const calmStart = smoothstep(20, 260, z)
  const swellSize = 4.8 + 1.7 * Math.sin(z * 0.0021 + 0.6)
  const phase = z * 0.0545 + 1.4 * Math.sin(z * 0.0067) + x * 0.011
  // The second term sharpens the crests and flattens the troughs, so a crest throws the surfer
  const mainSwell = Math.sin(phase) - 0.13 * Math.cos(phase * 2)
  const crossSwell = Math.sin(z * 0.083 - x * 0.061) * 0.7
  return (mainSwell * swellSize + crossSwell) * calmStart
}

const computeWallHeight = (distanceFromCenter: number): number => {
  const climb = smoothstep(CANYON_HALF_WIDTH, CANYON_HALF_WIDTH + WALL_WIDTH, distanceFromCenter) * WALL_HEIGHT
  // The top keeps rising, so gravity returns anyone who climbs out of the canyon
  return climb + Math.max(0, distanceFromCenter - CANYON_HALF_WIDTH - WALL_WIDTH) * 0.3
}

const computeTowerHeight = (x: number, z: number, distanceFromCenter: number): number => {
  const towerShare = smoothstep(TOWERS_START, TOWERS_FULL, distanceFromCenter)
  if (towerShare === 0) return 0
  const billow = billowNoise(x * 0.0085, z * 0.0085, 4)
  return towerShare * Math.max(0, billow - 0.42) * TOWER_HEIGHT * 2
}

export const createCloudSurface = (findHolesNear: (z: number) => readonly CloudHole[]): CloudSurface => {
  const columnAt = (x: number, z: number): CloudColumn => {
    const offsetFromCenter = x - findCanyonCenter(z)
    const distanceFromCenter = Math.abs(offsetFromCenter)
    let height =
      computeSwellHeight(x, z) + computeWallHeight(distanceFromCenter) + computeTowerHeight(x, z, distanceFromCenter)
    let support = 1

    for (const hole of findHolesNear(z)) {
      const alongHole = z - hole.z
      const acrossHole = offsetFromCenter - hole.offsetFromCenter
      const distanceInHoleRadii = Math.hypot(alongHole / hole.halfLength, acrossHole / hole.halfWidth)
      support = Math.min(support, smoothstep(0.8, 1.12, distanceInHoleRadii))

      const distanceToLip = (alongHole + hole.halfLength + 1) / LIP_LENGTH
      const lipShareAcross = smoothstep(1.5, 0.7, acrossHole === 0 ? 0 : Math.abs(acrossHole) / hole.halfWidth)
      height += LIP_HEIGHT * Math.exp(-distanceToLip * distanceToLip) * lipShareAcross
    }

    const billowDepth =
      2.6 +
      6 * smoothstep(CANYON_HALF_WIDTH, CANYON_HALF_WIDTH + WALL_WIDTH, distanceFromCenter) +
      17 * smoothstep(TOWERS_START, TOWERS_FULL, distanceFromCenter)
    return { height, support, billowDepth }
  }

  const heightAt = (x: number, z: number): number => columnAt(x, z).height

  return {
    columnAt,
    heightAt,
    isSolidAt: (x, z) => columnAt(x, z).support > 0.5,
    normalAt: (x, z) => {
      const slopeAcross = heightAt(x + NORMAL_SAMPLE_DISTANCE, z) - heightAt(x - NORMAL_SAMPLE_DISTANCE, z)
      const slopeAlong = heightAt(x, z + NORMAL_SAMPLE_DISTANCE) - heightAt(x, z - NORMAL_SAMPLE_DISTANCE)
      return normalize({ x: -slopeAcross, y: 2 * NORMAL_SAMPLE_DISTANCE, z: -slopeAlong })
    },
  }
}
