import type { Vector3 } from '../math/vector.ts'
import { add, scale, vector } from '../math/vector.ts'

export interface Particle {
  position: Vector3
  velocity: Vector3
  age: number
  lifetime: number
  startSize: number
  endSize: number
  opacity: number
  // 0 is cloud lit by the sun, 1 shines on its own
  glow: number
  // How many seconds of its own travel the particle is smeared over
  smearSeconds: number
  dragPerSecond: number
  gravity: number
  seed: number
}

export const PARTICLE_LIMIT = 2400

export interface ParticleSystem {
  alive: readonly Particle[]
  emit: (particle: Omit<Particle, 'age' | 'seed'>) => void
  step: (seconds: number) => void
  clear: () => void
}

export const createParticleSystem = (): ParticleSystem => {
  const alive: Particle[] = []
  return {
    alive,
    emit: (particle) => {
      if (alive.length < PARTICLE_LIMIT) alive.push({ ...particle, age: 0, seed: Math.random() })
    },
    step: (seconds) => {
      for (let index = alive.length - 1; index >= 0; index--) {
        const particle = alive[index]
        particle.age += seconds
        if (particle.age >= particle.lifetime) {
          // Order does not matter, so the last particle fills the gap
          alive[index] = alive[alive.length - 1]
          alive.pop()
          continue
        }
        const slowed = scale(particle.velocity, Math.exp(-particle.dragPerSecond * seconds))
        particle.velocity = add(slowed, vector(0, -particle.gravity * seconds, 0))
        particle.position = add(particle.position, scale(particle.velocity, seconds))
      }
    },
    clear: () => {
      alive.length = 0
    },
  }
}
