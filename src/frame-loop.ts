const LONGEST_STEP_SECONDS = 1 / 120

// After a hidden tab or a long stall the game resumes where it was instead of simulating the gap.
const LONGEST_FRAME_SECONDS = 1 / 15

interface FrameLoopHandlers {
  onStep: (stepSeconds: number) => void
  onRender: (frameSeconds: number) => void
}

// Every frame is split into equal short steps. A fixed step would run once on some frames and twice
// on others, which shows as stutter at surfing speed.
export const startFrameLoop = ({ onStep, onRender }: FrameLoopHandlers): void => {
  let previousTime = performance.now()

  const runFrame = (time: number): void => {
    const frameSeconds = Math.min(Math.max(0, (time - previousTime) / 1000), LONGEST_FRAME_SECONDS)
    previousTime = time

    const stepCount = Math.max(1, Math.ceil(frameSeconds / LONGEST_STEP_SECONDS))
    for (let step = 0; step < stepCount; step++) onStep(frameSeconds / stepCount)
    onRender(frameSeconds)
    requestAnimationFrame(runFrame)
  }

  requestAnimationFrame(runFrame)
}
