const STORAGE_KEY = 'cloud-surfer.best-distance'

// Private windows and embedded pages may refuse storage. The game then simply has no best distance.
export const readBestDistance = (): number => {
  try {
    return Number(localStorage.getItem(STORAGE_KEY)) || 0
  } catch {
    return 0
  }
}

export const saveBestDistance = (distance: number): void => {
  try {
    localStorage.setItem(STORAGE_KEY, String(Math.floor(distance)))
  } catch {
    // Nothing to do: see readBestDistance
  }
}
