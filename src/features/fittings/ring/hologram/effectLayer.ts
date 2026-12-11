import { EFFECT_VERTEX_FLOATS, FLARE_FLOATS, packEffects, type PackedLayer } from './effects';
import { createProgram, createTexture, type Program } from './gl';
import { effectShaders, flareShaders } from './shaders';
import type { Skin } from './skin';

const FLOAT_BYTES = 4;
const VERTEX_BYTES = EFFECT_VERTEX_FLOATS * FLOAT_BYTES;
const FLARE_BYTES = FLARE_FLOATS * FLOAT_BYTES;
const INDEX_BYTES = 2;
const MASK_UNIT = 2;
const LAYER_UNIFORMS = [
  'time',
  'fill',
  'frame',
  'origin',
  'facing',
  'tint',
  'fresnel',
  'transforms',
  'scrolls',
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
  for (const attribute of [0, 1]) {
    gl.enableVertexAttribArray(attribute);
    gl.vertexAttribPointer(attribute, 4, gl.FLOAT, false, FLARE_BYTES, attribute * 16);
    gl.vertexAttribDivisor(attribute, 1);
  }
  gl.bindVertexArray(null);
  let textures: WebGLTexture[] = [];
  let layers: PackedLayer<WebGLTexture>[] = [];
  let flareCount = 0;
  return {
    set(sets: Skin['effects']) {
      for (const texture of textures) gl.deleteTexture(texture);
      const made = new Map<ImageBitmap, WebGLTexture>();
      const textureOf = (image: ImageBitmap) => {
        const texture = made.get(image) ?? createTexture(gl, [image]);
        made.set(image, texture);
        return texture;
      };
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
        maps: [textureOf(layer.maps[0]), textureOf(layer.maps[1]), textureOf(layer.maps[2])],
      }));
      flareCount = packed.flareCount;
      textures = [...made.values()];
    },
    draw(select: (program: Program) => void, time: number, fill: number) {
      if (layers.length === 0 && flareCount === 0) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX);
      gl.depthMask(false);
      if (layers.length > 0) {
        select(mesh);
        gl.uniform1f(at.time, time);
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
          gl.uniform4fv(at.scrolls, layer.scrolls);
          gl.uniform1f(at.single, layer.single);
          gl.uniform1f(at.perVertex, layer.twoSided ? 1 : 0);
          gl.drawElements(gl.TRIANGLES, layer.count, gl.UNSIGNED_SHORT, layer.first * INDEX_BYTES);
        }
        gl.bindSampler(MASK_UNIT, null);
        gl.frontFace(gl.CCW);
        gl.disable(gl.CULL_FACE);
        gl.activeTexture(gl.TEXTURE0);
      }
      if (flareCount > 0) {
        select(flare);
        gl.uniform1f(flareFill, fill);
        gl.bindVertexArray(flareArray);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, flareCount);
      }
      gl.bindVertexArray(null);
      gl.depthMask(true);
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
    },
  };
}
