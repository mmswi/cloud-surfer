// What lies ahead: the course is cut into chunks, and each chunk is one small situation (a hole to
// jump, rocks to weave through, a trail up the wall). A chunk depends only on the seed and its number,
// so it can be built when it comes into view and forgotten once passed.
import { createRandom, randomBetween } from '../math/random.ts'
import { clamp, lerp } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import type { CloudHole } from './cloud-surface.ts'
import { CANYON_HALF_WIDTH, findCanyonCenter } from './cloud-surface.ts'

export interface Spire {
  id: string
  position: Vector3
  radius: number
  height: number
  shape: number
}

export interface Light {
  id: string
  position: Vector3
}

export interface Halo {
  id: string
  position: Vector3
  headingRadians: number
}

// Half sunk in the cloud: only the round top shows, and it throws whoever hits it
export interface Balloon {
  id: string
  position: Vector3
  radius: number
  colorSeed: number
}

export interface Whale {
  id: string
  z: number
  // 1 leaps from left to right, -1 from right to left
  side: number
}

export interface CourseStretch {
  holes: CloudHole[]
  spires: Spire[]
  lights: Light[]
  halos: Halo[]
  balloons: Balloon[]
  whales: Whale[]
}

export interface Course {
  findStretch: (fromZ: number, toZ: number) => CourseStretch
  findHolesNear: (z: number) => readonly CloudHole[]
}

const CHUNK_LENGTH = 230
const FIRST_DANGEROUS_CHUNK = 2
const HARDEST_AT_Z = 14_000
const CREST_SEARCH_LENGTH = 130
const CREST_SEARCH_STEP = 2
const CHUNKS_KEPT = 24
const LIGHT_HEIGHT = 1.2
// Longer than a crest alone throws the surfer at cruise speed, shorter than a jump off the edge
const SHORTEST_HOLE_HALF = 23
const LONGEST_HOLE_HALF = 28
const CHUNKS_BETWEEN_WHALES = 6
const FIRST_WHALE_CHUNK = 4

const SITUATIONS = {
  trail: 'trail',
  hole: 'hole',
  spires: 'spires',
  gate: 'gate',
  wallRide: 'wallRide',
  balloons: 'balloons',
} as const
type Situation = (typeof SITUATIONS)[keyof typeof SITUATIONS]

const createEmptyStretch = (): CourseStretch => ({
  holes: [], spires: [], lights: [], halos: [], balloons: [], whales: [],
})

const chooseSituation = (random: () => number, difficulty: number): Situation => {
  const weights: Record<Situation, number> = {
    trail: lerp(3, 0.6, difficulty),
    hole: lerp(2, 3.2, difficulty),
    spires: lerp(2, 4.4, difficulty),
    gate: lerp(1, 1.8, difficulty),
    wallRide: 1.6,
    balloons: 1.7,
  }
  const situations = Object.keys(weights) as Situation[]
  const totalWeight = situations.reduce((sum, situation) => sum + weights[situation], 0)
  let remaining = random() * totalWeight
  return situations.find((situation) => (remaining -= weights[situation]) <= 0) ?? SITUATIONS.trail
}

