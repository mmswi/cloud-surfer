import type { Particle } from '../effects/particles.ts'
import { PARTICLE_LIMIT } from '../effects/particles.ts'
import { lerp, smoothstep } from '../math/scalar.ts'
import { PARTICLE_FRAGMENT_SHADER, PARTICLE_VERTEX_SHADER } from '../shaders/particles.glsl.ts'
import type { UniformValue } from '../webgl/program.ts'
import { applyProgram, createShaderProgram } from '../webgl/program.ts'

const FLOATS_PER_PARTICLE = 10
const FADE_IN_SHARE = 0.08

export type DrawParticles = (particles: readonly Particle[], uniforms: Record<string, UniformValue>) => void

export const createParticleRenderer = (gl: WebGL2RenderingContext): DrawParticles => {
  const program = createShaderProgram(gl, PARTICLE_VERTEX_SHADER, PARTICLE_FRAGMENT_SHADER)
  const instances = new Float32Array(PARTICLE_LIMIT * FLOATS_PER_PARTICLE)
  const vertexArray = gl.createVertexArray()
  const instanceBuffer = gl.createBuffer()
  gl.bindVertexArray(vertexArray)
  gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer)
  gl.bufferData(gl.ARRAY_BUFFER, instances.byteLength, gl.DYNAMIC_DRAW)
  const attributeSizes = [4, 4, 2]
  let offset = 0
  attributeSizes.forEach((size, attribute) => {
    gl.enableVertexAttribArray(attribute)
    gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, FLOATS_PER_PARTICLE * 4, offset)
    gl.vertexAttribDivisor(attribute, 1)
    offset += size * 4
  })
  gl.bindVertexArray(null)

  return (particles, uniforms) => {
    if (particles.length === 0) return
    particles.forEach(({ position, velocity, age, lifetime, startSize, endSize, opacity, glow, smearSeconds, seed }, index) => {
      const lifeShare = age / lifetime
      const fade = smoothstep(0, FADE_IN_SHARE, lifeShare) * (1 - lifeShare)
      const start = index * FLOATS_PER_PARTICLE
      instances[start] = position.x
      instances[start + 1] = position.y
      instances[start + 2] = position.z
      instances[start + 3] = lerp(startSize, endSize, Math.sqrt(lifeShare))
      instances[start + 4] = velocity.x * smearSeconds
      instances[start + 5] = velocity.y * smearSeconds
      instances[start + 6] = velocity.z * smearSeconds
      instances[start + 7] = opacity * fade
      instances[start + 8] = seed
      instances[start + 9] = glow
    })

    applyProgram(gl, program, uniforms)
    gl.bindVertexArray(vertexArray)
    gl.bindBuffer(gl.ARRAY_BUFFER, instanceBuffer)
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, instances, 0, particles.length * FLOATS_PER_PARTICLE)
    gl.disable(gl.DEPTH_TEST)
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, particles.length)
    gl.disable(gl.BLEND)
    gl.bindVertexArray(null)
  }
}
