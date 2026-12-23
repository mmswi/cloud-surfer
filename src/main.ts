import { startFrameLoop } from './frame-loop.ts'
import { createPlayerInput } from './player-input.ts'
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
let time = 0
let figure = updateFigure({ surfer, input: playerInput.read(), events: [], surface, seconds: 0 })

startFrameLoop({
  onStep: (seconds) => {
    time += seconds
    const input = playerInput.read()
    const step = stepSurfer({ surfer, input, surface, cruiseSpeed: 38, seconds })
    surfer = step.surfer
    figure = updateFigure({ surfer, input, events: step.events, surface, seconds })
  },
  onRender: (seconds) => {
    renderer.render({ camera: chaseCamera.follow(surfer, surface, seconds), figure, palette: GOLDEN_HOUR, time })
  },
})
