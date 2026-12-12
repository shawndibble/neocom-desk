import {
  EFFECT_VERTEX_FLOATS,
  FLARE_FLOATS,
  layerOffsets,
  packEffects,
  type EffectDraws,
  type PackedLayer,
} from './effects';
import { addingLight, createProgram, createTextureMemo, type Program } from './gl';
import { effectShaders, flareShaders } from './shaders';

const FLOAT_BYTES = 4;
const VERTEX_BYTES = EFFECT_VERTEX_FLOATS * FLOAT_BYTES;
const FLARE_BYTES = FLARE_FLOATS * FLOAT_BYTES;
const INDEX_BYTES = 2;
const MASK_UNIT = 2;
const LAYER_UNIFORMS = [
  'fill',
  'frame',
  'origin',
  'facing',
  'tint',
  'fresnel',
  'transforms',
  'offsets',
  'single',
  'perVertex',
] as const;

export function createEffectLayer(gl: WebGL2RenderingContext) {
  const mesh = createProgram(gl, effectShaders);
  const flare = createProgram(gl, flareShaders);
  gl.useProgram(mesh.program);
  ['layer1', 'layer2', 'mask'].forEach((name, unit) => gl.uniform1i(mesh.uniform(name), unit));
  const at = Object.fromEntries(LAYER_UNIFORMS.map((name) => [name, mesh.uniform(name)])) as Record<
    (typeof LAYER_UNIFORMS)[number],
    WebGLUniformLocation | null
  >;
  const flareFill = flare.uniform('fill');
  const clamped = gl.createSampler();
  gl.samplerParameteri(clamped, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(clamped, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.samplerParameteri(clamped, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const meshArray = gl.createVertexArray();
  const flareArray = gl.createVertexArray();
  const vertexBuffer = gl.createBuffer();
  const indexBuffer = gl.createBuffer();
  const flareBuffer = gl.createBuffer();
  gl.bindVertexArray(meshArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
  [3, 3, 2].reduce((offset, size, attribute) => {
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, size, gl.FLOAT, false, VERTEX_BYTES, offset * FLOAT_BYTES);
    return offset + size;
  }, 0);
  gl.bindVertexArray(flareArray);
  gl.bindBuffer(gl.ARRAY_BUFFER, flareBuffer);
  for (const attribute of [0, 1, 2, 3]) {
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, FLARE_BYTES, attribute * 16);
    gl.vertexAttribDivisor(attribute, 1);
  }
  gl.bindVertexArray(null);
  const textures = createTextureMemo(gl);
  let layers: PackedLayer<WebGLTexture>[] = [];
  let flareCount = 0;
  return {
    set(sets: readonly EffectDraws<ImageBitmap>[]) {
      textures.clear();
      const packed = packEffects(sets);
      gl.bindVertexArray(meshArray);
      gl.bindBuffer(gl.ARRAY_BUFFER, vertexBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, packed.vertices, gl.STATIC_DRAW);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, packed.indices, gl.STATIC_DRAW);
      gl.bindVertexArray(null);
      gl.bindBuffer(gl.ARRAY_BUFFER, flareBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, packed.flares, gl.STATIC_DRAW);
      layers = packed.layers.map((layer) => ({
        ...layer,
        maps: [textures.of(layer.maps[0]), textures.of(layer.maps[1]), textures.of(layer.maps[2])],
      }));
      flareCount = packed.flareCount;
    },
    draw(select: (program: Program) => void, time: number, fill: number) {
      if (layers.length === 0 && flareCount === 0) return;
      addingLight(gl, true);
      if (layers.length > 0) {
        select(mesh);
        gl.uniform1f(at.fill, fill);
        gl.bindVertexArray(meshArray);
        for (const layer of layers) {
          for (let unit = 0; unit < layer.maps.length; unit++) {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, layer.maps[unit]!);
          }
          gl.bindSampler(MASK_UNIT, layer.clamp ? clamped : null);
          if (layer.twoSided) gl.disable(gl.CULL_FACE);
          else gl.enable(gl.CULL_FACE);
          gl.frontFace(layer.mirrored ? gl.CW : gl.CCW);
          gl.uniformMatrix3fv(at.frame, false, layer.frame);
          gl.uniform3fv(at.origin, layer.origin);
          gl.uniform1f(at.facing, layer.facing);
          gl.uniform3fv(at.tint, layer.color);
          gl.uniform3fv(at.fresnel, layer.fresnel);
          gl.uniform4fv(at.transforms, layer.transforms);
          gl.uniform2fv(at.offsets, layerOffsets(layer, time));
          gl.uniform1f(at.single, layer.single);
          gl.uniform1f(at.perVertex, layer.twoSided ? 1 : 0);
          gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_SHORT, layer.first * INDEX_BYTES);
        }
        gl.bindSampler(MASK_UNIT, null);
        gl.frontFace(gl.CCW);
        gl.disable(gl.CULL_FACE);
      }
      if (flareCount > 0) {
        select(flare);
        gl.uniform1f(flareFill, fill);
        gl.bindVertexArray(flareArray);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flareCount);
      }
      addingLight(gl, false);
    },
  };
}
