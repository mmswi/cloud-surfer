import type { TextureBinding } from './program.ts'

export interface RenderTarget {
  framebuffer: WebGLFramebuffer
  colors: TextureBinding[]
  depth: TextureBinding | null
  width: number
  height: number
}

interface RenderTargetOptions {
  width: number
  height: number
  colorCount?: number
  hasDepth?: boolean
}

export const createTexture2D = (
  gl: WebGL2RenderingContext,
  internalFormat: number,
  width: number,
  height: number,
  filter: number,
): TextureBinding => {
  const texture = gl.createTexture()!
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texStorage2D(gl.TEXTURE_2D, 1, internalFormat, width, height)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  return { texture, target: gl.TEXTURE_2D }
}

// Colour is half-float: the sun is far brighter than 1 and bloom needs that range.
export const createRenderTarget = (
  gl: WebGL2RenderingContext,
  { width, height, colorCount = 1, hasDepth = false }: RenderTargetOptions,
): RenderTarget => {
  const framebuffer = gl.createFramebuffer()!
  const colors = Array.from({ length: colorCount }, () => createTexture2D(gl, gl.RGBA16F, width, height, gl.LINEAR))
  const depth = hasDepth ? createTexture2D(gl, gl.DEPTH_COMPONENT32F, width, height, gl.NEAREST) : null

  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  colors.forEach(({ texture }, index) =>
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + index, gl.TEXTURE_2D, texture, 0),
  )
  if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth.texture, 0)
  gl.drawBuffers(colors.map((_, index) => gl.COLOR_ATTACHMENT0 + index))
  return { framebuffer, colors, depth, width, height }
}

export const deleteRenderTarget = (gl: WebGL2RenderingContext, target: RenderTarget): void => {
  gl.deleteFramebuffer(target.framebuffer)
  target.colors.forEach(({ texture }) => gl.deleteTexture(texture))
  if (target.depth) gl.deleteTexture(target.depth.texture)
}

export const bindRenderTarget = (gl: WebGL2RenderingContext, target: RenderTarget | null): void => {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null)
  gl.viewport(0, 0, target?.width ?? gl.drawingBufferWidth, target?.height ?? gl.drawingBufferHeight)
}
