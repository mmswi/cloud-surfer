import type { TextureBinding } from '../webgl/program.ts'
import { createFullScreenProgram, drawFullScreen } from '../webgl/full-screen-pass.ts'

const VOLUME_SIZE = 96

// Red: soft billows (Perlin shaped by Worley), the body of a cloud. Green: small Worley bubbles, its
// ruffled edge. Every lattice wraps at the volume border, so the texture tiles without seams.
const NOISE_FRAGMENT_SHADER = `
in vec2 vUv;
out vec4 color;
uniform float uSlice;

vec3 hashCell(vec3 cell) {
  uvec3 bits = uvec3(ivec3(cell) + 4096) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uvec3 mixed = (bits.x ^ bits.y ^ bits.z) * uvec3(1597334673u, 3812015801u, 2798796415u);
  return vec3(mixed) / float(0xffffffffu);
}

float worley(vec3 position, float cellCount) {
  vec3 scaled = position * cellCount;
  vec3 cell = floor(scaled);
  vec3 inCell = scaled - cell;
  float nearest = 1.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 neighbour = vec3(x, y, z);
    vec3 toPoint = neighbour + hashCell(mod(cell + neighbour, cellCount)) - inCell;
    nearest = min(nearest, dot(toPoint, toPoint));
  }
  return 1.0 - sqrt(nearest);
}

float perlin(vec3 position, float cellCount) {
  vec3 scaled = position * cellCount;
  vec3 cell = floor(scaled);
  vec3 inCell = scaled - cell;
  vec3 eased = inCell * inCell * inCell * (inCell * (inCell * 6.0 - 15.0) + 10.0);
  float total = 0.0;
  for (int x = 0; x <= 1; x++) for (int y = 0; y <= 1; y++) for (int z = 0; z <= 1; z++) {
    vec3 corner = vec3(x, y, z);
    vec3 gradient = hashCell(mod(cell + corner, cellCount)) * 2.0 - 1.0;
    vec3 weight = mix(1.0 - eased, eased, corner);
    total += weight.x * weight.y * weight.z * dot(gradient, inCell - corner);
  }
  return total;
}

void main() {
  vec3 position = vec3(vUv, uSlice);
  float body = perlin(position, 4.0) + 0.5 * perlin(position, 8.0) + 0.25 * perlin(position, 16.0);
  float bubbles = worley(position, 4.0) * 0.6 + worley(position, 8.0) * 0.28 + worley(position, 16.0) * 0.12;
  float ruffles = worley(position, 8.0) * 0.6 + worley(position, 16.0) * 0.28 + worley(position, 32.0) * 0.12;
  float billows = clamp(bubbles + body * 0.45, 0.0, 1.0);
  color = vec4(smoothstep(0.15, 0.95, billows), smoothstep(0.1, 0.95, ruffles), 0.0, 1.0);
}`

export const createNoiseVolume = (gl: WebGL2RenderingContext): TextureBinding => {
  const texture = gl.createTexture()!
  const levelCount = Math.floor(Math.log2(VOLUME_SIZE)) + 1
  gl.bindTexture(gl.TEXTURE_3D, texture)
  gl.texStorage3D(gl.TEXTURE_3D, levelCount, gl.RGBA8, VOLUME_SIZE, VOLUME_SIZE, VOLUME_SIZE)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  for (const wrapAxis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) {
    gl.texParameteri(gl.TEXTURE_3D, wrapAxis, gl.REPEAT)
  }

  const program = createFullScreenProgram(gl, NOISE_FRAGMENT_SHADER)
  const framebuffer = gl.createFramebuffer()
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.viewport(0, 0, VOLUME_SIZE, VOLUME_SIZE)
  for (let slice = 0; slice < VOLUME_SIZE; slice++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, texture, 0, slice)
    drawFullScreen(gl, program, { uSlice: (slice + 0.5) / VOLUME_SIZE })
  }
  gl.deleteFramebuffer(framebuffer)
  gl.deleteProgram(program.program)
  gl.bindTexture(gl.TEXTURE_3D, texture)
  gl.generateMipmap(gl.TEXTURE_3D)
  return { texture, target: gl.TEXTURE_3D }
}
