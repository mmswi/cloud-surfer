import { createParticleSystem } from './effects/particles.ts'
import { createSpray } from './effects/spray.ts'
import { startFrameLoop } from './frame-loop.ts'
import { createPlayerInput } from './player-input.ts'
import type { WakeMark } from './render/renderer.ts'
import { createRenderer } from './render/renderer.ts'
import { createChaseCamera } from './surfer/chase-camera.ts'
import { createSurferFigure } from './surfer/surfer-figure.ts'
import { createSurfer, stepSurfer } from './surfer/surfer.ts'
import { createCloudSurface } from './world/cloud-surface.ts'
import { GOLDEN_HOUR } from './world/sky-palette.ts'

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!
const surface = createCloudSurface(() => [{ z: 700, halfLength: 22, offsetFromCenter: 6, halfWidth: 17 }])
const renderer = createRenderer(canvas, surface)
const playerInput = createPlayerInput(canvas)

let surfer = createSurfer(surface, 0)
const updateFigure = createSurferFigure(surfer)
const chaseCamera = createChaseCamera(surfer)
const particles = createParticleSystem()
const updateSpray = createSpray(particles)
let newWakeMarks: WakeMark[] = []
let time = 0
let figure = updateFigure({ surfer, input: playerInput.read(), events: [], surface, seconds: 0 })

startFrameLoop({
  onStep: (seconds) => {
    time += seconds
    const input = playerInput.read()
    const step = stepSurfer({ surfer, input, surface, cruiseSpeed: 38, seconds })
    surfer = step.surfer
    figure = updateFigure({ surfer, input, events: step.events, surface, seconds })
    updateSpray({ surfer, figure, events: step.events, seconds })
    particles.step(seconds)
    if (!surfer.isAirborne) {
      const { x, z } = surfer.position
      newWakeMarks.push({ x, z, radius: 1.5 + Math.abs(surfer.lean) * 0.9, strength: 0.7 })
    }
  },
  onRender: (seconds) => {
    const camera = chaseCamera.follow(surfer, surface, seconds)
    renderer.render({ camera, figure, particles: particles.alive, newWakeMarks, palette: GOLDEN_HOUR, time })
    newWakeMarks = []
  },
})
