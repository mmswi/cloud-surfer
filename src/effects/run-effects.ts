import type { RunEvent } from '../game/run.ts'
import { RUN_EVENTS } from '../game/run.ts'
import type { Vector3 } from '../math/vector.ts'
import { add, scale, vector } from '../math/vector.ts'
import type { SurferState } from '../surfer/surfer.ts'
import type { Light } from '../world/course.ts'
import type { WhaleLeap } from '../world/whale.ts'
import type { Particle, ParticleSystem } from './particles.ts'

const STILL = vector(0, 0, 0)

const createStandingGlow = (position: Vector3, size: number, opacity: number, seed: number): Particle => ({
  position,
  velocity: STILL,
  // Half way through its life a particle is fully faded in, so a light that never ages stays there
  age: 0.5,
  lifetime: 1,
  startSize: size,
  endSize: size,
  opacity: opacity * 2,
  glow: 1,
  smearSeconds: 0,
  dragPerSecond: 0,
  gravity: 0,
  seed,
})

// Uncollected lights reuse the particle shader: a small bright core inside a wide faint glow
export const toLightParticles = (lights: readonly Light[], spentIds: ReadonlySet<string>, time: number): Particle[] =>
  lights
    .filter((light) => !spentIds.has(light.id))
    .flatMap(({ position }) => {
      const pulse = Math.sin(time * 4 + position.z * 0.2)
      const floating = add(position, vector(0, pulse * 0.15, 0))
      return [
        createStandingGlow(floating, 1.5 + pulse * 0.15, 0.16, 0),
        createStandingGlow(floating, 0.42, 0.9, 0),
      ]
    })

const burst = (particles: ParticleSystem, position: Vector3, carriedBy: Vector3, count: number, force: number): void => {
  for (let spark = 0; spark < count; spark++) {
    const direction = vector(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5)
    particles.emit({
      position,
      velocity: add(scale(carriedBy, 0.8), scale(direction, force * (0.4 + Math.random()))),
      lifetime: 0.3 + Math.random() * 0.5,
      startSize: 0.13,
      endSize: 0.02,
      opacity: 1,
      glow: 1,
      smearSeconds: 0.02,
      dragPerSecond: 2,
      gravity: 5,
    })
  }
}

const WHALE_SPLASH_PUFFS = 90

// The clouds burst open where the whale comes out and where it dives back in
export const splashWhale = (particles: ParticleSystem, leap: WhaleLeap): void => {
  for (let puff = 0; puff < WHALE_SPLASH_PUFFS; puff++) {
    const angle = Math.random() * Math.PI * 2
    const outwardSpeed = 4 + Math.random() * 15
    particles.emit({
      position: add(leap.position, vector(Math.cos(angle) * 5, Math.random() * 4, Math.sin(angle) * 5)),
      velocity: vector(Math.cos(angle) * outwardSpeed, 9 + Math.random() * 24, Math.sin(angle) * outwardSpeed),
      lifetime: 1.1 + Math.random() * 1.4,
      startSize: 1.4,
      endSize: 5 + Math.random() * 6,
      opacity: 0.6,
      glow: 0,
      smearSeconds: 0.03,
      dragPerSecond: 1.1,
      gravity: 13,
    })
  }
}

export const showRunEvents = (particles: ParticleSystem, events: readonly RunEvent[], surfer: SurferState): void => {
  for (const event of events) {
    if (event.type === RUN_EVENTS.lightCollected) burst(particles, event.position, surfer.velocity, 9, 13)
    if (event.type === RUN_EVENTS.haloCrossed) burst(particles, event.position, surfer.velocity, 70, 34)
    if (event.type === RUN_EVENTS.balloonBounced) burst(particles, event.position, surfer.velocity, 60, 28)
    if (event.type === RUN_EVENTS.brokeRock) burst(particles, event.position, surfer.velocity, 110, 46)
    if (event.type === RUN_EVENTS.flowStarted) burst(particles, surfer.position, surfer.velocity, 90, 30)
  }
}
