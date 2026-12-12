import { MAX_ENGINES } from './engines';
import { LIGHT_SAMPLES } from './gl';
import { MAX_GLOWS } from './glows';
import { MAX_POINT_LIGHTS, POINT_KNEE, POINT_PEAK } from './pointLights';
import { MAX_BONES, MAX_LIGHT_BONES } from './pose';

export const MAX_LIGHTS = 64;
const PLANE_COVER = 0.5 / LIGHT_SAMPLES;
const common = `#version 300 es
precision highp float;

uniform vec3 eye;
uniform mat3 view;

const float FOCAL = 1.762;
const float SHOULDER = 4.5;

vec3 shoulder(vec3 light) {
  return pow(1.0 - exp(-pow(light, vec3(SHOULDER))), vec3(1.0 / SHOULDER));
}

vec3 unshoulder(vec3 colour) {
  return pow(-log(1.0 - pow(min(colour, vec3(0.999)), vec3(SHOULDER))), vec3(1.0 / SHOULDER));
}

vec4 project(vec3 point) {
  vec3 seen = view * (point - eye);
  return vec4(seen.xy * FOCAL, seen.z - 0.1, seen.z);
}
`;
type Shaders = readonly [vertex: string, fragment: string];
const spinOf = (bones: number) => `
uniform vec4 boneTurns[${bones + 1}];
uniform vec3 boneShifts[${bones + 1}];

vec3 turnedBy(vec3 arm, int index) {
  vec4 turn = boneTurns[index];
  return arm + 2.0 * cross(turn.xyz, cross(turn.xyz, arm) + turn.w * arm);
}

vec3 placedBy(vec3 position, int index) {
  return turnedBy(position, index) + boneShifts[index];
}
`;
const spin = `
layout(location = 3) in float bone;
${spinOf(MAX_BONES)}
vec3 turned(vec3 arm) {
  return turnedBy(arm, int(bone));
}

vec3 placed(vec3 position) {
  return placedBy(position, int(bone));
}
`;
const film = `
const float DISPLAY_GAMMA = 2.2;
const float FILM_SEEN_SATURATION = 0.96;
const float FILM_TONED_SATURATION = 0.93;
const float FILM_SLOPE = 0.95;
const float FILM_TOE = 0.285;
const float FILM_SHOULDER = 0.99;
const float FILM_WHITE_CLIP = 0.985;
const float FILM_MATCH = 0.18;
const mat3 TO_AP1 = mat3(0.6131, 0.0702, 0.0206, 0.3395, 0.9164, 0.1096, 0.0474, 0.0134, 0.8698);
const mat3 FROM_AP1 = mat3(1.7051, -0.1303, -0.024, -0.6218, 1.1408, -0.129, -0.0833, -0.0105, 1.153);
const vec3 AP1_LUMA = vec3(0.2722, 0.6741, 0.0537);

vec3 film(vec3 light) {
  vec3 seen = TO_AP1 * light;
  seen = mix(vec3(dot(seen, AP1_LUMA)), seen, FILM_SEEN_SATURATION);
  float toeScale = 1.0 - FILM_TOE;
  float shoulderScale = 1.0 + FILM_WHITE_CLIP - FILM_SHOULDER;
  float bend = FILM_MATCH / toeScale - 1.0;
  float toeMatch = log(FILM_MATCH) / log(10.0) - 0.5 * log((1.0 + bend) / (1.0 - bend)) * (toeScale / FILM_SLOPE);
  float straightMatch = (1.0 - FILM_TOE) / FILM_SLOPE - toeMatch;
  float shoulderMatch = FILM_SHOULDER / FILM_SLOPE - straightMatch;
  vec3 stops = log(max(seen, vec3(1e-10))) / log(10.0);
  vec3 straight = FILM_SLOPE * (stops + straightMatch);
  vec3 toe = 2.0 * toeScale / (1.0 + exp((-2.0 * FILM_SLOPE / toeScale) * (stops - toeMatch)));
  vec3 shoulder = 1.0 + FILM_WHITE_CLIP - 2.0 * shoulderScale / (1.0 + exp((2.0 * FILM_SLOPE / shoulderScale) * (stops - shoulderMatch)));
  toe = mix(straight, toe, lessThan(stops, vec3(toeMatch)));
  shoulder = mix(straight, shoulder, greaterThan(stops, vec3(shoulderMatch)));
  vec3 along = clamp((stops - toeMatch) / (shoulderMatch - toeMatch), 0.0, 1.0);
  along = (3.0 - 2.0 * along) * along * along;
  vec3 toned = mix(toe, shoulder, along);
  toned = mix(vec3(dot(toned, AP1_LUMA)), toned, FILM_TONED_SATURATION);
  return clamp(FROM_AP1 * max(toned, 0.0), 0.0, 1.0);
}
`;
const fullScreen = `${common}
out vec2 at;
void main() {
  at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4.0 - 1.0;
  gl_Position = vec4(at, 0.0, 1.0);
}`;
export const nebulaShaders: Shaders = [
  fullScreen,
  `${common}
in vec2 at;
uniform samplerCube nebula;
uniform float space;
out vec4 colour;

float starHash(vec3 cell) {
  return fract(sin(dot(cell, vec3(127.1, 311.7, 74.7))) * 43758.5453);
}

vec3 deepSpace(vec3 direction) {
  vec3 p = normalize(direction) * 260.0;
  vec3 cell = floor(p);
  float h = starHash(cell);
  float star = step(0.992, h) * smoothstep(0.42, 0.0, length(fract(p) - 0.5)) * pow(fract(h * 91.0), 2.0) * 2.4;
  vec3 tint = mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.85, 0.65), fract(h * 37.0));
  float toSun = max(dot(normalize(direction), normalize(vec3(-0.55, 0.8, 0.4))), 0.0);
  vec3 glare = vec3(1.0, 0.85, 0.6) * (pow(toSun, 220.0) * 2.2 + pow(toSun, 14.0) * 0.1);
  return star * tint + glare;
}

void main() {
  vec3 direction = vec3(at / FOCAL, 1.0) * view;
  vec3 cloud = unshoulder(textureGrad(nebula, direction, dFdx(direction), dFdy(direction)).rgb);
  colour = vec4(cloud * mix(1.0, 0.7, space) * mix(vec3(1.0), vec3(0.75, 1.05, 1.25), space) + deepSpace(direction) * space, 0.0);
}`,
];
export const hullShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
${spin}
uniform vec3 centre;
uniform float size;
out vec3 point;
out vec3 smoothNormal;
out vec2 at;
void main() {
  point = (placed(position) - centre) / size;
  smoothNormal = turned(normal);
  at = uv;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 smoothNormal;
in vec2 at;
uniform sampler2D normalMap;
uniform float strength;
out vec4 colour;

vec3 detailedNormal() {
  vec3 normal = normalize(smoothNormal);
  vec3 across = cross(dFdy(point), normal);
  vec3 down = cross(normal, dFdx(point));
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec3 u = across * dx.x + down * dy.x;
  vec3 v = across * dx.y + down * dy.y;
  float size = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));

  vec2 tilt = texture(normalMap, at).xy * 2.0 - 1.0;
  return normalize((u * tilt.x - v * tilt.y) * size + normal * sqrt(max(0.0, 1.0 - dot(tilt, tilt))));
}

