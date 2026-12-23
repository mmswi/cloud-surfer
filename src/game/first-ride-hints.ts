import type { SurferEvent, SurferInput, SurferState } from '../surfer/surfer.ts'
import { SURFER_EVENTS } from '../surfer/surfer.ts'

interface Hint {
  text: string
  touchText: string
  isDone: (input: SurferInput, surfer: SurferState, events: readonly SurferEvent[]) => boolean
}

const HINTS: readonly Hint[] = [
  {
    text: '← → to carve',
    touchText: 'Drag your left thumb to carve',
    isDone: (input) => Math.abs(input.steer) > 0.5,
  },
  {
    text: 'Hold ↓ going downhill, let go before the climb',
    touchText: 'Hold your right thumb going downhill',
    isDone: (input, surfer) => input.isDiving && !surfer.isAirborne && surfer.velocity.y < -3,
  },
  {
    text: 'Space on a crest to fly',
    touchText: 'Tap right on a crest to fly',
    isDone: (_, __, events) => events.some((event) => event.type === SURFER_EVENTS.launched && event.isJump),
  },
  {
    text: 'Hold ← or → in the air to spin, ↑ to flip',
    touchText: 'In the air, drag left thumb to spin or pull right thumb up to flip',
    isDone: (_, surfer) => surfer.isAirborne && Math.abs(surfer.spinSpeed) + Math.abs(surfer.flipSpeed) > 3,
  },
]

// Shown before every hole, whatever hint was on screen: the one mistake that ends a first ride
const HOLE_WARNING = {
  text: 'Red flags mean a hole. Space to jump it',
  touchText: 'Red flags mean a hole. Tap right to jump it',
} as const

const SHORTEST_HINT_SECONDS = 1.4
const PAUSE_BETWEEN_HINTS_SECONDS = 0.8

interface HintStepArgs {
  input: SurferInput
  surfer: SurferState
  events: readonly SurferEvent[]
  isHoleAhead: boolean
  seconds: number
}

export interface FirstRideHints {
  step: (args: HintStepArgs) => string | null
}

// Each hint waits until its move has been done once. A player who already knows a move never reads it.
export const createFirstRideHints = (): FirstRideHints => {
  const isTouchScreen = matchMedia('(pointer: coarse)').matches
  const isHintDone = HINTS.map(() => false)
  let shownIndex = 0
  let secondsOnHint = -PAUSE_BETWEEN_HINTS_SECONDS

  return {
    step: ({ input, surfer, events, isHoleAhead, seconds }) => {
      if (isHoleAhead) return isTouchScreen ? HOLE_WARNING.touchText : HOLE_WARNING.text
      if (shownIndex >= HINTS.length) return null
      secondsOnHint += seconds
      HINTS.forEach((hint, index) => {
        isHintDone[index] ||= hint.isDone(input, surfer, events)
      })
      const canMoveOn = isHintDone[shownIndex] && (secondsOnHint < 0 || secondsOnHint > SHORTEST_HINT_SECONDS)
      if (canMoveOn) {
        shownIndex += 1
        secondsOnHint = -PAUSE_BETWEEN_HINTS_SECONDS
      }
      if (shownIndex >= HINTS.length || secondsOnHint < 0) return null
      return isTouchScreen ? HINTS[shownIndex].touchText : HINTS[shownIndex].text
    },
  }
}
