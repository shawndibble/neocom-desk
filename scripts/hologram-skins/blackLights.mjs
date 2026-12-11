const members = {
  name: 'string',
  description: 'string',
  category: 'string',
  geometryResFilePath: 'string',
  modelRotationCurvePath: 'string',
  modelTranslationCurvePath: 'string',
  shader: 'string',
  resFilePath: 'string',
  visibilityGroup: 'string',
  path: 'string',
  buildClass: 'uint',
  impactEffectType: 'uint',
  index: 'uint',
  count: 'uint',
  meshIndex: 'uint',
  blockedMaterials: 'uint',
  areaType: 'uint',
  colorType: 'uint',
  boneIndex: 'uint',
  isSkinned: 'bool',
  skinned: 'bool',
  enableDynamicBoundingSphere: 'bool',
  castShadow: 'bool',
  sof6: 'bool',
  boundingSphere: 4,
  shapeEllipsoidCenter: 3,
  shapeEllipsoidRadius: 3,
  audioPosition: 3,
  position: 3,
  rotation: 4,
  scaling: 3,
  blinkRate: 1,
  blinkPhase: 1,
  minScale: 1,
  maxScale: 1,
  defaultPattern: 'object',
  indexBuffer: 'skip',
  usage: 'uint',
  logoType: 'uint',
  booster: 'object',
  transform: 16,
  groupIndex: 'uint',
  zOffset: 1,
  spriteScale: 3,
  coneIntensity: 1,
  flareIntensity: 1,
  spriteIntensity: 1,
  coneTextureResPath: 'string',
  glowTextureResPath: 'string',
  layer1MapResPath: 'string',
  layer2MapResPath: 'string',
  maskMapResPath: 'string',
  atlasSize: 'uint',
  atlasAspectRatio: 2,
  color: 4,
  intensity: 1,
  saturation: 1,
  layer1Transform: 4,
  layer2Transform: 4,
  layer1Scroll: 4,
  layer2Scroll: 4,
  maskMapAtlasIndex: 'uint',
  rate: 1,
  phase: 1,
  dutyCycle: 1,
  blinkMode: 'uint',
  redFilePath: 'string',
  translation: 3,
  lowestLodVisible: 'uint',
  buildFilter: 'uint',
};

const classes = new Set([
  'EveSOFDataHull',
  'EveSOFDataHullArea',
  'EveSOFDataTexture',
  'EveSOFDataHullController',
  'EveSOFDataHullSpriteSet',
  'EveSOFDataHullSpriteSetItem',
  'EveSOFDataHullSpotlightSet',
  'EveSOFDataHullSpotlightSetItem',
  'EveSOFDataHullDecalSet',
  'EveSOFDataHullDecalSetItem',
  'EveSOFDataDecalIndexBuffer',
  'EveSOFDataHullPlaneSet',
  'EveSOFDataHullPlaneSetItem',
  'EveSOFDataHullChildSet',
  'EveSOFDataHullChildSetItem',
]);

class Reader {
  constructor(bytes) {
    this.bytes = bytes;
    this.offset = 8;
    this.strings = this.table('latin1');
    this.table('utf16le');
  }

  table(encoding) {
    const end = this.offset + 4 + this.bytes.readUInt32LE(this.offset);
    const strings = this.bytes.toString(encoding, this.offset + 6, end).split('\0');
    this.offset = end;
    return strings;
  }

  uint() {
    this.offset += 4;
    return this.bytes.readUInt32LE(this.offset - 4);
  }

  string() {
    this.offset += 2;
    return this.strings[this.bytes.readUInt16LE(this.offset - 2)];
  }

  floats(count) {
    return Array.from({ length: count }, () => {
      this.offset += 4;
      return this.bytes.readFloatLE(this.offset - 4);
    });
  }

  read(kind) {
    if (kind === 'skip') {
      const length = this.uint();
      this.offset += length;
      return undefined;
    }
    if (kind === 'string') return this.string();
    if (kind === 'uint') return this.uint();
    if (kind === 'bool') return this.bytes[this.offset++] !== 0;
    if (kind === 'object') return this.object();
    if (typeof kind === 'number') return this.floats(kind);
    const length = this.uint();
    if (length > this.bytes.length - this.offset) throw new Error('A list is longer than its file');
    return Array.from({ length }, () => this.object());
  }

  object() {
    if (this.uint() === 0) return undefined;
    const size = this.uint();
    const end = this.offset + size;
    const result = {};
    if (classes.has(this.string())) {
      try {
        while (this.offset < end) {
          const name = this.string();
          result[name] = this.read(members[name]);
        }
      } catch {
        result.unreadable = true;
      }
    }
    this.offset = end;
    return result;
  }
}

export function parseHull(bytes) {
  return new Reader(bytes).object();
}

export function readSpriteSets(hull) {
  return (hull?.spriteSets ?? []).map((set) => ({
    name: set.name,
    skinned: set.skinned === true,
    items: set.items ?? [],
  }));
}

export function readControllers(hull) {
  return (hull?.controllers ?? []).flatMap((controller) => controller?.path ?? []);
}

const STANDALONE = 1;

export function readChildSets(hull) {
  return (hull?.childSets ?? []).map((set) => ({
    unreadable: set.unreadable === true || (set.items ?? []).some((item) => item.unreadable),
    visibilityGroup: set.visibilityGroup ?? 'primary',
    items: (set.items ?? []).filter((item) => (item.buildFilter ?? STANDALONE) & STANDALONE),
  }));
}

export function readSpotlightSets(hull) {
  return (hull?.spotlightSets ?? []).map((set) => ({
    name: set.name,
    skinned: set.skinned === true,
    visibilityGroup: set.visibilityGroup,
    items: set.items ?? [],
  }));
}

export function readDecalSets(hull) {
  return (hull?.decalSets ?? []).map((set) => ({
    name: set.name,
    visibilityGroup: set.visibilityGroup,
    items: set.items ?? [],
  }));
}

export function readPlaneSets(hull) {
  return (hull?.planeSets ?? []).map((set) => ({ ...set, items: set.items ?? [] }));
}
