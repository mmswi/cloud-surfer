import { createParticleSystem } from './effects/particles.ts'
import { showRunEvents, toLightParticles } from './effects/run-effects.ts'
import { createSpray } from './effects/spray.ts'
import { startFrameLoop } from './frame-loop.ts'
import { chooseAutopilotInput } from './game/autopilot.ts'
import { createRun, isInFlow, stepRun } from './game/run.ts'
import { approach, smoothstep } from './math/scalar.ts'
import { createPlayerInput } from './player-input.ts'
import type { WakeMark } from './render/renderer.ts'
import { createRenderer } from './render/renderer.ts'
import { createChaseCamera } from './surfer/chase-camera.ts'
import { createSurferFigure } from './surfer/surfer-figure.ts'
import { createCloudSurface } from './world/cloud-surface.ts'
import { createCourse } from './world/course.ts'
import { GOLDEN_HOUR } from './world/sky-palette.ts'

const VIEW_DISTANCE = 750
const LIGHT_VIEW_DISTANCE = 320

const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!
const smoothSurface = createCloudSurface(() => [])
const pageOptions = new URLSearchParams(location.search)
const seed = Number(pageOptions.get('seed') ?? Math.floor(Math.random() * 1e6))
const course = createCourse(seed, smoothSurface.heightAt)
const surface = createCloudSurface(course.findHolesNear)
const renderer = createRenderer(canvas, surface)
const playerInput = createPlayerInput(canvas)
const isAutopilot = pageOptions.has('autopilot')

let run = createRun(surface)
const updateFigure = createSurferFigure(run.surfer)
const chaseCamera = createChaseCamera(run.surfer)
const particles = createParticleSystem()
const updateSpray = createSpray(particles)
let newWakeMarks: WakeMark[] = []
let stormDarkness = 0
let lightningFlash = 0
let flowShare = 0
let time = 0
let figure = updateFigure({ surfer: run.surfer, input: playerInput.read(), events: [], surface, seconds: 0 })

startFrameLoop({
  onStep: (seconds) => {
    if (run.ending) return
    time += seconds
    const input = isAutopilot ? chooseAutopilotInput(run, course) : playerInput.read()
    const step = stepRun({ run, input, course, surface, seconds })
    run = step.run
    const { surfer } = run
    figure = updateFigure({ surfer, input, events: step.surferEvents, surface, seconds })
    updateSpray({ surfer, figure, events: step.surferEvents, seconds })
    showRunEvents(particles, step.events, surfer)
    particles.step(seconds)
    if (!surfer.isAirborne) {
      const { x, z } = surfer.position
      newWakeMarks.push({ x, z, radius: 1.5 + Math.abs(surfer.lean) * 0.9, strength: 0.7 })
    }
  },
  onRender: (seconds) => {
    const { surfer, spentIds } = run
    stormDarkness = approach(stormDarkness, smoothstep(110, 10, run.stormGap), 3, seconds)
    flowShare = approach(flowShare, Number(isInFlow(run)), 5, seconds)
    const isLightningStriking = Math.random() < stormDarkness * seconds * 0.8
    lightningFlash = isLightningStriking ? stormDarkness : approach(lightningFlash, 0, 9, seconds)
    const { spires, halos } = course.findStretch(surfer.position.z - 40, surfer.position.z + VIEW_DISTANCE)
    const { lights } = course.findStretch(surfer.position.z - 10, surfer.position.z + LIGHT_VIEW_DISTANCE)
    renderer.render({
      camera: chaseCamera.follow(surfer, surface, seconds),
      figure,
      courseObjects: { spires, halos, spentIds },
      particles: [...toLightParticles(lights, spentIds, time), ...particles.alive],
      newWakeMarks,
      palette: GOLDEN_HOUR,
      stormDarkness,
      lightningFlash,
      flowShare,
      time,
      frameSeconds: seconds,
    })
    newWakeMarks = []
  },
})