export const createCourse = (seed: number, heightAt: (x: number, z: number) => number): Course => {
  const chunks = new Map<number, CourseStretch>()

  const findCrestAfter = (startZ: number): number => {
    let crestZ = startZ
    let crestHeight = -Infinity
    for (let z = startZ; z < startZ + CREST_SEARCH_LENGTH; z += CREST_SEARCH_STEP) {
      const height = heightAt(findCanyonCenter(z), z)
      if (height <= crestHeight) continue
      crestHeight = height
      crestZ = z
    }
    return crestZ
  }

  const buildChunk = (chunkIndex: number): CourseStretch => {
    const stretch: CourseStretch = createEmptyStretch()
    if (chunkIndex < 0) return stretch
    const random = createRandom(seed * 7919 + chunkIndex * 104_729)
    const startZ = chunkIndex * CHUNK_LENGTH
    const difficulty = clamp(startZ / HARDEST_AT_Z, 0, 1)

    const addLight = (offset: number, z: number, lift = 0): void => {
      const x = findCanyonCenter(z) + offset
      stretch.lights.push({
        id: `light-${chunkIndex}-${stretch.lights.length}`,
        position: { x, y: heightAt(x, z) + LIGHT_HEIGHT + lift, z },
      })
    }

    const addSpire = (offset: number, z: number, radius: number): void => {
      const x = findCanyonCenter(z) + offset
      stretch.spires.push({
        id: `spire-${chunkIndex}-${stretch.spires.length}`,
        position: { x, y: heightAt(x, z), z },
        radius,
        height: radius * randomBetween(random, 3.4, 5.4),
        shape: random(),
      })
    }

    const addHalo = (offset: number, z: number, lift: number): void => {
      const x = findCanyonCenter(z) + offset
      stretch.halos.push({
        id: `halo-${chunkIndex}-${stretch.halos.length}`,
        position: { x, y: heightAt(x, z) + lift, z },
        headingRadians: Math.atan(findCanyonCenter(z + 1) - findCanyonCenter(z)),
      })
    }

    const addWindingTrail = (fromZ: number, lightCount: number, reach: number): void => {
      const side = random() < 0.5 ? -1 : 1
      const bend = randomBetween(random, 0.028, 0.045)
      for (let index = 0; index < lightCount; index++) {
        const z = fromZ + index * 9
        addLight(side * Math.sin(index * 9 * bend) * reach, z)
      }
    }

    const buildSituation: Record<Situation, () => void> = {
      trail: () => addWindingTrail(startZ + 30, 14, randomBetween(random, 8, 17)),

      hole: () => {
        const halfLength = lerp(SHORTEST_HOLE_HALF, LONGEST_HOLE_HALF, difficulty) + randomBetween(random, 0, 2)
        const hole: CloudHole = {
          z: findCrestAfter(startZ + 20) + halfLength + 2,
          halfLength,
          offsetFromCenter: randomBetween(random, -6, 6),
          halfWidth: randomBetween(random, 15, lerp(17, 21, difficulty)),
        }
        stretch.holes.push(hole)
        // The lights draw the jump: an arc from the lip to the far edge
        const lipHeight = heightAt(findCanyonCenter(hole.z - halfLength), hole.z - halfLength)
        for (let index = 0; index < 7; index++) {
          const share = index / 6
          const z = hole.z + (share * 2 - 1) * (halfLength + 4)
          const arcHeight = lipHeight + lerp(3.6, 2, share) + 17 * share * (1 - share)
          const x = findCanyonCenter(z) + hole.offsetFromCenter
          stretch.lights.push({ id: `light-${chunkIndex}-${index}`, position: { x, y: arcHeight, z } })
        }
        if (random() < 0.45) {
          const x = findCanyonCenter(hole.z) + hole.offsetFromCenter
          stretch.halos.push({
            id: `halo-${chunkIndex}-0`,
            position: { x, y: lipHeight + 7.2, z: hole.z },
            headingRadians: Math.atan(findCanyonCenter(hole.z + 1) - findCanyonCenter(hole.z)),
          })
        }
      },

      spires: () => {
        const rowCount = Math.round(lerp(2, 5, difficulty) + random())
        const rowGap = (CHUNK_LENGTH - 50) / rowCount
        let side = random() < 0.5 ? -1 : 1
        for (let row = 0; row < rowCount; row++) {
          const z = startZ + 30 + row * rowGap
          const offset = side * randomBetween(random, 0, 14)
          addSpire(offset, z, randomBetween(random, 2.2, lerp(3.4, 4.8, difficulty)))
          const hasSecondSpire = random() < difficulty * 0.6
          if (hasSecondSpire) addSpire(offset - side * randomBetween(random, 17, 21), z + randomBetween(random, -4, 4), 2.4)
          // Lights pass on the open side of each rock and show the way through
          for (let index = -1; index <= 1; index++) addLight(offset - side * 9, z + index * 8)
          side = -side
        }
      },

      gate: () => {
        const z = findCrestAfter(startZ + 40) + 6
        const offset = randomBetween(random, -6, 6)
        const halfOpening = lerp(9.5, 6.5, difficulty)
        addSpire(offset - halfOpening - 3, z, 3)
        addSpire(offset + halfOpening + 3, z, 3)
        addHalo(offset, z, 4.4)
        for (let index = 1; index <= 5; index++) addLight(offset, z - index * 9)
      },

      wallRide: () => {
        const side = random() < 0.5 ? -1 : 1
        for (let index = 0; index < 15; index++) {
          const climb = Math.sin((index / 14) * Math.PI)
          addLight(side * lerp(10, CANYON_HALF_WIDTH + 21, climb), startZ + 40 + index * 9.5)
        }
      },

      balloons: () => {
        for (let index = 0; index < 2; index++) {
          const z = startZ + 45 + index * 100
          const offset = randomBetween(random, -11, 11)
          const x = findCanyonCenter(z) + offset
          stretch.balloons.push({
            id: `balloon-${chunkIndex}-${index}`,
            position: { x, y: heightAt(x, z), z },
            radius: randomBetween(random, 3.6, 4.6),
            colorSeed: random(),
          })
          // Lights hang where the bounce carries the surfer
          for (let light = 1; light <= 5; light++) {
            const share = light / 6
            addLight(offset * (1 - share * 0.5), z + share * 62, 40 * share * (1 - share))
          }
        }
      },
    }

    const hasWhale = chunkIndex >= FIRST_WHALE_CHUNK && (chunkIndex - FIRST_WHALE_CHUNK) % CHUNKS_BETWEEN_WHALES === 0
    if (hasWhale) {
      const side = random() < 0.5 ? -1 : 1
      stretch.whales.push({ id: `whale-${chunkIndex}`, z: startZ + CHUNK_LENGTH / 2, side })
    }

    const isStillCalm = chunkIndex < FIRST_DANGEROUS_CHUNK
    buildSituation[isStillCalm ? SITUATIONS.trail : chooseSituation(random, difficulty)]()
    return stretch
  }

  const getChunk = (chunkIndex: number): CourseStretch => {
    const knownChunk = chunks.get(chunkIndex)
    if (knownChunk) return knownChunk
    const chunk = buildChunk(chunkIndex)
    chunks.set(chunkIndex, chunk)
    if (chunks.size > CHUNKS_KEPT) chunks.delete(Math.min(...chunks.keys()))
    return chunk
  }

  return {
    findHolesNear: (z) => {
      const chunkIndex = Math.floor(z / CHUNK_LENGTH)
      const here = getChunk(chunkIndex).holes
      const behind = getChunk(chunkIndex - 1).holes
      return behind.length > 0 ? [...behind, ...here] : here
    },

    findStretch: (fromZ, toZ) => {
      const stretch: CourseStretch = createEmptyStretch()
      for (let index = Math.floor(fromZ / CHUNK_LENGTH); index <= Math.floor(toZ / CHUNK_LENGTH); index++) {
        const { holes, spires, lights, halos, balloons, whales } = getChunk(index)
        stretch.holes.push(...holes)
        stretch.spires.push(...spires)
        stretch.lights.push(...lights)
        stretch.halos.push(...halos)
        stretch.balloons.push(...balloons)
        stretch.whales.push(...whales)
      }
      return stretch
    },
  }
}