void main() {
  float facing = clamp(dot(detailedNormal(), normalize(eye - point)), 0.0, 1.0);
  float light = strength * 1.25 * (1.0 - facing);
  colour = vec4(light, light, light, light);
}`,
];
export const shadowShaders: Shaders = [
  `#version 300 es
precision highp float;
layout(location = 0) in vec3 position;
${spin}
uniform vec3 centre;
uniform float size;
uniform float reach;
uniform vec3 shadowRight;
uniform vec3 shadowUp;
uniform vec3 keyDirection;
void main() {
  vec3 point = (placed(position) - centre) / size;
  vec3 lp = vec3(dot(point, shadowRight), dot(point, shadowUp), dot(point, keyDirection)) / (reach * 1.05);
  gl_Position = vec4(lp.xy, -lp.z, 1.0);
}`,
  `#version 300 es
precision highp float;
out vec4 colour;
void main() {
  colour = vec4(0.0);
}`,
];
export const lightShaders: Shaders = [
  `${common}
uniform vec4 spots[${MAX_LIGHTS}];
uniform vec4 looks[${MAX_LIGHTS}];
uniform float time;
uniform vec3 centre;
uniform float size;
${spinOf(MAX_LIGHT_BONES)}
out vec2 at;
out vec3 hue;
out float level;
void main() {
  vec4 spot = spots[gl_InstanceID];
  vec3 look = looks[gl_InstanceID].xyz;
  int follows = int(looks[gl_InstanceID].w);
  if (follows > 0) spot.xyz = (placedBy(spot.xyz * size + centre, follows) - centre) / size;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec3 toEye = normalize(eye - spot.xyz);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
  vec3 up = cross(toEye, side);
  float reach = min(spot.w, 0.08) * 0.14;
  vec3 point = spot.xyz + toEye * reach + (side * corner.x + up * corner.y) * reach;
  float kind = look.x;
  hue = kind == 1.0 ? vec3(1.0, 0.12, 0.08) : kind == 7.0 ? vec3(1.0, 0.7, 0.35) : vec3(0.78, 0.9, 1.0);
  float rate = look.y;
  level = rate <= 0.0 ? 0.55 : smoothstep(0.35, 0.65, 0.5 + 0.5 * sin(6.2832 * (time * rate * 2.0 + look.z)));
  at = corner;
  gl_Position = project(point);
}`,
  `${common}
