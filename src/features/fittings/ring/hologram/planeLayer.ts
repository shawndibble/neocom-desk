import { addingLight, createProgram, createTextureMemo, type Program } from './gl';
import { packPlanes, PLANE_FLOATS, SCROLL_FLOATS, scrolled } from './planes';
import { planeShaders } from './shaders';
import type { Skin } from './skin';

const ATTRIBUTES = PLANE_FLOATS / 4;
const ATTRIBUTE_BYTES = 16;
const BYTES = PLANE_FLOATS * 4;
const SCROLL_BYTES = SCROLL_FLOATS * 4;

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
  const scrollBuffer = gl.createBuffer();
  const textures = createTextureMemo(gl);
  let rates: Float32Array = new Float32Array(0);
  let offsets = new Float32Array(0);
  let drawn: DrawnSet[] = [];
  return {
    set(sets: Skin['planes'], tints: Skin['planeTints']) {
      textures.clear();
      for (const { vertexArray } of drawn) gl.deleteVertexArray(vertexArray);
      const packed = packPlanes(sets, tints);
      const { runs } = packed;
      rates = packed.rates;
      offsets = new Float32Array(rates.length);
      gl.bindBuffer(gl.ARRAY_BUFFER, scrollBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, offsets, gl.DYNAMIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, packed.data, gl.STATIC_DRAW);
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
        gl.bindBuffer(gl.ARRAY_BUFFER, scrollBuffer);
        gl.enableVertexAttribArray(ATTRIBUTES);
        gl.vertexAttribPointer(ATTRIBUTES, 4, gl.FLOAT, false, SCROLL_BYTES, first * SCROLL_BYTES);
        gl.vertexAttribDivisor(ATTRIBUTES, 1);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        return {
          vertexArray,
          count,
          maps: set.maps.map(textures.of),
          haze: set.haze,
          atlas: Math.max(1, set.atlas),
        };
      });
      gl.bindVertexArray(null);
    },
    draw(select: (program: Program) => void, time: number, fill: number) {
      if (drawn.length === 0) return;
      addingLight(gl, true);
      select(planes);
      gl.bindBuffer(gl.ARRAY_BUFFER, scrollBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, scrolled(offsets, rates, time));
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
      addingLight(gl, false);
    },
  };
}
