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
uniform vec3 centre;
uniform float size;
out vec3 point;
out vec3 smoothNormal;
out vec2 at;
void main() {
  point = (position - centre) / size;
  smoothNormal = normal;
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
uniform vec3 centre;
uniform float size;
uniform float reach;
uniform vec3 shadowRight;
uniform vec3 shadowUp;
uniform vec3 keyDirection;
void main() {
  vec3 point = (position - centre) / size;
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
uniform vec4 spots[64];
uniform vec4 looks[64];
uniform float time;
out vec2 at;
out vec3 hue;
out float level;
void main() {
  vec4 spot = spots[gl_InstanceID];
  vec3 look = looks[gl_InstanceID].xyz;
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec3 toEye = normalize(eye - spot.xyz);
  vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), toEye));
  vec3 up = cross(toEye, side);
  float size = min(spot.w, 0.08) * 0.14;
  vec3 point = spot.xyz + toEye * size + (side * corner.x + up * corner.y) * size;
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
uniform vec4 engines[8];
uniform vec4 cones[8];
uniform vec3 coneHues[8];
uniform float mode;
out vec2 at;
out float seed;
out float power;
out vec3 coneHue;
void main() {
  vec4 engine = engines[gl_InstanceID];
  bool cone = mode > 1.5;
  vec3 axis = vec3(0.0, 0.0, cone ? 1.0 : -1.0);
  vec3 toEye = normalize(eye - engine.xyz);
  vec3 side = normalize(cross(axis, toEye));
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1));
  vec3 point;
  if (mode < 0.5 || cone) {
    float reach = cone ? 0.0 : 0.3;
    float spread = cone ? cones[gl_InstanceID].x : engine.w * 0.9;
    point = engine.xyz + axis * (corner.y * engine.w - engine.w * reach) + side * ((corner.x * 2.0 - 1.0) * spread);
    at = vec2(corner.x * 2.0 - 1.0, corner.y);
  } else {
    vec3 up = normalize(cross(toEye, side));
    point = engine.xyz + axis * engine.w * 0.1 + (side * (corner.x * 2.0 - 1.0) + up * (corner.y * 2.0 - 1.0)) * engine.w * 0.95;
    at = corner * 2.0 - 1.0;
  }
  seed = float(gl_InstanceID);
  power = cones[gl_InstanceID].y;
  coneHue = coneHues[gl_InstanceID];
  gl_Position = project(point);
}`,
  `${common}
in vec2 at;
in float seed;
in float power;
in vec3 coneHue;
uniform float mode;
uniform float time;
uniform float fill;
out vec4 colour;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p) {
  vec2 cell = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x), mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y);
}

