import { clamp } from './math/scalar.ts'
import type { SurferInput } from './surfer/surfer.ts'

const KEYS = {
  left: ['ArrowLeft', 'KeyA'],
  right: ['ArrowRight', 'KeyD'],
  dive: ['ArrowDown', 'KeyS', 'ShiftLeft', 'ShiftRight'],
  flip: ['ArrowUp', 'KeyW'],
  jump: ['Space'],
} as const

const GAME_KEYS: readonly string[] = Object.values(KEYS).flat()

const GAMEPAD_BUTTONS = { jump: 0, dive: 1, flip: 3, diveTrigger: 7 } as const
const STICK_DEAD_ZONE = 0.18
const DRAG_FOR_FULL_STEER = 70
const DRAG_FOR_FLIP = 46

interface TouchDrag {
  startX: number
  startY: number
  x: number
  y: number
  isSteering: boolean
}

export interface PlayerInput {
  read: () => SurferInput
}

// Touch: drag anywhere on the left half to steer. On the right half, touching jumps, keeping the
// finger down dives and pulling it up flips.
export const createPlayerInput = (surfaceElement: HTMLElement): PlayerInput => {
  const heldKeys = new Set<string>()
  const drags = new Map<number, TouchDrag>()
  let isJumpQueued = false

  const isHeld = (codes: readonly string[]): boolean => codes.some((code) => heldKeys.has(code))

  window.addEventListener('keydown', (event) => {
    if (!GAME_KEYS.includes(event.code) || event.metaKey || event.ctrlKey) return
    // A focused menu button keeps Space and arrows for itself
    if (event.target instanceof HTMLButtonElement) return
    event.preventDefault()
    heldKeys.add(event.code)
    const isJumpKey = (KEYS.jump as readonly string[]).includes(event.code)
    if (isJumpKey && !event.repeat) isJumpQueued = true
  })
  window.addEventListener('keyup', (event) => heldKeys.delete(event.code))
  window.addEventListener('blur', () => {
    heldKeys.clear()
    drags.clear()
  })

  surfaceElement.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return
    const isSteering = event.clientX < window.innerWidth / 2
    drags.set(event.pointerId, {
      startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, isSteering,
    })
    if (!isSteering) isJumpQueued = true
  })
  window.addEventListener('pointermove', (event) => {
    const drag = drags.get(event.pointerId)
    if (!drag) return
    drag.x = event.clientX
    drag.y = event.clientY
  })
  const endDrag = (event: PointerEvent): void => {
    drags.delete(event.pointerId)
  }
  window.addEventListener('pointerup', endDrag)
  window.addEventListener('pointercancel', endDrag)

  return {
    read: () => {
      const gamepad = navigator.getGamepads().find((candidate) => candidate !== null)
      const isButtonHeld = (button: number): boolean => gamepad?.buttons[button]?.pressed ?? false
      const stick = gamepad?.axes[0] ?? 0
      const stickSteer = Math.abs(stick) > STICK_DEAD_ZONE ? stick : 0

      const steeringDrag = [...drags.values()].find((drag) => drag.isSteering)
      const actionDrag = [...drags.values()].find((drag) => !drag.isSteering)
      const dragSteer = steeringDrag ? (steeringDrag.x - steeringDrag.startX) / DRAG_FOR_FULL_STEER : 0
      const isPulledUp = actionDrag !== undefined && actionDrag.startY - actionDrag.y > DRAG_FOR_FLIP

      const keySteer = Number(isHeld(KEYS.right)) - Number(isHeld(KEYS.left))
      const input: SurferInput = {
        steer: clamp(keySteer + stickSteer + dragSteer, -1, 1),
        isDiving:
          isHeld(KEYS.dive) ||
          isButtonHeld(GAMEPAD_BUTTONS.dive) ||
          isButtonHeld(GAMEPAD_BUTTONS.diveTrigger) ||
          (actionDrag !== undefined && !isPulledUp),
        isFlipping: isHeld(KEYS.flip) || isButtonHeld(GAMEPAD_BUTTONS.flip) || isPulledUp,
        isJumping: isJumpQueued || isButtonHeld(GAMEPAD_BUTTONS.jump),
      }
      isJumpQueued = false
      return input
    },
  }
}
