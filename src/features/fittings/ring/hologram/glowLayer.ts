import type { TriangleRun } from './areaDraws';
import type { ShownHull } from './floatingPieces';
import { addingLight, createProgram, createTextureMemo, type Program } from './gl';
import { moveGlows, packGlows, type PackedGlows } from './glows';
import { glowShaders } from './shaders';
import type { Skin } from './skin';

const UNIFORMS = ['fill', 'count', 'rows', 'looks', 'hues', 'moved'] as const;
const NEARER = -1;
const INDEX_BYTES = 4;

export function createGlowLayer(
  gl: WebGL2RenderingContext,
  hull: Pick<ShownHull, 'centre' | 'size'>
) {
  const program = createProgram(gl, glowShaders);
  gl.useProgram(program.program);
  ['mask', 'glow'].forEach((name, unit) => gl.uniform1i(program.uniform(name), unit));
  gl.uniform3fv(program.uniform('centre'), hull.centre);
  gl.uniform1f(program.uniform('size'), hull.size);
  const at = Object.fromEntries(UNIFORMS.map((name) => [name, program.uniform(name)])) as Record<
    (typeof UNIFORMS)[number],
    WebGLUniformLocation | null
  >;
  const textures = createTextureMemo(gl);
  let drawn: PackedGlows<WebGLTexture>[] = [];
  return {
    program,
    set(sets: Skin['glows'], tints: Skin['glowTints']) {
      textures.clear();
      drawn = packGlows(sets, tints).map((set) => ({
        ...set,
        maps: [textures.of(set.maps[0]), textures.of(set.maps[1])],
      }));
    },
    draw(
      select: (program: Program) => void,
      time: number,
      fill: number,
      runs: readonly TriangleRun[]
    ) {
      if (drawn.length === 0) return;
      gl.bindVertexArray(null);
      addingLight(gl, true);
      gl.enable(gl.CULL_FACE);
      gl.enable(gl.POLYGON_OFFSET_FILL);
      gl.polygonOffset(NEARER, NEARER);
      select(program);
      gl.uniform1f(at.fill, fill);
      for (const set of drawn) {
        for (let unit = 0; unit < set.maps.length; unit++) {
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, set.maps[unit]!);
        }
        gl.uniform1i(at.count, set.count);
        gl.uniform4fv(at.rows, set.rows);
        gl.uniform4fv(at.looks, set.looks);
        gl.uniform3fv(at.hues, set.hues);
        gl.uniform4fv(at.moved, moveGlows(set, time));
        for (const { first, count } of runs)
          gl.drawElements(gl.TRIANGLES, count * 3, gl.UNSIGNED_INT, first * INDEX_BYTES * 3);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.disable(gl.CULL_FACE);
      addingLight(gl, false);
    },
  };
}
