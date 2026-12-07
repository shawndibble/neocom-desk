import type { Eye } from './camera';
import { createLightBuffer, createProgram, createTexture, type Program } from './gl';
import type { Files } from './load';
import type { Skin } from './skin';
import { finishShaders, gridShaders, hullShaders, nebulaShaders, skinShaders } from './shaders';
const BEHIND = 0.15;
const GRID_CELL = 182;
const GRID_DEPTH = 0.91;
export function createScene(gl: WebGL2RenderingContext, { hull, normalMaps, nebula, grid }: Files) {
  const programs = {
    nebula: createProgram(gl, nebulaShaders),
    hull: createProgram(gl, hullShaders),
    grid: createProgram(gl, gridShaders),
    finish: createProgram(gl, finishShaders),
    skin: createProgram(gl, skinShaders),
  };
  const light = createLightBuffer(gl);
  const textures = {
    nebula: createTexture(gl, nebula),
    normalMaps: normalMaps.map((image) => createTexture(gl, [image])),
    grid: createTexture(gl, [grid]),
  };
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, hull.vertexData, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, hull.indices, gl.STATIC_DRAW);
  [3, 3, 2].forEach((size, i) => {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, size, gl.FLOAT, false, 32, i * 12);
  });
  const lowest = (hull.origin[1]! - hull.centre[1]!) / hull.size;
  const cell = GRID_CELL / hull.size;
  gl.useProgram(programs.hull.program);
  gl.uniform3fv(programs.hull.uniform('centre'), hull.centre);
  gl.uniform1f(programs.hull.uniform('size'), hull.size);
  gl.useProgram(programs.skin.program);
  gl.uniform3fv(programs.skin.uniform('centre'), hull.centre);
  gl.uniform1f(programs.skin.uniform('size'), hull.size);
  gl.uniform1f(programs.skin.uniform('reach'), hull.radius / hull.size);
  gl.uniform1i(programs.skin.uniform('normalMap'), 0);
  gl.uniform1i(programs.skin.uniform('skin'), 2);
  gl.uniform1i(programs.skin.uniform('nebula'), 3);
  gl.useProgram(programs.grid.program);
  gl.uniform1f(programs.grid.uniform('height'), Math.min(-Math.max(GRID_DEPTH, cell / 2), lowest));
  gl.uniform1f(programs.grid.uniform('cell'), cell);
  gl.useProgram(programs.finish.program);
  gl.uniform1i(programs.finish.uniform('mean'), 1);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.depthFunc(gl.LEQUAL);
  const drawHull = (strength: number) => {
    gl.uniform1f(programs.hull.uniform('strength'), strength);
    let first = 0;
    hull.parts.forEach(({ triangles }, i) => {
      gl.bindTexture(gl.TEXTURE_2D, textures.normalMaps[i]!);
      gl.drawElements(gl.TRIANGLES, triangles * 3, gl.UNSIGNED_INT, first * 12);
      first += triangles;
    });
  };
  let skinTextures: (WebGLTexture | null)[] = [];
  let colors: Skin['colors'] | null = null;
  let fill = 0;
  let space = 0;
  const drawSkin = (select: (program: Program) => void) => {
    if (colors === null || fill <= 0) return;
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.CULL_FACE);
    select(programs.skin);
    gl.uniform3fv(programs.skin.uniform('primary'), colors.primary);
    const slots = Array.from({ length: 4 }, (_, i) => colors!.materials[i] ?? colors!.materials[0]);
    gl.uniform3fv(
      programs.skin.uniform('slotColor'),
      slots.flatMap((slot) => slot?.color ?? [0.3, 0.3, 0.3])
    );
    gl.uniform2fv(
      programs.skin.uniform('slotSurface'),
      slots.flatMap((slot) => [slot?.metal ?? 0.5, slot?.rough ?? 0.5])
    );
    gl.uniform3fv(programs.skin.uniform('secondary'), colors.secondary);
    gl.uniform1f(programs.skin.uniform('fill'), fill);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
    gl.activeTexture(gl.TEXTURE0);
    let first = 0;
    hull.parts.forEach(({ triangles }, i) => {
      const texture = skinTextures[i];
      if (texture) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, textures.normalMaps[i]!);
        gl.drawElements(gl.TRIANGLES, triangles * 3, gl.UNSIGNED_INT, first * 12);
      }
      first += triangles;
    });
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
  };
  const draw = ({ position, view }: Eye) => {
    const select = ({ program, uniform }: Program) => {
      gl.useProgram(program);
      gl.uniform3fv(uniform('eye'), position);
      gl.uniformMatrix3fv(uniform('view'), false, view);
    };
    light.bind();
    gl.enable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    select(programs.nebula);
    gl.uniform1f(programs.nebula.uniform('space'), space);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.CULL_FACE);
    if (fill < 1 || colors === null) {
      select(programs.hull);
      drawHull(BEHIND);
      gl.depthMask(true);
      drawHull(0);
      drawHull(1 - BEHIND);
    }
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    select(programs.grid);
    gl.uniform1f(programs.grid.uniform('space'), space);
    gl.bindTexture(gl.TEXTURE_2D, textures.grid);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    light.measure();
    gl.disable(gl.BLEND);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(programs.finish.program);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, light.mean);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, light.texture);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, null);
    drawSkin(select);
  };
  return {
    draw,
    setSkin(skin: Skin) {
      skinTextures = skin.sets.map((image) => (image ? createTexture(gl, [image]) : null));
      colors = skin.colors;
    },
    setFill(value: number) {
      fill = value;
      const spaced = Math.min(1, Math.max(0, (value - 0.35) / 0.65));
      space = spaced * spaced * (3 - 2 * spaced);
    },
    get skinned() {
      return colors !== null;
    },
  };
}
