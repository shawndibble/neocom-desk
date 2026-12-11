import { BlackReader, floatsAt } from './hologramBlack.mjs';

const CHILD = {
  name: 'string',
  display: 'bool',
  translation: 3,
  rotation: 4,
  scaling: 3,
  localTransform: 16,
  useSRT: 'bool',
  staticTransform: 'bool',
  minScreenSize: 'float',
  transformModifiers: 'list',
  lights: 'list',
};

export const MESH_AREAS = [
  'opaqueAreas',
  'decalAreas',
  'depthAreas',
  'transparentAreas',
  'additiveAreas',
  'pickableAreas',
  'mirrorAreas',
  'decalNormalAreas',
  'depthNormalAreas',
  'opaquePrepassAreas',
  'decalPrepassAreas',
  'geometryEraserAreas',
  'distortionAreas',
  'flareAreas',
];
const AREAS = Object.fromEntries(MESH_AREAS.map((name) => [name, 'list']));

const CHANNEL = { name: 'string', keys: 'keys', timeOffset: 'float', timeScale: 'float' };
const ENDS = { extrapolationBefore: 'uint', extrapolationAfter: 'uint' };

const stringAt = (row, at, strings) => strings[row.readUInt16LE(at)];

const STRUCTS = {
  options: {
    size: 16,
    read: (row, strings) => [stringAt(row, 0, strings), stringAt(row, 8, strings)],
  },
  constants: {
    size: 24,
    read: (row, strings) => ({ name: stringAt(row, 0, strings), value: floatsAt(row, 8, 4) }),
  },
  keys: {
    size: 20,
    read: (row) => ({
      time: row.readFloatLE(0),
      value: row.readFloatLE(4),
      leftTangent: row.readFloatLE(8),
      rightTangent: row.readFloatLE(12),
      interpolation: row[18],
    }),
  },
};