in vec2 at;
in vec3 hue;
in float level;
uniform float fill;
out vec4 colour;
void main() {
  float amount = pow(max(0.0, 1.0 - length(at)), 2.6);
  colour = vec4(hue * amount * level * 1.3 * fill, 1.0);
}`,
];
export const engineShaders: Shaders = [
  `${common}
uniform vec4 engines[${MAX_ENGINES}];
uniform vec4 cones[${MAX_ENGINES}];
uniform vec3 coneHues[${MAX_ENGINES}];
uniform float mode;
uniform vec3 centre;
uniform float size;
${spinOf(MAX_LIGHT_BONES)}
out vec2 at;
out float seed;
out float seen;
out float power;
out vec3 coneHue;
void main() {
  vec4 engine = engines[gl_InstanceID];
  bool cone = mode > 1.5;
  vec3 axis = vec3(0.0, 0.0, cone ? 1.0 : -1.0);
  int follows = int(cones[gl_InstanceID].z);
  if (follows > 0) {
    engine.xyz = (placedBy(engine.xyz * size + centre, follows) - centre) / size;
    axis = turnedBy(axis, follows);
  }
  vec3 toEye = normalize(eye - engine.xyz);
  vec3 side = normalize(cross(axis, toEye));
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec3 point;
  if (cone) {
    point = engine.xyz + axis * corner.y * engine.w + side * ((corner.x * 2.0 - 1.0) * cones[gl_InstanceID].x);
    at = vec2(corner.x * 2.0 - 1.0, corner.y);
    seen = 1.0;
  } else {
    vec3 up = normalize(cross(toEye, side));
    point = engine.xyz + axis * engine.w * 0.1 + toEye * engine.w * 0.9 + (side * (corner.x * 2.0 - 1.0) + up * (corner.y * 2.0 - 1.0)) * engine.w * 2.2;
    at = corner * 2.0 - 1.0;
    seen = smoothstep(-0.35, 0.15, dot(toEye, axis));
  }
  seed = float(gl_InstanceID);
  power = cones[gl_InstanceID].y;
  coneHue = coneHues[gl_InstanceID];
  gl_Position = project(point);
}`,
  `${common}
in vec2 at;
in float seed;
in float seen;
in float power;
in vec3 coneHue;
uniform float mode;
uniform float time;
uniform float fill;
out vec4 colour;
void main() {
  vec3 hue;
  if (mode > 1.5) {
    float along = at.y;
    float girth = mix(0.2, 1.0, along);
    hue = coneHue * smoothstep(girth, girth * 0.1, abs(at.x)) * pow(1.0 - along, 1.3) * power * 1.5;
  } else {
    float reach = length(at);
    float halo = pow(max(0.0, 1.0 - reach), 2.2);
    float core = smoothstep(0.5, 0.15, reach);
    float pulse = 0.9 + 0.1 * sin(time * 1.6 + seed * 2.1);
    hue = (vec3(0.55, 0.72, 1.0) * halo * 0.9 + vec3(0.85, 0.92, 1.0) * core * 1.4) * pulse * seen;
  }
  colour = vec4(hue * fill, 1.0);
}`,
];

export const gridShaders: Shaders = [
  `${common}
