import type { TextureBinding } from '../webgl/program.ts'
import type { CloudSurface } from '../world/cloud-surface.ts'

const COLUMN_COUNT = 512
const ROW_COUNT = 1024
const ROW_LENGTH = 1.5
const CHANNEL_COUNT = 4
const WAKE_CHANNEL = 3
const ROWS_KEPT_BEHIND = 60

// Columns are dense near x = 0 and sparse far away: 0.45 m under the board, metres at the horizon.
// surfaceAt in cloud-surface.glsl.ts applies the same mapping from x to the texture.
const DENSE_HALF_WIDTH = 150
const EDGE_SCALE = 1.3

const columnToX = (column: number): number => {
  const position = ((column + 0.5) / COLUMN_COUNT) * 2 - 1
  return (DENSE_HALF_WIDTH * position) / (EDGE_SCALE - Math.abs(position))
}

const xToColumn = (x: number): number =>
  (((x * EDGE_SCALE) / (DENSE_HALF_WIDTH + Math.abs(x)) + 1) / 2) * COLUMN_COUNT - 0.5

const columnPositions = Array.from({ length: COLUMN_COUNT }, (_, column) => columnToX(column))

export interface SurfaceTexture {
  binding: TextureBinding
  bakeRowsAround: (z: number) => void
  forgetRows: () => void
  paintWake: (x: number, z: number, radius: number, strength: number) => void
}

// A ring buffer of rows along z. Moving forward overwrites the rows left behind, so a frame bakes one
// or two rows instead of half a million points.
export const createSurfaceTexture = (gl: WebGL2RenderingContext, surface: CloudSurface): SurfaceTexture => {
  const texture = gl.createTexture()!
  const binding: TextureBinding = { texture, target: gl.TEXTURE_2D }
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, COLUMN_COUNT, ROW_COUNT)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT)

  const valuesPerRow = COLUMN_COUNT * CHANNEL_COUNT
  const texels = new Float32Array(valuesPerRow * ROW_COUNT)
  let firstBakedRow = 0
  let endOfBakedRows = 0

  const findSlot = (row: number): number => ((row % ROW_COUNT) + ROW_COUNT) % ROW_COUNT

  const uploadRow = (row: number): void => {
    const slot = findSlot(row)
    gl.texSubImage2D(
      gl.TEXTURE_2D, 0, 0, slot, COLUMN_COUNT, 1, gl.RGBA, gl.FLOAT, texels, slot * valuesPerRow,
    )
  }

  const bakeRow = (row: number): void => {
    const z = (row + 0.5) * ROW_LENGTH
    const rowStart = findSlot(row) * valuesPerRow
    for (let column = 0; column < COLUMN_COUNT; column++) {
      const { height, support, billowDepth } = surface.columnAt(columnPositions[column], z)
      const texelStart = rowStart + column * CHANNEL_COUNT
      texels[texelStart] = height
      texels[texelStart + 1] = support
      texels[texelStart + 2] = billowDepth
      texels[texelStart + WAKE_CHANNEL] = 0
    }
  }

  return {
    binding,

    bakeRowsAround: (z) => {
      const firstNeededRow = Math.floor(z / ROW_LENGTH) - ROWS_KEPT_BEHIND
      const endOfNeededRows = firstNeededRow + ROW_COUNT
      const isReusable = firstNeededRow >= firstBakedRow && firstNeededRow < endOfBakedRows
      const firstMissingRow = isReusable ? endOfBakedRows : firstNeededRow
      gl.bindTexture(gl.TEXTURE_2D, texture)
      for (let row = firstMissingRow; row < endOfNeededRows; row++) {
        bakeRow(row)
        uploadRow(row)
      }
      firstBakedRow = firstNeededRow
      endOfBakedRows = endOfNeededRows
    },

    forgetRows: () => {
      firstBakedRow = 0
      endOfBakedRows = 0
    },

    paintWake: (x, z, radius, strength) => {
      gl.bindTexture(gl.TEXTURE_2D, texture)
      const lastRow = Math.floor((z + radius) / ROW_LENGTH)
      for (let row = Math.floor((z - radius) / ROW_LENGTH); row <= lastRow; row++) {
        const rowZ = (row + 0.5) * ROW_LENGTH
        const rowStart = findSlot(row) * valuesPerRow
        const lastColumn = Math.min(COLUMN_COUNT - 1, Math.ceil(xToColumn(x + radius)))
        for (let column = Math.max(0, Math.floor(xToColumn(x - radius))); column <= lastColumn; column++) {
          const distance = Math.hypot(columnPositions[column] - x, rowZ - z)
          const wake = strength * Math.max(0, 1 - distance / radius)
          const texel = rowStart + column * CHANNEL_COUNT + WAKE_CHANNEL
          texels[texel] = Math.max(texels[texel], wake)
        }
        uploadRow(row)
      }
    },
  }
}
