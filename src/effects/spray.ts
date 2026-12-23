import { clamp } from '../math/scalar.ts'
import type { Vector3 } from '../math/vector.ts'
import { add, scale, vector } from '../math/vector.ts'
import type { SurferFigure } from '../surfer/surfer-figure.ts'
import type { SurferEvent, SurferState } from '../surfer/surfer.ts'
import { findSpeed, SURFER_EVENTS } from '../surfer/surfer.ts'
import type { ParticleSystem } from './particles.ts'

const PLUMES_PER_SECOND = 620
const SPARKS_PER_PLUME = 0.55
const TAIL_PUFFS_PER_SECOND = 40
const WISPS_PER_SECOND = 26
const FLOW_SPARKS_PER_SECOND = 190

const spread = (width: number): number => (Math.random() - 0.5) * width

interface SprayUpdate {
  surfer: SurferState
  figure: SurferFigure
  events: readonly SurferEvent[]
  hasFlow: boolean
  seconds: number
}

export const createSpray = (particles: ParticleSystem): ((update: SprayUpdate) => void) => {
  // Fractions of a particle carried to the next step, so the rate does not depend on the frame rate
  let plumesOwed = 0
  let tailPuffsOwed = 0
  let wispsOwed = 0
  let flowSparksOwed = 0

  const throwPlume = ({ position, basis }: SurferFigure, velocity: Vector3, carve: number): void => {
    const speed = Math.hypot(velocity.x, velocity.z)
    const outward = scale(basis.right, -Math.sign(carve))
    const strength = Math.abs(carve)
    const alongBoard = -0.2 - Math.random() * 1.3
    const thrown = add(
      scale(outward, speed * (0.08 + 0.34 * Math.random()) * strength),
      vector(spread(3), (2.5 + Math.random() * Math.random() * 17) * strength, spread(3)),
    )
    const start = add(add(position, scale(basis.forward, alongBoard)), scale(outward, 0.35))
    const plumeVelocity = add(scale(velocity, 0.4 + Math.random() * 0.25), thrown)
    particles.emit({
      position: start,
      velocity: plumeVelocity,
      lifetime: 0.45 + Math.random() * 0.8,
      startSize: 0.1 + Math.random() * 0.12,
      endSize: 0.5 + Math.random() * 1.2,
      opacity: 0.62 * clamp(strength * 1.5, 0, 1),
      glow: 0,
      smearSeconds: 0.03,
      dragPerSecond: 1.3,
      gravity: 11,
    })
    // Fine ice in the plume catches the sun, which separates white spray from white cloud
    if (Math.random() < SPARKS_PER_PLUME) {
      particles.emit({
        position: start,
        velocity: add(scale(plumeVelocity, 1.08), vector(spread(5), Math.random() * 4, spread(5))),
        lifetime: 0.4 + Math.random() * 0.6,
        startSize: 0.035,
        endSize: 0.015,
        opacity: 0.9,
        glow: 0.8,
        smearSeconds: 0.012,
        dragPerSecond: 0.7,
        gravity: 14,
      })
    }
  }

  const throwTailPuff = ({ position, basis }: SurferFigure, velocity: Vector3): void =>
    particles.emit({
      position: add(position, scale(basis.forward, -1.2)),
      velocity: add(scale(velocity, 0.3), vector(spread(3), 0.5 + Math.random() * 2, 0)),
      lifetime: 0.4 + Math.random() * 0.5,
      startSize: 0.12,
      endSize: 0.55 + Math.random() * 0.5,
      opacity: 0.4,
      glow: 0,
      smearSeconds: 0.02,
      dragPerSecond: 2,
      gravity: 5,
    })

  // A comet tail of light, on the cloud and in the air, for as long as flow lasts
  const throwFlowSpark = ({ position, basis }: SurferFigure, velocity: Vector3): void =>
    particles.emit({
      position: add(add(position, scale(basis.forward, spread(1.6))), vector(spread(0.7), Math.random() * 1.5, spread(0.7))),
      velocity: add(scale(velocity, 0.45), vector(spread(2.5), Math.random() * 2.5, 0)),
      lifetime: 0.4 + Math.random() * 0.7,
      startSize: 0.13,
      endSize: 0.02,
      opacity: 0.9,
      glow: 1,
      smearSeconds: 0.03,
      dragPerSecond: 0.8,
      gravity: 1.5,
    })

  const blowRing = (position: Vector3, velocity: Vector3, strength: number): void => {
    const puffCount = Math.round(40 + strength * 110)
    for (let puff = 0; puff < puffCount; puff++) {
      const angle = Math.random() * Math.PI * 2
      const outwardSpeed = (4 + Math.random() * 9) * (0.5 + strength)
      particles.emit({
        position: add(position, vector(Math.cos(angle) * 0.5, 0.1, Math.sin(angle) * 0.5)),
        velocity: add(
          scale(velocity, 0.55),
          vector(Math.cos(angle) * outwardSpeed, 1 + Math.random() * 8 * strength, Math.sin(angle) * outwardSpeed),
        ),
        lifetime: 0.45 + Math.random() * 0.8,
        startSize: 0.2,
        endSize: 0.9 + Math.random() * 1.5 * (0.6 + strength),
        opacity: 0.6,
        glow: 0,
        smearSeconds: 0.02,
        dragPerSecond: 2.4,
        gravity: 8,
      })
    }
  }

  // Thin wisps that stand in the air ahead and rush past: the main cue for speed on open cloud
  const hangWisp = (position: Vector3, velocity: Vector3): void => {
    const side = Math.random() < 0.5 ? -1 : 1
    particles.emit({
      position: add(add(position, scale(velocity, 0.9)), vector(side * (3 + Math.random() * 13), 0.5 + Math.random() * 8, spread(20))),
      velocity: scale(velocity, -0.12),
      lifetime: 1.6,
      startSize: 0.05,
      endSize: 0.12,
      opacity: 0.2,
      glow: 0.15,
      smearSeconds: 0.5,
      dragPerSecond: 0,
      gravity: 0,
    })
  }

  return ({ surfer, figure, events, hasFlow, seconds }) => {
    const { position, velocity, isAirborne, lean, slip } = surfer
    const speedShare = clamp((findSpeed(surfer) - 15) / 40, 0, 1)
    const carve = clamp(lean * 0.55 + slip * 1.6, -1.2, 1.2)

    if (!isAirborne) {
      plumesOwed += PLUMES_PER_SECOND * Math.max(0, Math.abs(carve) - 0.12) * speedShare * seconds
      tailPuffsOwed += TAIL_PUFFS_PER_SECOND * speedShare * seconds
    }
    wispsOwed += WISPS_PER_SECOND * speedShare * seconds
    if (hasFlow) flowSparksOwed += FLOW_SPARKS_PER_SECOND * seconds

    for (; plumesOwed >= 1; plumesOwed--) throwPlume(figure, velocity, carve)
    for (; tailPuffsOwed >= 1; tailPuffsOwed--) throwTailPuff(figure, velocity)
    for (; wispsOwed >= 1; wispsOwed--) hangWisp(position, velocity)
    for (; flowSparksOwed >= 1; flowSparksOwed--) throwFlowSpark(figure, velocity)

    for (const event of events) {
      if (event.type === SURFER_EVENTS.landed && event.airSeconds > 0.25) {
        blowRing(position, velocity, clamp(event.impactSpeed / 14, 0.1, 1))
      }
      if (event.type === SURFER_EVENTS.crashed) blowRing(position, velocity, 1.3)
      if (event.type === SURFER_EVENTS.launched && event.isJump) blowRing(position, velocity, 0.15)
    }
  }
}
