import { startFrameLoop } from './frame-loop.ts'
import { createCameraBasis } from './math/matrix.ts'
import { createRenderer } from './render/renderer.ts'
import { createCloudSurface, findCanyonCenter } from './world/cloud-surface.ts'
import { GOLDEN_HOUR } from './world/sky-palette.ts'

const surface = createCloudSurface(() => [{ z: 700, halfLength: 22, offsetFromCenter: 6, halfWidth: 17 }])
const renderer = createRenderer(document.querySelector<HTMLCanvasElement>('#game-canvas')!, surface)

let time = 0
startFrameLoop({
  onStep: (stepSeconds) => {
    time += stepSeconds
  },
  onRender: () => {
    const z = 560 + time * 20
    const eye = { x: findCanyonCenter(z), y: surface.heightAt(findCanyonCenter(z), z) + 7, z }
    const target = { x: findCanyonCenter(z + 40), y: surface.heightAt(findCanyonCenter(z + 40), z + 40) + 6, z: z + 40 }
    renderer.render({
      camera: { eye, basis: createCameraBasis(eye, target, 0), tangentOfHalfFov: 0.62 },
      palette: GOLDEN_HOUR,
      time,
    })
  },
})