uniform float height;
out vec3 point;
void main() {
  point = vec3(gl_VertexID & 1, 0, gl_VertexID >> 1) * 120.0 - 60.0;
  point.y = height;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
uniform sampler2D grid;
uniform float cell;
uniform float space;
out vec4 colour;

const vec2 LINES = vec2(0.86, 0.98);

void main() {
  float light = pow(texture(grid, point.xz / cell + LINES).r, 1.174);
  float fade = 1.0 / (1.0 + exp((distance(point, eye) - 13.8) / 3.0));
  colour = vec4(light * fade * (1.0 - space) * vec3(0.953, 1.205, 1.561), 0.0);
}`,
];
export const finishShaders: Shaders = [
  fullScreen,
  `${common}
uniform sampler2D light;
uniform sampler2D mean;
out vec4 colour;

const float BRIGHT_SHIP = 0.041;
const float DIMMING = 0.56;

void main() {
  float ship = textureLod(mean, vec2(0.5), 20.0).a;
  float dim = min(1.0, pow(BRIGHT_SHIP / max(ship, 1e-4), DIMMING));
  vec4 here = texelFetch(light, ivec2(gl_FragCoord.xy), 0);
  colour = vec4(shoulder((here.rgb - here.a) * dim + here.a), 1.0);
}`,
];

export const MAX_DECALS = 16;

export const skinShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
${spin}
uniform vec3 centre;
uniform float size;
uniform sampler2D occlusionMap;
out vec3 point;
out vec3 rest;
out vec3 smoothNormal;
out vec3 restNormal;
out vec2 at;
out float open;
void main() {
  point = (placed(position) - centre) / size;
  rest = (position - centre) / size;
  smoothNormal = turned(normal);
  restNormal = normal;
  at = uv;
  ivec2 shaded = textureSize(occlusionMap, 0);
  int spot = min(gl_VertexID, shaded.x * shaded.y - 1);
  open = texelFetch(occlusionMap, ivec2(spot % shaded.x, spot / shaded.x), 0).r;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 rest;
in vec3 smoothNormal;
in vec3 restNormal;
in vec2 at;
in float open;
uniform sampler2D normalMap;
uniform sampler2D skin;
uniform sampler2D surface;
uniform samplerCube nebula;
precision highp sampler2DShadow;
uniform sampler2DShadow shadowMap;
uniform vec3 shadowRight;
uniform vec3 shadowUp;
uniform float time;
uniform vec3 slotDiffuse[4];
uniform vec3 slotFresnel[4];
uniform vec3 slotDust[4];
uniform float slotGloss[4];
uniform vec3 glowColor;
uniform sampler2D decals;
uniform int decalCount;
uniform vec4 decalRows[${MAX_DECALS * 3}];
uniform vec3 decalAxes[${MAX_DECALS}];
uniform float fill;
uniform float reach;
uniform float shadowReach;
uniform int pointCount;
uniform vec4 pointSpots[${MAX_POINT_LIGHTS}];
uniform vec3 pointHues[${MAX_POINT_LIGHTS}];
out vec4 colour;

const float PI = 3.14159265;
const float POINT_GAIN = 0.2;
const float POINT_CORE = 8.0;
const float POINT_KNEE = ${POINT_KNEE.toFixed(4)};
const float POINT_PEAK = ${POINT_PEAK.toFixed(4)};
const float PAINT_GLOSS = 0.4;
const vec3 PAINT_FRESNEL = vec3(0.039);
const vec3 DUST_FRESNEL = vec3(0.019, 0.017, 0.014);
const vec3 SUN_LIGHT = vec3(2.0) * 0.6667;
const float AMBIENT_FLOOR = 0.12;
const float AMBIENT_GAIN = 5.0;
const float SHADOWED_SUN = 0.55;
const float WRAP = 0.4;
const float SHADOW_BLUR = 3.5;
const int SHADOW_TAPS = 2;
const float BACKDROP_EXPOSURE = 1.5;
const float MIRROR_LODS = 6.0;
const float BACKDROP_LODS = 1.585;
const vec3 SCAN = vec3(0.35, 0.9, 1.3);

float hash(vec3 cell) {
  return fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
}

vec3 detailedNormal() {
  vec3 normal = normalize(smoothNormal);
  vec3 across = cross(dFdy(point), normal);
  vec3 down = cross(normal, dFdx(point));
  vec2 dx = dFdx(at), dy = dFdy(at);
  vec3 u = across * dx.x + down * dy.x;
  vec3 v = across * dx.y + down * dy.y;
  float size = inversesqrt(max(max(dot(u, u), dot(v, v)), 1e-20));
  vec2 tilt = (texture(normalMap, at).xy * 2.0 - 1.0) * 2.2;
  return normalize((u * tilt.x - v * tilt.y) * size + normal * sqrt(max(0.0, 1.0 - min(dot(tilt, tilt), 0.95))));
}

vec3 toLinear(vec3 value) {
  return pow(value, vec3(2.2));
}

vec3 surroundings(vec3 direction, float roughness) {
  float lod = roughness * MIRROR_LODS + BACKDROP_LODS;
  return toLinear(unshoulder(textureLod(nebula, direction, lod).rgb)) / BACKDROP_EXPOSURE;
}

vec3 mirrored(vec3 fresnel, float roughness, float facing) {
  vec4 fit = (1.0 - roughness) * vec4(1.0417, 0.475, 0.01823, 0.25) + vec4(0.0, 0.0, -0.015625, 0.75);
  float grazing = min(fit.y, exp2(-9.28 * facing)) * fit.x + fit.z;
  return clamp(mix(vec3(grazing), vec3(fit.w), fresnel), 0.0, 1.0);
}

vec3 schlick(vec3 fresnel, float cosine) {
  return fresnel + (1.0 - fresnel) * pow(1.0 - cosine, 5.0);
}

vec3 sheen(vec3 fresnel, float roughness, vec3 normal, vec3 toEye, vec3 toLight) {
  vec3 halfway = normalize(toLight + toEye);
  float alpha = roughness * roughness;
  float a2 = alpha * alpha;
  float nh = max(dot(normal, halfway), 0.0);
  float spread = nh * nh * (a2 - 1.0) + 1.0;
  float vh = max(dot(toEye, halfway), 0.0);
  float k = min(1.545 - roughness, 1.0);
  float seen = 1.0 / (vh * vh * k + 1.1 - k);
  return schlick(fresnel, vh) * (a2 / (PI * spread * spread)) * seen;
}

vec3 cappedLight(vec3 shed) {
  float most = max(shed.r, max(shed.g, shed.b));
  if (most <= POINT_KNEE) return shed;
  float room = POINT_PEAK - POINT_KNEE;
  return shed * ((POINT_KNEE + room * (1.0 - exp((POINT_KNEE - most) / room))) / most);
}

vec3 pointLit(vec3 surface, vec3 normal) {
  vec3 lit = vec3(0.0);
  for (int i = 0; i < ${MAX_POINT_LIGHTS}; i++) {
    if (i >= pointCount) break;
    vec4 spot = pointSpots[i];
    vec3 away = spot.xyz - point;
    float span = dot(away, away);
    float far = span / (spot.w * spot.w);
    if (far >= 1.0 || span <= 0.0) continue;
    vec3 toLight = away * inversesqrt(span);
    float near = 1.0 - far;
    float shed = near * near / (1.0 + POINT_CORE * far) * max(dot(normal, toLight), 0.0);
    lit += pointHues[i] * shed;
  }
  return cappedLight(lit * surface * (POINT_GAIN / PI));
}

void main() {
  float height = clamp(rest.y / (2.0 * reach) + 0.5, 0.0, 1.0);
  float local = height * 0.84 + hash(floor(rest * 24.0)) * 0.16;
  float front = mix(-0.08, 1.16, fill);
  float behind = front - local;
  if (behind < 0.0) discard;

  vec4 paint = texture(skin, at);
  vec4 finish = texture(surface, at);
  vec3 tone = toLinear(paint.rgb);
  vec3 diffuse = vec3(0.0);
  vec3 fresnel = vec3(0.0);
  vec3 dust = vec3(0.0);
  float gloss = 0.0;
  for (int i = 0; i < 4; i++) {
    float share = clamp(1.0319 - 3.1915 * abs(paint.a - float(i) / 3.0), 0.0, 1.0);
    diffuse += slotDiffuse[i] * share;
    fresnel += slotFresnel[i] * share;
    dust += slotDust[i] * share;
    gloss += slotGloss[i] * share;
  }
  float painted = finish.g;
  gloss = mix(gloss * finish.r, PAINT_GLOSS, painted);
  fresnel = mix(fresnel * finish.r, PAINT_FRESNEL, painted);
  diffuse = mix(diffuse, vec3(1.0), painted) * tone;

  float dirt = finish.b;
  float clean = pow(1.0 - dirt, 3.0);
  diffuse = diffuse * clean + tone * dust * dirt;
  fresnel = fresnel * clean + DUST_FRESNEL * dirt;
  gloss = mix(gloss, PAINT_GLOSS * finish.r, dirt);

  vec3 faceNormal = normalize(restNormal);
  for (int i = 0; i < ${MAX_DECALS}; i++) {
    if (i >= decalCount) break;
    vec4 at4 = vec4(rest, 1.0);
    vec3 box = vec3(dot(decalRows[i * 3], at4), dot(decalRows[i * 3 + 1], at4), dot(decalRows[i * 3 + 2], at4));
    if (any(lessThan(box, vec3(0.0))) || any(greaterThan(box, vec3(1.0)))) continue;
    if (abs(dot(faceNormal, decalAxes[i])) < 0.35) continue;
    vec2 cell = vec2(clamp(box.y, 0.004, 0.996) * 0.5, (float(i) + clamp(box.z, 0.004, 0.996)) / float(decalCount));
    vec4 mark = texture(decals, cell);
    diffuse = mix(diffuse, toLinear(mark.rgb), mark.a);
    fresnel = mix(fresnel, texture(decals, cell + vec2(0.5, 0.0)).rgb, mark.a);
    gloss = mix(gloss, PAINT_GLOSS, mark.a);
  }

  vec3 normal = detailedNormal();
  vec3 toEye = normalize(eye - point);
  float facing = max(dot(normal, toEye), 0.0);
  vec2 grid = vec2(textureSize(normalMap, 0));
  vec2 ddx = dFdx(at) * grid, ddy = dFdy(at) * grid;
  float minified = max(0.0, 0.5 * log2(max(max(dot(ddx, ddx), dot(ddy, ddy)), 1e-8)) + 1.0);
  float roughness = clamp(1.0 - gloss + minified * 0.06, 0.12, 1.0);

  vec3 keyDirection = normalize(vec3(0.539, 0.539, 0.647));
  vec3 offset = point + normal * 0.004;
  vec3 lp = vec3(dot(offset, shadowRight), dot(offset, shadowUp), dot(offset, keyDirection)) / (shadowReach * 1.05);
  vec2 shadowAt = lp.xy * 0.5 + 0.5;
  float shadowRef = 0.5 - 0.5 * lp.z - 0.0008;
  float lit = 0.0;
  for (int i = -SHADOW_TAPS; i <= SHADOW_TAPS; i++) {
    for (int j = -SHADOW_TAPS; j <= SHADOW_TAPS; j++) {
      lit += texture(shadowMap, vec3(shadowAt + vec2(float(i), float(j)) * (SHADOW_BLUR / float(textureSize(shadowMap, 0).x)), shadowRef));
    }
  }
  lit /= float((2 * SHADOW_TAPS + 1) * (2 * SHADOW_TAPS + 1));
  float key = max((dot(normal, keyDirection) + WRAP) / (1.0 + WRAP), 0.0) * mix(SHADOWED_SUN, 1.0, lit);
  vec3 around = mirrored(fresnel, roughness, facing);
  float towards = max(dot(keyDirection, normalize(keyDirection + toEye)), 0.0);
  vec3 scattered = 1.0 - schlick(fresnel, towards);
  vec3 ambient = (surroundings(normal, 1.0) + AMBIENT_FLOOR) / PI * AMBIENT_GAIN;
  vec3 light = diffuse * (scattered * SUN_LIGHT * key + (1.0 - around) * ambient);
  light += sheen(fresnel, roughness, normal, toEye, keyDirection) * SUN_LIGHT * key;
  light += surroundings(reflect(-toEye, normal), roughness) * around;
  light *= open;
  if (pointCount > 0) light += pointLit(diffuse + fresnel, normal);

  float pulse = 0.78 + 0.22 * sin(time * 3.0 + hash(floor(rest * 70.0)) * 6.28);
  light += finish.a * pulse * glowColor;
  float rim = pow(1.0 - facing, 3.0);
  float edge = smoothstep(0.035, 0.0, behind);
  light += SCAN * edge * 1.1;
  light += SCAN * rim * 0.5 * smoothstep(0.85, 1.0, fill) * smoothstep(1.0, 0.9, fill);
  colour = vec4(light, 1.0);
}`,
];

