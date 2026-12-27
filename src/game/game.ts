// Ties one browser page together: the current run, what the player sees and what they press.
//
// The title screen is a real run ridden by the autopilot. Pressing Ride throws it away and starts a
// new one on a new course.
import { createLightning } from '../effects/lightning.ts'
import { createParticleSystem } from '../effects/particles.ts'
import { showRunEvents, splashWhale, toLightParticles } from '../effects/run-effects.ts'
import { createSpray } from '../effects/spray.ts'
import { startFrameLoop } from '../frame-loop.ts'
import { approach, clamp, smoothstep } from '../math/scalar.ts'
import { createPlayerInput } from '../player-input.ts'
import type { WarningFlag } from '../render/course-renderer.ts'
import type { Camera, WakeMark } from '../render/renderer.ts'
import { createRenderer } from '../render/renderer.ts'
import { createSound } from '../sound/sound.ts'
import { createChaseCamera } from '../surfer/chase-camera.ts'
import { createSurferFigure } from '../surfer/surfer-figure.ts'
import type { SurferEvent, SurferInput } from '../surfer/surfer.ts'
import { findSpeed, stepSurfer, SURFER_EVENTS } from '../surfer/surfer.ts'
import type { Phase } from '../ui/hud.ts'
import { createHud, PHASES } from '../ui/hud.ts'
import type { CloudHole } from '../world/cloud-surface.ts'
import { createCloudSurface, findCanyonCenter } from '../world/cloud-surface.ts'
import { findBirds } from '../world/birds.ts'
import type { Course } from '../world/course.ts'
import { createCourse } from '../world/course.ts'
import { findSkyAt } from '../world/day-cycle.ts'
import type { WhaleLeap } from '../world/whale.ts'
import { findWhaleLeap } from '../world/whale.ts'
import { chooseAutopilotInput } from './autopilot.ts'
import { readBestDistance, saveBestDistance } from './best-distance.ts'
import type { FirstRideHints } from './first-ride-hints.ts'
import { createFirstRideHints } from './first-ride-hints.ts'
import type { Run, RunEvent } from './run.ts'
import { createRun, isInFlow, RUN_ENDINGS, RUN_EVENTS, stepRun } from './run.ts'

const VIEW_DISTANCE = 750
const LIGHT_VIEW_DISTANCE = 320
const WHITEOUT_SECONDS = 0.35
const HINTS_UNTIL_BEST_DISTANCE = 1500
const HOLE_WARNING_DISTANCE = 110
const UPRIGHT_VIEW_GAIN = 0.35
const END_SCREEN_DELAY_SECONDS = 1.3
const HANDS_OFF: SurferInput = { steer: 0, isDiving: false, isFlipping: false, isJumping: false }

export interface GameOptions {
  // Fixed only for repeatable testing; otherwise every run gets a new course
  seed: number | null
  startZ: number
}

