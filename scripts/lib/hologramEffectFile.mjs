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

const AREAS = Object.fromEntries(
  [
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
  ].map((name) => [name, 'list'])
);

const CHANNEL = { name: 'string', keys: 'keys', timeOffset: 'float', timeScale: 'float' };
const ENDS = { extrapolationBefore: 'uint', extrapolationAfter: 'uint' };

const stringAt = (row, at, strings) => strings[row.readUInt16LE(at)];
const floatsAt = (row, at, count) =>
  Array.from({ length: count }, (_, i) => row.readFloatLE(at + i * 4));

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

const SIZES = { string: 2, wstring: 2, uint: 4, float: 4, bool: 1 };

class EffectReader {
  constructor(bytes, classes) {
    this.bytes = bytes;
    this.classes = classes;
    this.offset = 8;
    this.strings = this.table('latin1');
    this.table('utf16le');
    this.seen = new Map();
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

  rows({ size, read }) {
    const count = this.uint();
    this.offset += 2;
    if (this.bytes.readUInt16LE(this.offset - 2) !== size)
      throw new Error(`a row of ${this.bytes.readUInt16LE(this.offset - 2)} bytes, not ${size}`);
    return Array.from({ length: count }, () => {
      this.offset += size;
      return read(this.bytes.subarray(this.offset - size, this.offset), this.strings);
    });
  }

  value(kind) {
    if (typeof kind === 'number') {
      this.offset += kind * 4;
      return floatsAt(this.bytes, this.offset - kind * 4, kind);
    }
    if (kind === 'object') return this.object();
    if (kind === 'embed') return this.body();
    if (kind === 'list') return Array.from({ length: this.uint() }, () => this.object());
    if (STRUCTS[kind]) return this.rows(STRUCTS[kind]);
    const at = this.offset;
    this.offset += SIZES[kind];
    if (kind === 'string') return this.strings[this.bytes.readUInt16LE(at)];
    if (kind === 'float') return this.bytes.readFloatLE(at);
    if (kind === 'uint') return this.bytes.readUInt32LE(at);
    if (kind === 'bool') return this.bytes[at] !== 0;
    return undefined;
  }

  object() {
    const id = this.uint();
    if (id === 0) return null;
    if (this.seen.has(id)) return this.seen.get(id);
    const result = {};
    this.seen.set(id, result);
    return this.body(result);
  }

  body(result = {}) {
    const end = this.uint() + this.offset;
    const className = this.string();
    const members = this.classes[className];
    if (!members) throw new Error(`the class ${className} is not read`);
    result.class = className;
    while (this.offset < end) {
      const name = this.string();
      if (!(name in members)) throw new Error(`the member ${className}.${name} is not read`);
      result[name] = this.value(members[name]);
    }
    if (this.offset !== end) throw new Error(`${className} does not end where it says`);
    return result;
  }
}

export function parseEffectFile(bytes, classes = EFFECT_CLASSES) {
  if (bytes.length < 16 || bytes.readUInt32LE(0) !== 0xb1acf11e)
    throw new Error('not a .black file');
  return new EffectReader(bytes, classes).object();
}

export function parseFirst(bytes, className, classes) {
  const reader = new EffectReader(bytes, classes);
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
