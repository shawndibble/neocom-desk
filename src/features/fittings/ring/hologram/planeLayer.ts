import { createProgram, createTexture, type Program } from './gl';
import { packPlanes, PLANE_FLOATS } from './planes';
import { planeShaders } from './shaders';
import type { Skin } from './skin';

const ATTRIBUTES = PLANE_FLOATS / 4;
const ATTRIBUTE_BYTES = 16;
const BYTES = PLANE_FLOATS * 4;

interface DrawnSet {
  vertexArray: WebGLVertexArrayObject;
  count: number;
  maps: WebGLTexture[];
  haze: number;
  atlas: number;
}

export function createPlaneLayer(gl: WebGL2RenderingContext) {
  const planes = createProgram(gl, planeShaders);
  gl.useProgram(planes.program);
  ['layer1', 'layer2', 'mask'].forEach((name, unit) => gl.uniform1i(planes.uniform(name), unit));
  const buffer = gl.createBuffer();
  let textures: WebGLTexture[] = [];
  let drawn: DrawnSet[] = [];
  return {
    set(sets: Skin['planes'], tints: Skin['planeTints']) {
      for (const texture of textures) gl.deleteTexture(texture);
      for (const { vertexArray } of drawn) gl.deleteVertexArray(vertexArray);
      const made = new Map<ImageBitmap, WebGLTexture>();
      const textureOf = (image: ImageBitmap) => {
        const texture = made.get(image) ?? createTexture(gl, [image]);
        made.set(image, texture);
        return texture;
      };
      const { data, runs } = packPlanes(sets, tints);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      drawn = sets.map((set, i) => {
        const { first, count } = runs[i]!;
        const vertexArray = gl.createVertexArray();
        gl.bindVertexArray(vertexArray);
        for (let attribute = 0; attribute < ATTRIBUTES; attribute++) {
          gl.enableVertexAttribArray(attribute);
          gl.vertexAttribPointer(
            attribute,
            4,
            gl.FLOAT,
            false,
            BYTES,
            first * BYTES + attribute * ATTRIBUTE_BYTES
          );
          gl.vertexAttribDivisor(attribute, 1);
        }
        return {
          vertexArray,
          count,
          maps: set.maps.map(textureOf),
          haze: set.haze,
          atlas: Math.max(1, set.atlas),
        };
      });
      gl.bindVertexArray(null);
      textures = [...made.values()];
    },
    draw(select: (program: Program) => void, time: number, fill: number) {
      if (drawn.length === 0) return;
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.blendEquationSeparate(gl.FUNC_ADD, gl.MAX);
      gl.depthMask(false);
      select(planes);
      gl.uniform1f(planes.uniform('time'), time);
      gl.uniform1f(planes.uniform('fill'), fill);
      for (const { vertexArray, count, maps, haze, atlas } of drawn) {
        for (let unit = 0; unit < maps.length; unit++) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, maps[unit]!);
        }
        gl.uniform1f(planes.uniform('haze'), haze);
        gl.uniform1f(planes.uniform('atlas'), atlas);
        gl.bindVertexArray(vertexArray);
        gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
      }
      gl.bindVertexArray(null);
      gl.activeTexture(gl.TEXTURE0);
      gl.depthMask(true);
      gl.blendEquation(gl.FUNC_ADD);
      gl.disable(gl.BLEND);
    },
  };
}