export const EFFECT_CLASSES = {
  EveChildContainer: {
    ...CHILD,
    objects: 'list',
    curveSets: 'list',
    controllers: 'list',
    inheritProperties: 'object',
    displayFilter: 'uint',
  },
  EveChildMesh: { ...CHILD, mesh: 'object', sortValueOffset: 'float', sortValueScale: 'float' },
  EveChildQuad: { ...CHILD, effect: 'object', color: 4, brightness: 'float' },
  EveChildInheritProperties: {},
  EveChildModifierCameraOrientedRotationConstrained: {},
  EveChildModifierHalo: {},
  Tr2Mesh: { name: 'string', display: 'bool', geometryResPath: 'string', ...AREAS },
  Tr2MeshArea: {
    name: 'string',
    display: 'bool',
    index: 'uint',
    count: 'uint',
    reversed: 'bool',
    effect: 'object',
  },
  Tr2Effect: {
    name: 'string',
    effectFilePath: 'string',
    options: 'options',
    constParameters: 'constants',
    parameters: 'list',
    resources: 'list',
  },
  Tr2Vector4Parameter: { name: 'string', value: 4 },
  TriTextureParameter: { name: 'string', resourcePath: 'string' },
  Tr2PointLight: {
    name: 'string',
    position: 3,
    radius: 'float',
    innerRadius: 'float',
    color: 4,
    brightness: 'float',
    noiseAmplitude: 'float',
    noiseFrequency: 'float',
    noiseOctaves: 'uint',
    boneIndex: 'uint',
    scaleBrightness: 'bool',
  },
  Tr2SpotLight: {
    name: 'string',
    position: 3,
    rotation: 4,
    radius: 'float',
    innerRadius: 'float',
    innerAngle: 'float',
    lightProfilePath: 'wstring',
    outerAngle: 'float',
    color: 4,
    brightness: 'float',
    noiseAmplitude: 'float',
    noiseFrequency: 'float',
    noiseOctaves: 'uint',
    boneIndex: 'uint',
  },
  TriCurveSet: {
    name: 'string',
    curves: 'list',
    bindings: 'list',
    ranges: 'list',
    scale: 'float',
    playOnLoad: 'bool',
    useSimTimeRebase: 'bool',
  },
  Tr2CurveSetRange: { name: 'string', startTime: 'float', endTime: 'float', looped: 'bool' },
  Tr2CurveScalar: { ...CHANNEL, ...ENDS },
  Tr2CurveVector3: { name: 'string', x: 'embed', y: 'embed', z: 'embed' },
  Tr2CurveColor: {
    name: 'string',
    srgbOutput: 'bool',
    r: 'embed',
    g: 'embed',
    b: 'embed',
    a: 'embed',
    timeOffset: 'float',
  },
  TriPerlinCurve: {
    name: 'wstring',
    value: 'float',
    offset: 'float',
    scale: 'float',
    alpha: 'float',
    speed: 'float',
    beta: 'float',
    n: 'uint',
  },
  TriValueBinding: {
    name: 'string',
    sourceObject: 'object',
    sourceAttribute: 'string',
    destinationObject: 'object',
    destinationAttribute: 'string',
    scale: 'float',
    offset: 4,
  },
  Tr2Controller: {
    name: 'string',
    isShared: 'bool',
    stateMachines: 'list',
    variables: 'list',
    eventHandlers: 'list',
  },
  Tr2StateMachine: { name: 'string', states: 'list', startState: 'object' },
  Tr2StateMachineState: {
    name: 'string',
    actions: 'list',
    transitions: 'list',
    finalizer: 'object',
  },
  Tr2StateMachineTransition: { name: 'string', condition: 'string' },
  Tr2ControllerFloatVariable: {
    name: 'string',
    variableType: 'uint',
    defaultValue: 'float',
    enumValues: 'string',
  },
  Tr2ActionAnimateCurveSet: { value: 'string', curveSet: 'object' },
  Tr2ActionPlayCurveSet: { curveSetName: 'string', rangeName: 'string', syncToRange: 'bool' },
  Tr2ActionPlayMeshAnimation: {
    animation: 'string',
    mask: 'string',
    playAction: 'uint',
    stopAction: 'uint',
    loops: 'uint',
    delay: 'float',
    speed: 'float',
    destinationType: 'uint',
    path: 'string',
  },
  Tr2ActionPlaySound: {
    emitter: 'string',
    event: 'string',
    target: 'string',
    bypassPrefix: 'bool',
  },
  Tr2ActionSetValue: {
    path: 'string',
    destination: 'object',
    attribute: 'string',
    value: 'string',
    delayBinding: 'bool',
  },
  Tr2SyncToAnimation: { mask: 'string' },
};

const strictReader = (bytes, classes, lenient = false) =>
  new BlackReader(bytes, {
    membersOf: (name) => classes[name],
    strict: true,
    structs: STRUCTS,
    lenient,
  });

function assertBlack(bytes) {
  if (bytes.length < 16 || bytes.readUInt32LE(0) !== 0xb1acf11e)
    throw new Error('not a .black file');
}

export function parseEffectFile(bytes, classes = EFFECT_CLASSES) {
  assertBlack(bytes);
  return strictReader(bytes, classes).object();
}

export function parseEffectParts(bytes, classes = EFFECT_CLASSES) {
  assertBlack(bytes);
  return strictReader(bytes, classes, true).object();
}

export function parseFirst(bytes, className, classes) {
  const reader = strictReader(bytes, classes);
  const classId = reader.strings.indexOf(className);
  if (classId < 0) return null;
  for (let at = reader.offset; at + 10 <= bytes.length; at++) {
    if (bytes.readUInt32LE(at) === 0 || bytes.readUInt16LE(at + 8) !== classId) continue;
    try {
      reader.offset = at;
      reader.seen.clear();
      return reader.object();
    } catch {
      continue;
    }
  }
  return null;
}