export const planeShaders: Shaders = [
  `${common}
layout(location = 0) in vec4 row0;
layout(location = 1) in vec4 row1;
layout(location = 2) in vec4 row2;
layout(location = 3) in vec4 tint;
layout(location = 4) in vec4 layer1Transform;
layout(location = 5) in vec4 layer2Transform;
layout(location = 6) in vec4 layer1Scroll;
layout(location = 7) in vec4 layer2Scroll;
layout(location = 8) in vec4 scrolled;
uniform float atlas;
out vec3 point;
out vec3 facing;
out vec3 hue;
out vec4 layerAt;
out vec2 maskAt;
void main() {
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec4 local = vec4(corner - 0.5, 0.0, 1.0);
  point = vec3(dot(row0, local), dot(row1, local), dot(row2, local));
  facing = vec3(row0.z, row1.z, row2.z);
  hue = tint.rgb;
  vec2 at = vec2(corner.x, 1.0 - corner.y);
  layerAt.xy = scrolled.xy + layer1Scroll.zw + at * layer1Transform.xy + layer1Transform.zw;
  layerAt.zw = scrolled.zw + layer2Scroll.zw + at * layer2Transform.xy + layer2Transform.zw;
  float row = floor(tint.w / atlas);
  maskAt = vec2(at.x + tint.w - row * atlas, at.y + row) / atlas;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 facing;
in vec3 hue;
in vec4 layerAt;
in vec2 maskAt;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform float haze;
uniform float fill;
out vec4 colour;

void main() {
  float seen = abs(dot(normalize(eye - point), normalize(facing)));
  vec3 light = texture(layer1, layerAt.xy).rgb * texture(layer2, layerAt.zw).rgb * texture(mask, maskAt).rgb;
  colour = vec4(light * hue * mix(1.0, seen, haze) * fill, ${PLANE_COVER});
}`,
];