export const startGame = (canvas: HTMLCanvasElement, { seed, startZ }: GameOptions): void => {
  const smoothSurface = createCloudSurface(() => [])
  let course: Course
  const surface = createCloudSurface((z) => course.findHolesNear(z))
  const particles = createParticleSystem()

  const startNewCourse = (): Course => createCourse(seed ?? Math.floor(Math.random() * 1e6), smoothSurface.heightAt)
  course = startNewCourse()
  const renderer = createRenderer(canvas, surface)
  const playerInput = createPlayerInput(canvas)
  const sound = createSound()
  const prefersStillness = window.matchMedia('(prefers-reduced-motion: reduce)')

  let phase: Phase = PHASES.title
  // True while the whiteout hides the change to a new run; the old run must not show its ending then
  let isRideStarting = false
  let run: Run = createRun(surface, startZ)
  let updateFigure = createSurferFigure(run.surfer)
  let chaseCamera = createChaseCamera(run.surfer)
  let updateSpray = createSpray(particles)
  let hints: FirstRideHints | null = null
  let figure = updateFigure({ surfer: run.surfer, input: HANDS_OFF, events: [], surface, seconds: 0 })
  let camera: Camera = chaseCamera.follow(run.surfer, surface, 0)
  let whaleLeap: WhaleLeap | null = null
  let newWakeMarks: WakeMark[] = []
  let bestDistance = readBestDistance()
  let secondsSinceEnding = 0
  let stormDarkness = 0
  let lightning = createLightning()
  let flowShare = 0
  let time = 0

  const changePhase = (nextPhase: Phase): void => {
    phase = nextPhase
    hud.showPhase(phase)
  }

  const resetRun = (): void => {
    course = startNewCourse()
    renderer.forgetSurface()
    run = createRun(surface, startZ)
    updateFigure = createSurferFigure(run.surfer)
    chaseCamera = createChaseCamera(run.surfer)
    updateSpray = createSpray(particles)
    particles.clear()
    newWakeMarks = []
    secondsSinceEnding = 0
    lightning = createLightning()
    whaleLeap = null
  }

  const ride = (): void => {
    const canStart = phase === PHASES.title || phase === PHASES.ended
    if (!canStart) return
    isRideStarting = true
    sound.unlock()
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    hud.setWhiteout(true)
    changePhase(PHASES.riding)
    window.setTimeout(() => {
      resetRun()
      isRideStarting = false
      hints = bestDistance < HINTS_UNTIL_BEST_DISTANCE ? createFirstRideHints() : null
      hud.setWhiteout(false)
    }, WHITEOUT_SECONDS * 1000)
  }

  const togglePause = (): void => {
    // A phone may keep the sound asleep after a call or another app until the player touches the page
    sound.unlock()
    if (phase === PHASES.riding) changePhase(PHASES.paused)
    else if (phase === PHASES.paused) changePhase(PHASES.riding)
  }

  const toggleSound = (): void => {
    sound.unlock()
    hud.showSound(sound.toggle())
  }

  const hud = createHud({ onRide: ride, onResume: togglePause, onToggleSound: toggleSound })
  hud.showSound(sound.isOn())

  const showEnding = (): void => {
    const isNewBest = run.distance > bestDistance
    if (isNewBest) {
      bestDistance = run.distance
      saveBestDistance(bestDistance)
    }
    changePhase(PHASES.ended)
    hud.showHint(null)
    hud.showResult({ run, bestDistance, isNewBest })
  }

  window.addEventListener('keydown', (event) => {
    // A focused button or link keeps Enter for itself
    const isOnMenuControl = event.target instanceof HTMLButtonElement || event.target instanceof HTMLAnchorElement
    if (event.repeat || isOnMenuControl) return
    const isStartKey = event.code === 'Space' || event.code === 'Enter'
    if (isStartKey) ride()
    if (event.code === 'KeyM') toggleSound()
    if (event.code === 'Escape' || event.code === 'KeyP') togglePause()
  })
  document.addEventListener('visibilitychange', () => {
    sound.setAsleep(document.hidden)
    if (document.hidden && phase === PHASES.riding) changePhase(PHASES.paused)
  })

  const stepRiding = (seconds: number): void => {
    const input = phase === PHASES.riding ? playerInput.read() : chooseAutopilotInput(run, course)
    const step = stepRun({ run, input, course, surface, seconds })
    run = step.run
    figure = updateFigure({ surfer: run.surfer, input, events: step.surferEvents, surface, seconds })
    updateSpray({ surfer: run.surfer, figure, events: step.surferEvents, hasFlow: isInFlow(run), seconds })
    showRunEvents(particles, step.events, run.surfer)
    shakeCamera(step.surferEvents, step.events)
    if (phase === PHASES.riding) {
      hud.showEvents(step.events)
      sound.playSurferEvents(step.surferEvents)
      sound.playRunEvents(step.events)
      const { z } = run.surfer.position
      const isHoleAhead = course.findStretch(z, z + HOLE_WARNING_DISTANCE + 50).holes.some((hole) => {
        const metresToLip = hole.z - hole.halfLength - z
        return metresToLip > 0 && metresToLip < HOLE_WARNING_DISTANCE
      })
      const hint = hints?.step({ input, surfer: run.surfer, events: step.surferEvents, isHoleAhead, seconds })
      hud.showHint(hint ?? null)
    }
    if (!run.surfer.isAirborne) {
      const { x, z } = run.surfer.position
      newWakeMarks.push({ x, z, radius: 1.5 + Math.abs(run.surfer.lean) * 0.9, strength: 0.7 })
    }
  }

  const followWhale = (): void => {
    const { z } = run.surfer.position
    const leaps = course.findStretch(z - 60, z + VIEW_DISTANCE).whales.map((whale) => findWhaleLeap(whale, z))
    const previousLeap = whaleLeap
    whaleLeap = leaps.find((leap) => leap !== null) ?? null
    const hasJustSurfaced = previousLeap === null && whaleLeap !== null
    const hasJustDived = previousLeap !== null && whaleLeap === null
    if (hasJustSurfaced) {
      splashWhale(particles, whaleLeap!)
      if (phase === PHASES.riding) sound.playWhaleSong()
    }
    if (hasJustDived) splashWhale(particles, previousLeap)
  }

  // An upright phone shows a narrow strip of the canyon, so the camera takes in more from every side
  const widenForUprightScreen = (view: Camera): Camera => {
    const uprightness = clamp(canvas.clientHeight / canvas.clientWidth - 1, 0, 1)
    return { ...view, tangentOfHalfFov: view.tangentOfHalfFov * (1 + uprightness * UPRIGHT_VIEW_GAIN) }
  }

  // A hole hides behind the crest in front of it. Two tall flags on the lip show it in time.
  const placeWarningFlags = (hole: CloudHole): WarningFlag[] =>
    [-1, 1].map((side) => {
      const z = hole.z - hole.halfLength - 1
      const x = findCanyonCenter(z) + hole.offsetFromCenter + side * hole.halfWidth * 0.8
      return { position: { x, y: surface.heightAt(x, z), z }, side }
    })

  const shakeCamera = (surferEvents: readonly SurferEvent[], runEvents: readonly RunEvent[]): void => {
    if (prefersStillness.matches) return
    for (const event of surferEvents) {
      if (event.type === SURFER_EVENTS.landed) chaseCamera.shake(smoothstep(7, 26, event.impactSpeed) * 0.7)
      if (event.type === SURFER_EVENTS.crashed) chaseCamera.shake(0.9)
    }
    for (const event of runEvents) {
      if (event.type === RUN_EVENTS.hitRock) chaseCamera.shake(1.1)
      if (event.type === RUN_EVENTS.brokeRock) chaseCamera.shake(0.6)
    }
  }

  // After the end the surfer keeps moving with nobody steering: falling away, or lost in the storm
  const stepAfterEnding = (seconds: number): void => {
    const { surfer, events } = stepSurfer({ surfer: run.surfer, input: HANDS_OFF, surface, cruiseSpeed: 30, seconds })
    run = { ...run, surfer }
    figure = updateFigure({ surfer, input: HANDS_OFF, events, surface, seconds })
    secondsSinceEnding += seconds
    if (secondsSinceEnding < END_SCREEN_DELAY_SECONDS || isRideStarting) return
    if (phase === PHASES.riding) showEnding()
    else if (phase === PHASES.title) resetRun()
  }

  startFrameLoop({
    onStep: (seconds) => {
      if (phase === PHASES.paused) return
      time += seconds
      if (run.ending) stepAfterEnding(seconds)
      else stepRiding(seconds)
      followWhale()
      particles.step(seconds)
    },

    onRender: (frameSeconds) => {
      const isPaused = phase === PHASES.paused
      const seconds = isPaused ? 0 : frameSeconds
      const { surfer, spentIds, brokenRockIds } = run
      // On a wide title screen the text is on the left, so the demo rides on the right
      const hasTextBeside = phase === PHASES.title && canvas.clientWidth > canvas.clientHeight
      const sideShift = hasTextBeside ? 3.4 : 0
      const isWatchingFall = run.ending === RUN_ENDINGS.fell
      camera = isWatchingFall
        ? chaseCamera.watchFall(surfer, camera)
        : widenForUprightScreen(chaseCamera.follow(surfer, surface, seconds, sideShift))

      const isLostInStorm = run.ending === RUN_ENDINGS.storm
      stormDarkness = approach(stormDarkness, isLostInStorm ? 1.25 : smoothstep(110, 10, run.stormGap), 3, seconds)
      flowShare = approach(flowShare, Number(isInFlow(run)), 5, seconds)
      const { isStriking, flash } = lightning.step(stormDarkness, seconds)
      if (isStriking && phase === PHASES.riding) sound.playThunder(stormDarkness)

      sound.follow({
        isRiding: phase === PHASES.riding && !run.ending,
        speedShare: smoothstep(18, 62, findSpeed(surfer)),
        carve: clamp(surfer.lean * 0.6 + surfer.slip, -1, 1),
        isAirborne: surfer.isAirborne,
        stormDarkness,
        flowShare,
      })

      const { z } = surfer.position
      const { spires, halos, balloons, holes } = course.findStretch(z - 40, z + VIEW_DISTANCE)
      const { lights } = course.findStretch(z - 10, z + LIGHT_VIEW_DISTANCE)
      renderer.render({
        camera,
        figure,
        courseObjects: {
          spires: spires.filter((spire) => !brokenRockIds.has(spire.id)),
          halos,
          balloons,
          whaleLeap,
          birds: findBirds(surfer.position, time),
          warningFlags: holes.flatMap(placeWarningFlags),
          spentIds,
        },
        particles: [...toLightParticles(lights, spentIds, time), ...particles.alive],
        newWakeMarks,
        palette: findSkyAt(run.distance),
        stormDarkness,
        lightningFlash: flash,
        flowShare,
        time,
        frameSeconds,
      })
      newWakeMarks = []
      if (phase === PHASES.riding) hud.showRun(run)
    },
  })

  hud.setWhiteout(false)
}
