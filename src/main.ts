import { startGame } from './game/game.ts'

const pageOptions = new URLSearchParams(location.search)
const seed = pageOptions.get('seed')

startGame(document.querySelector<HTMLCanvasElement>('#game-canvas')!, {
  seed: seed === null ? null : Number(seed),
  startZ: Number(pageOptions.get('from') ?? 0),
})