export const glowShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
${spin}
uniform vec3 centre;
uniform float size;
out vec3 rest;
out vec3 restNormal;
void main() {
  rest = (position - centre) / size;
  restNormal = normal;
  gl_Position = project((placed(position) - centre) / size);
}`,
  `${common}
in vec3 rest;
in vec3 restNormal;
uniform sampler2D mask;
uniform sampler2D glow;
uniform int count;
uniform vec4 rows[${MAX_GLOWS * 3}];
uniform vec4 looks[${MAX_GLOWS}];
uniform vec4 moved[${MAX_GLOWS}];
uniform vec3 hues[${MAX_GLOWS}];
uniform float fill;
out vec4 colour;

const float TURN = 6.2831853;
const float FACING = 0.35;
const float GLOW_POWER = 2.4;

vec3 boxed(int i, vec3 across) {
  return vec3(dot(rows[i * 3].xyz, across), dot(rows[i * 3 + 1].xyz, across), dot(rows[i * 3 + 2].xyz, across));
}

vec2 spun(vec2 at, vec4 move) {
  return vec2(move.z * at.x - move.w * at.y, move.w * at.x + move.z * at.y);
}

vec2 slidPlace(vec2 at, vec2 way, vec2 moving) {
  return at + way * (moving - at);
}

