import { BlackReader } from '../lib/hologramBlack.mjs';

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
  alwaysOn: 'bool',
  hasTrail: 'bool',
  atlasIndex0: 'uint',
  atlasIndex1: 'uint',
  functionality: 4,
  lightScale: 1,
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
  glowColorType: 'uint',
};

const PARAMETER = 'EveSOFDataParameter';
const parameterMembers = { name: 'string', value: 4 };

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
  'EveSOFDataHullLocatorSet',
  'EveSOFDataHullLocatorSetGroup',
  'EveSOFDataTransform',
  'EveSOFDataHullBooster',
  'EveSOFDataHullBoosterItem',
]);

export function parseHull(bytes) {
  return new BlackReader(bytes, {
    membersOf: (name) => {
      if (name === PARAMETER) return parameterMembers;
      return classes.has(name) ? members : undefined;
    },
  }).object();
}

const hazeMembers = {
  ...members,
  intensity: 'float',
  saturation: 'float',
  innerScaleMultiplier: 'float',
  outerScaleMultiplier: 'float',
  noiseAmplitude: 'float',
  noiseFrequency: 'float',
  noiseOctaves: 'uint',
  lightProfilePath: 'wstring',
  hazeType: 'uint',
  hazeBrightness: 'float',
  hazeFalloff: 'float',
  sourceSize: 'float',
  sourceBrightness: 'float',
  boosterGainInfluence: 'bool',
};

const hazeClasses = new Set([
  'EveSOFDataHullHazeSet',
  'EveSOFDataHullHazeSetItem',
  'EveSOFDataPointLightAttachment',
]);

export function readHazeSets(bytes) {
  const hull = new BlackReader(bytes, {
    membersOf: (name) => {
      if (name === 'EveSOFDataHull') return members;
      return hazeClasses.has(name) ? hazeMembers : undefined;
    },
  }).object();
  return (hull?.hazeSets ?? []).filter(Boolean);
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
  return (hull?.childSets ?? []).filter(Boolean).map((set) => {
    const items = (set.items ?? []).filter(Boolean);
    return {
      unreadable: set.unreadable === true || items.some((item) => item.unreadable),
      visibilityGroup: set.visibilityGroup ?? 'primary',
      items: items.filter((item) => (item.buildFilter ?? STANDALONE) & STANDALONE),
    };
  });
}

export function readLocatorSets(hull) {
  const flat = (sets) =>
    (sets ?? [])
      .filter(Boolean)
      .flatMap((set) => (set.locatorSets ? flat(set.locatorSets) : [set]));
  return flat(hull?.locatorSets).map((set) => ({
    name: set.name ?? '',
    unreadable: set.unreadable === true,
    locators: (set.locators ?? []).filter(Boolean),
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