void main() {
  vec3 hue;
  float amount;
  if (mode > 1.5) {
    float along = at.y;
    float girth = mix(0.2, 1.0, along);
    amount = smoothstep(girth, girth * 0.1, abs(at.x)) * pow(1.0 - along, 1.3) * power * 1.5;
    hue = coneHue;
  } else if (mode < 0.5) {
    float along = at.y;
    float width = mix(1.0, 0.05, pow(along, 0.7));
    float flicker = noise(vec2(at.x * 2.0 + seed * 7.0, along * 5.0 - time * 7.0));
    amount = smoothstep(width, width * 0.2, abs(at.x)) * pow(1.0 - along, 1.6) * (0.7 + 0.6 * flicker);
    hue = mix(vec3(0.85, 0.93, 1.0), vec3(0.45, 0.65, 1.0), smoothstep(0.0, 0.6, along));
  } else {
    amount = pow(max(0.0, 1.0 - length(at)), 1.4) * (0.9 + 0.2 * sin(time * 11.0 + seed * 3.0));
    hue = vec3(0.7, 0.85, 1.0);
  }
  colour = vec4(hue * amount * 1.4 * fill, 1.0);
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
uniform vec3 centre;
uniform float size;
out vec3 point;
out vec3 smoothNormal;
out vec2 at;
void main() {
  point = (position - centre) / size;
  smoothNormal = normal;
  at = uv;
  gl_Position = project(point);
}`,
  `${common}
in vec3 point;
in vec3 smoothNormal;
in vec2 at;
uniform sampler2D normalMap;
uniform sampler2D skin;
uniform samplerCube nebula;
precision highp sampler2DShadow;
uniform sampler2DShadow shadowMap;
uniform vec3 shadowRight;
uniform vec3 shadowUp;
uniform float time;
uniform vec3 primary;
uniform vec3 secondary;
uniform vec3 slotColor[4];
uniform vec2 slotSurface[4];
uniform sampler2D decals;
uniform int decalCount;
uniform vec4 decalRows[${MAX_DECALS * 3}];
uniform vec3 decalAxes[${MAX_DECALS}];
uniform float fill;
uniform float reach;
out vec4 colour;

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

const vec3 SCAN = vec3(0.35, 0.9, 1.3);

void main() {
  float height = clamp(point.y / (2.0 * reach) + 0.5, 0.0, 1.0);
  float local = height * 0.84 + hash(floor(point * 24.0)) * 0.16;
  float front = mix(-0.08, 1.16, fill);
  float behind = front - local;
  if (behind < 0.0) discard;

  vec4 texel = texture(skin, at);
  int slot = int(clamp(floor(texel.g * 3.0 + 0.5), 0.0, 3.0));
  vec3 paint = slotColor[slot];
  float own = max(paint.r, max(paint.g, paint.b)) - min(paint.r, min(paint.g, paint.b));
  if (own < 0.06) {
    vec2 texelStep = 3.0 / vec2(textureSize(skin, 0));
    vec3 near = paint;
    float most = 0.06;
    for (int k = 0; k < 8; k++) {
      float angle = float(k) * 0.7853982;
      float tap = texture(skin, at + vec2(cos(angle), sin(angle)) * texelStep).g;
      vec3 other = slotColor[int(clamp(floor(tap * 3.0 + 0.5), 0.0, 3.0))];
      float chroma = max(other.r, max(other.g, other.b)) - min(other.r, min(other.g, other.b));
      if (chroma > most) {
        most = chroma;
        near = other;
      }
    }
    float ownLum = dot(paint, vec3(0.33));
    float nearLum = max(dot(near, vec3(0.33)), 0.001);
    paint = mix(paint, near * (ownLum / nearLum), clamp((most - 0.06) * 4.0, 0.0, 0.85));
  }
  float metal = slotSurface[slot].x;
  float roughness = clamp(slotSurface[slot].y * (0.55 + texel.b), 0.05, 1.0);
  float cavity = smoothstep(0.08, 0.55, texel.r);
  vec3 grain = toLinear(vec3(pow(texel.r, 0.8))) * 1.45;
  vec3 base = toLinear(mix(vec3(dot(paint, vec3(0.33))), paint, 0.8) * mix(vec3(0.9), vec3(0.72, 0.62, 0.55), clamp((max(paint.r, max(paint.g, paint.b)) - min(paint.r, min(paint.g, paint.b))) * 2.0, 0.0, 1.0))) * grain;
  vec3 faceNormal = normalize(smoothNormal);
  for (int i = 0; i < ${MAX_DECALS}; i++) {
    if (i >= decalCount) break;
    vec4 at4 = vec4(point, 1.0);
    vec3 box = vec3(dot(decalRows[i * 3], at4), dot(decalRows[i * 3 + 1], at4), dot(decalRows[i * 3 + 2], at4));
    if (any(lessThan(box, vec3(0.0))) || any(greaterThan(box, vec3(1.0)))) continue;
    if (abs(dot(faceNormal, decalAxes[i])) < 0.35) continue;
    vec4 mark = texture(decals, vec2(box.y, (float(i) + clamp(box.z, 0.004, 0.996)) / float(decalCount)));
    base = mix(base, toLinear(mark.rgb) * 0.9, mark.a);
    metal *= 1.0 - mark.a;
  }
  vec3 albedo = base * (1.0 - metal);
  vec3 specularTint = mix(vec3(0.07), base, metal);
  vec3 normal = detailedNormal();
  vec3 toEye = normalize(eye - point);
  float facing = max(dot(normal, toEye), 0.0);
  vec3 keyDirection = normalize(vec3(-0.55, 0.8, 0.4));
  vec3 fillDirection = normalize(vec3(0.7, -0.2, -0.6));
  vec3 backDirection = normalize(vec3(0.3, 0.35, -0.9));
  vec3 offset = point + normal * 0.004;
  vec3 lp = vec3(dot(offset, shadowRight), dot(offset, shadowUp), dot(offset, keyDirection)) / (reach * 1.05);
  vec2 shadowAt = lp.xy * 0.5 + 0.5;
  float shadowRef = 0.5 - 0.5 * lp.z - 0.0008;
  float lit = 0.0;
  for (int i = -1; i <= 1; i++) {
    for (int j = -1; j <= 1; j++) {
      lit += texture(shadowMap, vec3(shadowAt + vec2(float(i), float(j)) * (1.5 / 2048.0), shadowRef));
    }
  }
  lit /= 9.0;
  float key = max(dot(normal, keyDirection), 0.0) * mix(0.03, 1.0, lit);
  float fillLight = max(dot(normal, fillDirection), 0.0);
  float back = max(dot(normal, backDirection), 0.0);
  float sky = 0.5 + 0.5 * normal.y;
  vec3 ambient = mix(vec3(0.04, 0.038, 0.04), vec3(0.1, 0.1, 0.1), sky);
  vec3 shade = (ambient + vec3(1.0, 0.88, 0.7) * 2.1 * pow(key, 1.4) + vec3(0.36, 0.35, 0.34) * 0.3 * fillLight) * mix(0.18, 1.0, cavity);
  float gloss = 1.0 - roughness;
  float shine = mix(90.0, 5.0, roughness);
  float highlight = pow(max(dot(normal, normalize(keyDirection + toEye)), 0.0), shine) * (shine + 8.0) / 25.0 * key;
  float fresnel = pow(1.0 - facing, 5.0);
  vec3 mirror = textureLod(nebula, reflect(-toEye, normal), roughness * 7.0).rgb;
  vec3 reflectance = mix(specularTint, vec3(1.0), fresnel) * (0.2 + 0.8 * gloss);
  float rim = pow(1.0 - facing, 3.0);
  vec3 light = albedo * shade + mix(specularTint, vec3(1.0, 0.72, 0.36), 0.75) * highlight * 2.2 + toLinear(mix(mirror, vec3(dot(mirror, vec3(0.33))), 0.6)) * reflectance * 0.3 * cavity * mix(0.4, 1.0, lit) + vec3(0.3) * 0.08 * back * rim + vec3(0.3) * 0.08 * rim * back;
  float pulse = 0.78 + 0.22 * sin(time * 3.0 + hash(floor(point * 70.0)) * 6.28);
  light += pow(texel.a, 1.5) * pulse * vec3(4.0, 1.9, 0.6);
  float edge = smoothstep(0.035, 0.0, behind);
  light += SCAN * edge * 1.1;
  light += SCAN * rim * 0.5 * smoothstep(0.85, 1.0, fill) * smoothstep(1.0, 0.9, fill);
  vec3 exposed = light * 1.05;
  colour = vec4(pow(exposed / (1.0 + exposed), vec3(1.0 / 2.2)), 1.0);
}`,
];