void main() {
  vec3 restX = dFdx(rest);
  vec3 restY = dFdy(rest);
  vec3 faceNormal = normalize(restNormal);
  vec3 light = vec3(0.0);
  for (int i = 0; i < ${MAX_GLOWS}; i++) {
    if (i >= count) break;
    vec3 box = boxed(i, rest) + vec3(rows[i * 3].w, rows[i * 3 + 1].w, rows[i * 3 + 2].w);
    vec4 look = looks[i];
    if (look.x < 0.5) box.x = max(box.x, 0.0);
    if (any(lessThan(box, vec3(0.0))) || any(greaterThan(box, vec3(1.0)))) continue;
    vec3 boxX = boxed(i, restX);
    vec3 boxY = boxed(i, restY);
    vec2 at = box.yz;
    vec2 atX = boxX.yz;
    vec2 atY = boxY.yz;
    if (look.x > 0.5) {
      vec2 around = box.yz * 2.0 - 1.0;
      float sweep = 2.0 * look.y / (TURN * max(dot(around, around), 1e-6));
      at = vec2((atan(around.y, around.x) / TURN + 0.5) * look.y, box.x);
      atX = vec2((around.x * boxX.z - around.y * boxX.y) * sweep, boxX.x);
      atY = vec2((around.x * boxY.z - around.y * boxY.y) * sweep, boxY.x);
    } else if (dot(faceNormal, normalize(rows[i * 3].xyz)) > -FACING) {
      continue;
    }
    float cover = textureGrad(mask, at, atX, atY).r;
    if (look.x < 0.5) cover *= cover;
    vec2 still = 1.0 - look.zw;
    vec2 slid = spun(slidPlace(at, look.zw, moved[i].xy) - 0.5, moved[i]) + 0.5;
    float level = textureGrad(glow, slid, spun(atX * still, moved[i]), spun(atY * still, moved[i])).r;
    light += hues[i] * (pow(level, GLOW_POWER) * cover);
  }
  colour = vec4(light * fill, 0.0);
}`,
];

const edgeLight = `
uniform vec3 fresnel;

float edgeLight(vec3 toEye, vec3 normal) {
  float seen = clamp(dot(toEye, normal) - fresnel.z, 0.0, 1.0);
  float power = pow(max(1.0 - seen, 0.0001), fresnel.x);
  return fresnel.y < 0.0 ? (1.0 - min(power, 1.0)) * -fresnel.y : power * fresnel.y;
}
`;

export const effectShaders: Shaders = [
  `${common}
