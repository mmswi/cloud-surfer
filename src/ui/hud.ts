import type { Run, RunEnding, RunEvent } from '../game/run.ts'
import { isInFlow, LONGEST_STORM_GAP, RUN_ENDINGS, RUN_EVENTS } from '../game/run.ts'
import { clamp } from '../math/scalar.ts'

export const PHASES = { title: 'title', riding: 'riding', paused: 'paused', ended: 'ended' } as const
export type Phase = (typeof PHASES)[keyof typeof PHASES]

const CLOSE_STORM_GAP = 60
const LIGHT_STREAK_WORTH_CALLING = 10

const ENDING_TITLES: Record<RunEnding, string> = {
  [RUN_ENDINGS.storm]: 'The storm caught you',
  [RUN_ENDINGS.fell]: 'You fell through the clouds',
}

const formatNumber = (value: number): string => Math.floor(value).toLocaleString('en-US')

const findElement = (id: string): HTMLElement => {
  const element = document.getElementById(id)
  if (!element) throw new Error(`index.html has no #${id}`)
  return element
}

interface HudHandlers {
  onRide: () => void
  onResume: () => void
  onToggleSound: () => void
}

export interface FinishedRun {
  run: Run
  bestDistance: number
  isNewBest: boolean
}

export interface Hud {
  showPhase: (phase: Phase) => void
  showRun: (run: Run) => void
  showEvents: (events: readonly RunEvent[]) => void
  showHint: (hint: string | null) => void
  showResult: (finished: FinishedRun) => void
  showSound: (isOn: boolean) => void
  setWhiteout: (isWhite: boolean) => void
}

export const createHud = ({ onRide, onResume, onToggleSound }: HudHandlers): Hud => {
  const distanceValue = findElement('distance-value')
  const scoreValue = findElement('score-value')
  const multiplierValue = findElement('multiplier-value')
  const stormTrack = findElement('storm-track')
  const stormFront = findElement('storm-front')
  const flowFill = findElement('flow-fill')
  const callOuts = findElement('call-outs')
  const hintElement = findElement('hint')
  const soundButton = findElement('sound-button')

  findElement('ride-button').addEventListener('click', onRide)
  findElement('again-button').addEventListener('click', onRide)
  findElement('resume-button').addEventListener('click', onResume)
  soundButton.addEventListener('click', onToggleSound)

  const callOut = (title: string, points: number | null): void => {
    const element = document.createElement('p')
    element.className = 'call-out'
    element.append(title)
    if (points !== null) {
      const pointsElement = document.createElement('span')
      pointsElement.textContent = `+${formatNumber(points)}`
      element.append(pointsElement)
    }
    element.addEventListener('animationend', () => element.remove())
    // A new call-out replaces the one before it, or two tricks in a row would overlap
    callOuts.replaceChildren(element)
  }

  return {
    showPhase: (phase) => {
      document.body.dataset.phase = phase
    },

    showRun: (run) => {
      distanceValue.textContent = formatNumber(run.distance)
      scoreValue.textContent = formatNumber(run.score)
      multiplierValue.textContent = run.multiplier > 1 ? `×${run.multiplier}` : ''
      const gapShare = clamp(run.stormGap / LONGEST_STORM_GAP, 0, 1)
      stormFront.style.transform = `translateX(${(1 - gapShare) * 100}%)`
      stormTrack.classList.toggle('is-close', run.stormGap < CLOSE_STORM_GAP)
      flowFill.style.transform = `scaleX(${clamp(run.flowCharge, 0, 1)})`
      document.body.dataset.flow = isInFlow(run) ? 'on' : 'off'
    },

    showEvents: (events) => {
      for (const event of events) {
        if (event.type === RUN_EVENTS.trickLanded) callOut(event.name, event.points)
        if (event.type === RUN_EVENTS.haloCrossed) callOut('Through the halo', event.points)
        if (event.type === RUN_EVENTS.passedRockClosely) callOut('Close call', event.points)
        if (event.type === RUN_EVENTS.whalePassed) callOut('Under the whale', event.points)
        if (event.type === RUN_EVENTS.flowStarted) callOut('Flow!', null)
        const isWorthCalling =
          event.type === RUN_EVENTS.lightCollected && event.streak % LIGHT_STREAK_WORTH_CALLING === 0
        if (isWorthCalling) callOut(`${event.streak} lights`, null)
      }
    },

    showHint: (hint) => {
      // The old text stays while it fades out
      if (hint !== null) hintElement.textContent = hint
      hintElement.classList.toggle('is-shown', hint !== null)
    },

    showResult: ({ run, bestDistance, isNewBest }) => {
      findElement('ending-title').textContent = run.ending ? ENDING_TITLES[run.ending] : ''
      findElement('final-distance').textContent = formatNumber(run.distance)
      findElement('final-details').textContent = isNewBest
        ? `Your longest ride yet. Score ${formatNumber(run.score)}.`
        : `Score ${formatNumber(run.score)}. Longest ride ${formatNumber(bestDistance)} m.`
      findElement('again-button').focus({ preventScroll: true })
    },

    showSound: (isOn) => {
      soundButton.textContent = isOn ? 'Sound on' : 'Sound off'
      soundButton.setAttribute('aria-pressed', String(isOn))
    },

    setWhiteout: (isWhite) => {
      findElement('whiteout').classList.toggle('is-clear', !isWhite)
    },
  }
}
