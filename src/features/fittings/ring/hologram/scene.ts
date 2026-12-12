import type { Eye } from './camera';
import {
  createFlatTexture,
  createLightBuffer,
  createPlainTexture,
  createProgram,
  createTexture,
  type Program,
} from './gl';
import { MAX_ENGINES } from './engines';
import { areaDraws, shownRuns, type TriangleRun } from './areaDraws';
import { createEffectLayer } from './effectLayer';
import { createGlowLayer } from './glowLayer';
import type { Files } from './load';
import { createPlaneLayer } from './planeLayer';
import { packPointLights } from './pointLights';
import { recessShading, skinEffects, type Cone, type IdlePose, type Skin } from './skin';
import { dropFloatingPieces, type ShownHull } from './floatingPieces';
import { unpackMoves } from './moves';
import {
  copyBones,
  lightSlots,
  liveness,
  loopTimes,
  MAX_LIGHT_BONES,
  placedVertices,
  posedReach,
  stillPose,
  type Posed,
} from './pose';
import { unpackSpins } from './spins';
import {
  isStanceKind,
  overlayParts,
  StanceDirector,
  unpackStances,
  type StanceEntry,
  type StanceKind,
  type Stances,
} from './stances';
import {
  finishShaders,
  gridShaders,
  hullShaders,
  engineShaders,
  copyShaders,
  lightShaders,
  nebulaShaders,
  shadowShaders,
  MAX_DECALS,
  MAX_LIGHTS,
  skinShaders,
  toneShaders,
} from './shaders';
const SHADOW_SIZE = 2048;
const KEY: [number, number, number] = (() => {
  const raw = [0.539, 0.539, 0.647];
  const length = Math.hypot(...raw);
  return raw.map((value) => value / length) as [number, number, number];
})();
const SHADOW_RIGHT = (() => {
  const raw = [KEY[2], 0, -KEY[0]];
  const length = Math.hypot(...raw);
  return raw.map((value) => value / length) as [number, number, number];
})();
const SHADOW_UP: [number, number, number] = [
  KEY[1] * SHADOW_RIGHT[2] - KEY[2] * SHADOW_RIGHT[1],
  KEY[2] * SHADOW_RIGHT[0] - KEY[0] * SHADOW_RIGHT[2],
  KEY[0] * SHADOW_RIGHT[1] - KEY[1] * SHADOW_RIGHT[0],
];
const PLAIN_SURFACE = [200, 0, 0, 0];
const OPEN_EVERYWHERE = [255, 255, 255, 255];
const BEHIND = 0.15;
const CONE_LENGTH = 0.65;
const CONE_WIDTH = 0.6;
const GRID_CELL = 182;
const GRID_DEPTH = 0.91;
export function createScene(
  gl: WebGL2RenderingContext,
  { hull, whole, normalMaps, nebula, grid }: Files
) {
  const programs = {
    nebula: createProgram(gl, nebulaShaders),
    hull: createProgram(gl, hullShaders),
    grid: createProgram(gl, gridShaders),
    finish: createProgram(gl, finishShaders),
    skin: createProgram(gl, skinShaders),
    shadow: createProgram(gl, shadowShaders),
    engine: createProgram(gl, engineShaders),
    light: createProgram(gl, lightShaders),
    tone: createProgram(gl, toneShaders),
    copy: createProgram(gl, copyShaders),
  };
  const light = createLightBuffer(gl);
  const planes = createPlaneLayer(gl);
  const effects = createEffectLayer(gl);
  const glows = createGlowLayer(gl, hull);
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
  gl.uniform1i(programs.skin.uniform('shadowMap'), 4);
  gl.uniform1i(programs.skin.uniform('decals'), 5);
  gl.uniform1i(programs.skin.uniform('surface'), 6);
  gl.uniform1i(programs.skin.uniform('occlusionMap'), 7);
  gl.uniform3fv(programs.skin.uniform('shadowRight'), SHADOW_RIGHT);
  gl.uniform3fv(programs.skin.uniform('shadowUp'), SHADOW_UP);
  for (const followed of [programs.light, programs.engine]) {
    gl.useProgram(followed.program);
    gl.uniform3fv(followed.uniform('centre'), hull.centre);
    gl.uniform1f(followed.uniform('size'), hull.size);
  }
  gl.useProgram(programs.shadow.program);
  gl.uniform3fv(programs.shadow.uniform('centre'), hull.centre);
  gl.uniform1f(programs.shadow.uniform('size'), hull.size);
  gl.uniform3fv(programs.shadow.uniform('shadowRight'), SHADOW_RIGHT);
  gl.uniform3fv(programs.shadow.uniform('shadowUp'), SHADOW_UP);
  gl.uniform3fv(programs.shadow.uniform('keyDirection'), KEY);
  const shadowTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  const shadowFramebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shadowTexture, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  let pieces: ShownHull = hull;
  let partTriangles = pieces.parts.map(({ triangles }) => triangles);
  let triangleCount = partTriangles.reduce((sum, triangles) => sum + triangles, 0);
  const showPieces = (next: ShownHull) => {
    if (next.indices !== pieces.indices)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, next.indices, gl.STATIC_DRAW);
    pieces = next;
    partTriangles = pieces.parts.map(({ triangles }) => triangles);
    triangleCount = partTriangles.reduce((sum, triangles) => sum + triangles, 0);
  };
  const posedBy = (spun: Program) => ({
    program: spun.program,
    turns: spun.uniform('boneTurns'),
    shifts: spun.uniform('boneShifts'),
  });
  const spinPrograms = [programs.hull, programs.skin, programs.shadow, glows.program].map(posedBy);
  const riderPrograms = [programs.light, programs.engine].map(posedBy);
  const lightPose = stillPose(MAX_LIGHT_BONES);
  let lightBones = new Uint8Array(0);
  const setReach = (reach: number) => {
    gl.useProgram(programs.shadow.program);
    gl.uniform1f(programs.shadow.uniform('reach'), reach);
    gl.useProgram(programs.skin.program);
    gl.uniform1f(programs.skin.uniform('shadowReach'), reach);
  };
  setReach(hull.radius / hull.size);
  const boneBuffer = gl.createBuffer();
  let spins: Posed | null = null;
  let live = liveness(false, null);
  let follows = new Uint8Array(0);
  let posedFrom: {
    moves: unknown;
    spins: unknown;
    lights: number;
    stances: unknown;
    reach: number;
  } | null = null;
  let lastIdle: IdlePose | null = null;
  let stanceEntry: StanceEntry | null = null;
  let stances: Stances | null = null;
  let director: StanceDirector | null = null;
  let stanceKind: StanceKind = 'defense';
  let stancePending = false;
  let riderStart = { cones: 0, engines: 0 };
  let engineLooks: number[] = [];
  let coneLooks: number[] = [];
  const lookRiders = () => {
    engineLooks = engines.flatMap((_, i) => [0, 0, follows[riderStart.engines + i] ?? 0, 0]);
    coneLooks = cones.flatMap(([, , , , width, intensity], i) => [
      width * CONE_WIDTH,
      intensity,
      follows[riderStart.cones + i] ?? 0,
      0,
    ]);
  };
  const poseSpins = (posed: Posed, seconds: number | null, now: number | null = seconds) => {
    posed.pose(seconds);
    if (stances !== null && director !== null) {
      const frame = director.frame(now ?? time);
      const clip = stances.clips.get(frame.clip);
      if (clip) {
        clip.pose(isStanceKind(frame.clip) ? seconds : frame.seconds);
        overlayParts(posed, clip, stances.parts);
      }
    }
    for (let i = 0; i < spinPrograms.length; i++) {
      const spun = spinPrograms[i]!;
      gl.useProgram(spun.program);
      gl.uniform4fv(spun.turns, posed.turns);
      gl.uniform3fv(spun.shifts, posed.shifts);
    }
    copyBones(posed, lightBones, lightPose);
    for (const rider of riderPrograms) {
      gl.useProgram(rider.program);
      gl.uniform4fv(rider.turns, lightPose.turns);
      gl.uniform3fv(rider.shifts, lightPose.shifts);
    }
  };
  const renderShadow = () => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadowFramebuffer);
    gl.viewport(0, 0, SHADOW_SIZE, SHADOW_SIZE);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(programs.shadow.program);
    gl.drawElements(gl.TRIANGLES, triangleCount * 3, gl.UNSIGNED_INT, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  };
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
    partTriangles.forEach((triangles, i) => {
      gl.bindTexture(gl.TEXTURE_2D, textures.normalMaps[i]!);
      gl.drawElements(gl.TRIANGLES, triangles * 3, gl.UNSIGNED_INT, first * 12);
      first += triangles;
    });
  };
  let skinTextures: (WebGLTexture | null)[] = [];
  let skinNormals: (WebGLTexture | null)[] = [];
  let skinSurfaces: (WebGLTexture | null)[] = [];
  const plainSurface = createPlainTexture(gl, PLAIN_SURFACE);
  const openEverywhere = createPlainTexture(gl, OPEN_EVERYWHERE);
  let occlusionTexture: WebGLTexture | null = null;
  let decalTexture: WebGLTexture | null = null;
  let decalRows: number[] = [];
  let decalAxes: number[] = [];
  let decalCount = 0;
  let colors: Skin['colors'] | null = null;
  let draws = areaDraws(partTriangles, null);
  let glowRuns: TriangleRun[] = [];
  const paints = new Map<
    number,
    { diffuse: number[]; fresnel: number[]; dust: number[]; gloss: number[]; glow: number[] }
  >();
  let fill = 0;
  let time = 0;
  let engines: number[][] = [];
  let cones: Cone[] = [];
  let spots: number[] = [];
  let looks: number[] = [];
  let lightCount = 0;
  let space = 0;
  const drawLight = ({ program }: Program) => {
    gl.useProgram(program);
    gl.bindTexture(gl.TEXTURE_2D, light.texture);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, null);
  };
  const drawPaint = (select: (program: Program) => void, hullPaint: Skin['colors']) => {
    if (fill < 1) gl.enable(gl.CULL_FACE);
    select(programs.skin);
    let painted = -1;
    const paint = (type: number) => {
      if (type === painted) return;
      painted = type;
      const { materials, glow } = hullPaint.areas?.[type] ?? hullPaint;
      const sent = paints.get(type) ?? {
        diffuse: materials.flatMap((material) => material.diffuse),
        fresnel: materials.flatMap((material) => material.fresnel),
        dust: materials.flatMap((material) => material.dust),
        gloss: materials.map((material) => material.gloss),
        glow,
      };
      paints.set(type, sent);
      gl.uniform3fv(programs.skin.uniform('slotDiffuse'), sent.diffuse);
      gl.uniform3fv(programs.skin.uniform('slotFresnel'), sent.fresnel);
      gl.uniform3fv(programs.skin.uniform('slotDust'), sent.dust);
      gl.uniform1fv(programs.skin.uniform('slotGloss'), sent.gloss);
      gl.uniform3fv(programs.skin.uniform('glowColor'), sent.glow);
    };
    gl.uniform1f(programs.skin.uniform('fill'), fill);
    gl.uniform1f(programs.skin.uniform('time'), time);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, textures.nebula);
    gl.activeTexture(gl.TEXTURE4);
    gl.bindTexture(gl.TEXTURE_2D, shadowTexture);
    gl.activeTexture(gl.TEXTURE5);
    gl.bindTexture(gl.TEXTURE_2D, decalTexture);
    gl.activeTexture(gl.TEXTURE7);
    gl.bindTexture(gl.TEXTURE_2D, occlusionTexture ?? openEverywhere);
    gl.uniform1i(programs.skin.uniform('decalCount'), decalCount);
    if (decalCount > 0) {
      gl.uniform4fv(programs.skin.uniform('decalRows'), decalRows);
      gl.uniform3fv(programs.skin.uniform('decalAxes'), decalAxes);
    }
    gl.activeTexture(gl.TEXTURE0);
    draws.forEach((ranges, i) => {
      const texture = skinTextures[i];
      if (texture) {
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.activeTexture(gl.TEXTURE6);
        gl.bindTexture(gl.TEXTURE_2D, skinSurfaces[i] ?? plainSurface);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, skinNormals[i] ?? textures.normalMaps[i]!);
        for (const { type, first, count } of ranges) {
          paint(type);
          gl.drawElements(gl.TRIANGLES, count * 3, gl.UNSIGNED_INT, first * 12);
        }
      }
    });
    gl.disable(gl.CULL_FACE);
  };
  const drawGlows = (select: (program: Program) => void) => {
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.depthMask(false);
    if (engines.length > 0) {
      select(programs.engine);
      gl.uniform4fv(programs.engine.uniform('engines'), engines.flat());
      gl.uniform4fv(programs.engine.uniform('cones'), engineLooks);
      gl.uniform1f(programs.engine.uniform('time'), time);
      gl.uniform1f(programs.engine.uniform('fill'), fill * fill);
      gl.uniform1f(programs.engine.uniform('mode'), 1);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, engines.length);
    }
    if (cones.length > 0) {
      select(programs.engine);
      gl.uniform4fv(
        programs.engine.uniform('engines'),
        cones.map(([x, y, z, length]) => [x, y, z, length * CONE_LENGTH]).flat()
      );
      gl.uniform4fv(programs.engine.uniform('cones'), coneLooks);
      gl.uniform3fv(
        programs.engine.uniform('coneHues'),
        cones.flatMap(([, , , , , , tone]) => colors?.spotlight?.[tone] ?? [0.8, 0.9, 1])
      );
      gl.uniform1f(programs.engine.uniform('time'), time);
      gl.uniform1f(programs.engine.uniform('fill'), fill * fill);
      gl.uniform1f(programs.engine.uniform('mode'), 2);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, cones.length);
    }
    if (lightCount > 0) {
      select(programs.light);
      gl.uniform4fv(programs.light.uniform('spots'), spots);
      gl.uniform4fv(programs.light.uniform('looks'), looks);
      gl.uniform1f(programs.light.uniform('time'), time);
      gl.uniform1f(programs.light.uniform('fill'), fill * fill);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, lightCount);
    }
    gl.depthMask(true);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.disable(gl.BLEND);
  };
  const drawSkin = (select: (program: Program) => void) => {
    if (colors === null || fill <= 0) return;
    light.bind();
    gl.enable(gl.DEPTH_TEST);
    drawPaint(select, colors);
    const scroll = live.animating ? time : 0;
    glows.draw(select, scroll, fill * fill, glowRuns);
    planes.draw(select, scroll, fill * fill);
    effects.draw(select, scroll, fill * fill);
    light.resolve();
    gl.disable(gl.DEPTH_TEST);
    drawLight(programs.tone);
    gl.enable(gl.DEPTH_TEST);
    drawGlows(select);
    gl.disable(gl.DEPTH_TEST);
    light.resolve();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    drawLight(programs.copy);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.disable(gl.BLEND);
  };
  const draw = ({ position, view }: Eye, seconds = 0) => {
    time = seconds;
    const shifting = director?.moving(seconds) ?? false;
    if (spins !== null && (live.posing || shifting || stancePending)) {
      poseSpins(spins, live.posing ? seconds : null, seconds);
      if (colors !== null) renderShadow();
    }
    stancePending = shifting;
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
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, light.mean);
    gl.activeTexture(gl.TEXTURE0);
    drawLight(programs.finish);
    drawSkin(select);
  };
  const setPose = (idle: IdlePose) => {
    lastIdle = idle;
    const lit = Math.min(idle.lights.length, MAX_LIGHTS);
    if (
      posedFrom?.moves === idle.moves &&
      posedFrom.spins === idle.spins &&
      posedFrom.lights === lit &&
      posedFrom.stances === stanceEntry
    ) {
      if (spins !== null) poseSpins(spins, null);
      return posedFrom.reach;
    }
    const riders = { cones: idle.cones.length, engines: idle.engines.length };
    riderStart = { cones: lit, engines: lit + riders.cones };
    const moves = unpackMoves(idle.moves, hull.vertices, lit, riders);
    spins = moves ?? unpackSpins(idle.spins, hull.vertices, lit);
    stances = unpackStances(stanceEntry, idle.moves, hull.vertices, lit, riders);
    const lengths = stances?.lengths;
    director = lengths
      ? new StanceDirector(director?.kind ?? stanceKind, (clip) => lengths.get(clip) ?? 0)
      : null;
    const stanceTimes = [...(stances?.clips ?? [])].map(
      ([clip, posed]) => [posed, isStanceKind(clip) ? null : (lengths?.get(clip) ?? 0) / 2] as const
    );
    const placings = moves
      ? [...loopTimes(moves).map((seconds) => [moves, seconds] as const), ...stanceTimes].map(
          ([posed, seconds]) => {
            posed.pose(seconds);
            return placedVertices(posed, whole.vertexData, 8);
          }
        )
      : null;
    showPieces(placings ? dropFloatingPieces(whole, placings) : hull);
    const reach =
      Math.max(hull.radius, placings ? posedReach(placings, 8, hull.centre) : 0) / hull.size;
    setReach(reach);
    if (spins === null) {
      follows = new Uint8Array(0);
      lightBones = follows;
      gl.disableVertexAttribArray(3);
    } else {
      const followed = lightSlots(spins.lights);
      lightBones = followed.bones;
      follows = followed.slots;
      gl.bindBuffer(gl.ARRAY_BUFFER, boneBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, spins.bones, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(3);
      gl.vertexAttribPointer(3, 1, gl.UNSIGNED_BYTE, false, 1, 0);
      poseSpins(spins, null);
    }
    posedFrom = { moves: idle.moves, spins: idle.spins, lights: lit, stances: stanceEntry, reach };
    lookRiders();
    return reach;
  };
  return {
    draw,
    setPose,
    setStances(entry: StanceEntry | null): number | null {
      stanceEntry = entry;
      if (lastIdle === null) return null;
      const reach = setPose(lastIdle);
      if (colors !== null) renderShadow();
      return reach;
    },
    setStance(kind: StanceKind, animate: boolean, seconds: number) {
      stanceKind = kind;
      director?.request(kind, seconds, animate);
      stancePending = true;
    },
    shifting(seconds: number) {
      return stancePending || (director?.moving(seconds) ?? false);
    },
    setSkin(skin: Skin, turns: boolean) {
      for (const texture of [
        ...skinTextures,
        ...skinNormals,
        ...skinSurfaces,
        decalTexture,
        occlusionTexture,
      ])
        gl.deleteTexture(texture);
      const tallest = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number;
      const shading = recessShading(skin.occlusion, hull.vertices, tallest);
      occlusionTexture = shading ? createFlatTexture(gl, shading) : null;
      skinTextures = skin.sets.map((image) => (image ? createTexture(gl, [image]) : null));
      skinNormals = skin.normals.map((image) => (image ? createTexture(gl, [image]) : null));
      skinSurfaces = skin.surfaces.map((image) => (image ? createTexture(gl, [image]) : null));
      colors = skin.colors;
      paints.clear();
      const decals =
        skin.decals && skin.decals.items.length <= MAX_DECALS && skin.decals.atlas.height <= tallest
          ? skin.decals
          : null;
      decalTexture = decals ? createFlatTexture(gl, decals.atlas) : null;
      decalCount = decals?.items.length ?? 0;
      decalRows = decals?.items.flatMap(({ rows }) => rows) ?? [];
      decalAxes = decals?.items.flatMap(({ axis }) => axis) ?? [];
      engines = skin.engines.slice(0, MAX_ENGINES);
      cones = skin.cones.slice(0, 8);
      const lights = skin.lights.slice(0, MAX_LIGHTS);
      lightCount = lights.length;
      spots = lights.flatMap(([x, y, z, size]) => [x, y, z, size]);
      looks = lights.flatMap(([, , , , kind, rate, phase]) => [kind, rate, phase, 0]);
      const reach = setPose(skin);
      lookRiders();
      live = liveness(turns, spins);
      follows.slice(0, lightCount).forEach((slot, light) => {
        looks[light * 4 + 3] = slot;
      });
      draws = areaDraws(partTriangles, skin.areaRuns, pieces.source);
      glowRuns = shownRuns(
        draws,
        skinTextures.map((texture) => texture !== null)
      );
      const pointLights = packPointLights(skin.pointLights);
      gl.useProgram(programs.skin.program);
      gl.uniform1i(programs.skin.uniform('pointCount'), pointLights.count);
      gl.uniform4fv(programs.skin.uniform('pointSpots'), pointLights.spots);
      gl.uniform3fv(programs.skin.uniform('pointHues'), pointLights.hues);
      planes.set(skin.planes, skin.planeTints);
      glows.set(skin.glows, skin.glowTints);
      effects.set(skinEffects(skin));
      renderShadow();
      return reach;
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