layout(location = 0) in vec3 position;
layout(location = 1) in vec3 normal;
layout(location = 2) in vec2 uv;
uniform mat3 frame;
uniform vec3 origin;
uniform float facing;
uniform vec4 transforms[3];
uniform vec2 offsets[3];
${edgeLight}
out vec3 point;
out vec3 outward;
out vec4 layerAt;
out vec2 maskAt;
out float edge;

vec2 placed(int layer) {
  vec4 transform = transforms[layer];
  return uv * transform.zw + transform.xy + offsets[layer];
}

void main() {
  vec3 local = position;
  vec3 localNormal = normal;
  if (facing > 0.5) {
    vec3 toEye = eye - origin;
    vec2 seen = vec2(dot(normalize(frame[0]), toEye), dot(normalize(frame[2]), toEye));
    float reach = length(seen);
    vec2 turn = reach > 0.0 ? seen / reach : vec2(0.0, 1.0);
    mat3 turned = mat3(turn.y, 0.0, -turn.x, 0.0, 1.0, 0.0, turn.x, 0.0, turn.y);
    local = turned * position;
    localNormal = turned * normal;
  }
  point = frame * local + origin;
  outward = normalize(frame * localNormal);
  edge = edgeLight(normalize(eye - point), outward);
  layerAt = vec4(placed(0), placed(1));
  maskAt = placed(2);
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 outward;
in vec4 layerAt;
in vec2 maskAt;
in float edge;
uniform sampler2D layer1;
uniform sampler2D layer2;
uniform sampler2D mask;
uniform vec3 tint;
uniform float single;
uniform float perVertex;
uniform float fill;
${edgeLight}
out vec4 colour;

void main() {
  float lit = perVertex > 0.5 ? edge : edgeLight(normalize(eye - point), normalize(outward));
  vec3 second = mix(texture(layer2, layerAt.zw).rgb, vec3(1.0), single);
  vec3 light = texture(layer1, layerAt.xy).rgb * second * texture(mask, maskAt).rgb;
  colour = vec4(light * tint * lit * fill, ${PLANE_COVER});
}`,
];

export const flareShaders: Shaders = [
  `${common}
layout(location = 0) in vec4 place;
layout(location = 1) in vec4 glow;
layout(location = 2) in vec4 aim;
layout(location = 3) in vec4 turn;
out vec2 at;
out vec3 hue;

const float QUARTER_TURNS = 0.63661977;

void main() {
  at = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec3 seen = view * (place.xyz - eye);
  float ahead = asin(clamp(seen.z / length(seen), 0.0, 1.0)) * QUARTER_TURNS;
  float front = max(0.0, dot(normalize(eye - place.xyz), aim.xyz));
  float away = aim.w > 0.0 ? 1.0 - front : front;
  hue = mix(glow.yzw, turn.xyz, away * turn.w) * (1.0 - abs(aim.w) * away) * ahead * ahead;
  seen.xy += (at - 0.5) * vec2(place.w, glow.x);
  gl_Position = vec4(seen.xy * FOCAL, seen.z - 0.1, seen.z);
}`,
  `${common}
in vec2 at;
in vec3 hue;
uniform float fill;
out vec4 colour;

void main() {
  float reach = min(length(2.0 * (at - 0.5)), 1.0);
  float glare = (1.0 / (reach + 0.001) - 0.999001) * 1.001;
  colour = vec4(hue * glare * fill, ${PLANE_COVER});
}`,
];

export const toneShaders: Shaders = [
  fullScreen,
  `${common}
${film}
uniform sampler2D light;
out vec4 colour;

const float SAMPLES = ${LIGHT_SAMPLES}.0;
const float PLANE_COVER = ${PLANE_COVER};

void main() {
  vec4 here = texelFetch(light, ivec2(gl_FragCoord.xy), 0);
  if (here.a <= 0.0) discard;
  float hull = floor(here.a * SAMPLES + 0.25) / SAMPLES;
  float sheet = max(here.a - hull, 0.0) / PLANE_COVER;
  float lit = hull + sheet;
  vec3 toned = pow(film(here.rgb / lit), vec3(1.0 / DISPLAY_GAMMA));
  colour = vec4(toned * lit, hull + sheet * max(toned.r, max(toned.g, toned.b)));
}`,
];

export const copyShaders: Shaders = [
  fullScreen,
  `${common}
uniform sampler2D light;
out vec4 colour;
void main() {
  colour = texelFetch(light, ivec2(gl_FragCoord.xy), 0);
}`,
];
