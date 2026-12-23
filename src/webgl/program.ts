export interface TextureBinding {
  texture: WebGLTexture
  target: number
}

export type UniformValue = number | readonly number[] | Float32Array | TextureBinding

interface UniformSlot {
  location: WebGLUniformLocation
  type: number
  isArray: boolean
}

export interface ShaderProgram {
  program: WebGLProgram
  uniformSlots: Map<string, UniformSlot>
}

const SHADER_HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
`

const compileShader = (gl: WebGL2RenderingContext, type: number, source: string): WebGLShader => {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, SHADER_HEADER + source)
  gl.compileShader(shader)
  const isCompiled = gl.getShaderParameter(shader, gl.COMPILE_STATUS) as boolean
  if (!isCompiled && !gl.isContextLost()) {
    throw new Error(`Shader failed to compile: ${gl.getShaderInfoLog(shader)}`)
  }
  return shader
}

export const createShaderProgram = (
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): ShaderProgram => {
  const program = gl.createProgram()!
  gl.attachShader(program, compileShader(gl, gl.VERTEX_SHADER, vertexSource))
  gl.attachShader(program, compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource))
  gl.linkProgram(program)
  const isLinked = gl.getProgramParameter(program, gl.LINK_STATUS) as boolean
  if (!isLinked && !gl.isContextLost()) {
    throw new Error(`Program failed to link: ${gl.getProgramInfoLog(program)}`)
  }

  const uniformSlots = new Map<string, UniformSlot>()
  const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
  for (let index = 0; index < uniformCount; index++) {
    const { name, type } = gl.getActiveUniform(program, index)!
    const location = gl.getUniformLocation(program, name)
    if (location) uniformSlots.set(name.replace('[0]', ''), { location, type, isArray: name.endsWith('[0]') })
  }
  return { program, uniformSlots }
}

const isTextureBinding = (value: UniformValue): value is TextureBinding =>
  typeof value === 'object' && 'texture' in value

// Uniforms are set by name; the type comes from the compiled shader, so a call site cannot pick the
// wrong gl.uniform* variant. Names the shader does not use are skipped, because the compiler removes
// unused uniforms.
export const applyProgram = (
  gl: WebGL2RenderingContext,
  { program, uniformSlots }: ShaderProgram,
  uniforms: Record<string, UniformValue>,
): void => {
  gl.useProgram(program)
  let nextTextureUnit = 0
  for (const [name, value] of Object.entries(uniforms)) {
    const slot = uniformSlots.get(name)
    if (!slot) continue

    if (isTextureBinding(value)) {
      gl.activeTexture(gl.TEXTURE0 + nextTextureUnit)
      gl.bindTexture(value.target, value.texture)
      gl.uniform1i(slot.location, nextTextureUnit)
      nextTextureUnit += 1
      continue
    }

    const numbers = typeof value === 'number' ? [value] : value
    if (slot.type === gl.FLOAT_MAT4) gl.uniformMatrix4fv(slot.location, false, numbers)
    else if (slot.type === gl.FLOAT_VEC4) gl.uniform4fv(slot.location, numbers)
    else if (slot.type === gl.FLOAT_VEC3) gl.uniform3fv(slot.location, numbers)
    else if (slot.type === gl.FLOAT_VEC2) gl.uniform2fv(slot.location, numbers)
    else if (slot.type === gl.INT || slot.type === gl.BOOL) gl.uniform1iv(slot.location, numbers)
    else gl.uniform1fv(slot.location, numbers)
  }
}
