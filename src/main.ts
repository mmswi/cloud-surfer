import { startGame } from './game/game.ts'

const pageOptions = new URLSearchParams(location.search)
const seed = pageOptions.get('seed')
const canvas = document.querySelector<HTMLCanvasElement>('#game-canvas')!

// A phone can take the GPU away from a page in the background. Everything drawn so far is lost with
// it, so once the GPU is back the page starts over instead of staying black.
canvas.addEventListener('webglcontextlost', (event) => event.preventDefault())
canvas.addEventListener('webglcontextrestored', () => location.reload())

try {
  startGame(canvas, {
    seed: seed === null ? null : Number(seed),
    startZ: Number(pageOptions.get('from') ?? 0),
  })
} catch (error: unknown) {
  console.error(error)
  document.body.dataset.phase = 'unsupported'
}
