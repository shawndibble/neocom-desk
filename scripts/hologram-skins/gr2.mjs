const INLINE = 1;
const REFERENCE = 2;
const ARRAY = 3;
const ARRAY_OF_REFERENCES = 4;
const VARIANT = 5;
const VARIANT_ARRAY = 7;
const STRING = 8;
const TRANSFORM = 9;
const TRANSFORM_BYTES = 68;
const WIDE_POINTERS = 0x5e499be5;

function half(bits) {
  const sign = bits >> 15 ? -1 : 1;
  const exponent = (bits >> 10) & 31;
  const fraction = (bits & 1023) / 1024;
  return sign * (exponent === 0 ? 2 ** -14 * fraction : 2 ** (exponent - 15) * (1 + fraction));
}

const numbers = {
  10: [4, (bytes, offset) => bytes.readFloatLE(offset)],
  11: [1, (bytes, offset) => bytes.readInt8(offset)],
  12: [1, (bytes, offset) => bytes.readUInt8(offset)],
  13: [1, (bytes, offset) => bytes.readInt8(offset) / 127],
  14: [1, (bytes, offset) => bytes.readUInt8(offset) / 255],
  15: [2, (bytes, offset) => bytes.readInt16LE(offset)],
  16: [2, (bytes, offset) => bytes.readUInt16LE(offset)],
  17: [2, (bytes, offset) => bytes.readInt16LE(offset) / 32767],
  18: [2, (bytes, offset) => bytes.readUInt16LE(offset) / 65535],
  19: [4, (bytes, offset) => bytes.readInt32LE(offset)],
  20: [4, (bytes, offset) => bytes.readUInt32LE(offset)],
  21: [2, (bytes, offset) => half(bytes.readUInt16LE(offset))],
};

function readSections(file, { unpackBitKnit2, unpackOodle1 }) {
  const first = 32 + file.readUInt32LE(44);
  return Array.from({ length: file.readUInt32LE(48) }, (_, i) => {
    const field = (index) => file.readUInt32LE(first + i * 44 + index * 4);
    const compression = field(0);
    const packed = file.subarray(field(1), field(1) + field(2));
    const size = field(3);
    const pointers = new Map();
    let fixups = file.subarray(field(7));
    if (compression === 4 && field(8) > 0) {
      fixups = unpackBitKnit2(fixups.subarray(4, 4 + fixups.readUInt32LE(0)), field(8) * 12);
    }
    for (let j = 0; j < field(8); j++) {
      pointers.set(fixups.readUInt32LE(j * 12), {
        section: fixups.readUInt32LE(j * 12 + 4),
        offset: fixups.readUInt32LE(j * 12 + 8),
      });
    }
    if (packed.length === 0 || compression === 0) return { bytes: packed, pointers };
    if (compression === 2)
      return { bytes: unpackOodle1(packed, size, [field(5), field(6), size]), pointers };
    if (compression === 4) return { bytes: unpackBitKnit2(packed, size), pointers };
    throw new Error(`Unknown compression ${compression}`);
  });
}

export function createGr2Reader(unpackers) {
  return function readGr2(file) {
    const pointerSize = file.readUInt32LE(0) === WIDE_POINTERS ? 8 : 4;
    const sections = readSections(file, unpackers);
    const types = new Map();
    const target = ({ section, offset }) => sections[section].pointers.get(offset);
    const string = ({ section, offset }) => {
      const { bytes } = sections[section];
      return bytes.toString('latin1', offset, bytes.indexOf(0, offset));
    };
    const sizeOf = (type, width, of) => {
      if (type === INLINE) return typeAt(of).size * width;
      if (type === TRANSFORM) return TRANSFORM_BYTES;
      if (type === ARRAY || type === ARRAY_OF_REFERENCES) return 4 + pointerSize;
      if (type === VARIANT) return 2 * pointerSize;
      if (type === VARIANT_ARRAY) return 4 + 2 * pointerSize;
      return numbers[type] === undefined ? pointerSize : numbers[type][0] * width;
    };
    const typeAt = (pointer) => {
      const key = `${pointer.section}:${pointer.offset}`;
      const known = types.get(key);
      if (known !== undefined) return known;
      const result = { members: new Map(), size: 0 };
      types.set(key, result);
      const { bytes } = sections[pointer.section];
      for (
        let { offset } = pointer;
        bytes.readUInt32LE(offset) !== 0;
        offset += 20 + 3 * pointerSize
      ) {
        const type = bytes.readUInt32LE(offset);
        const name = string(target({ ...pointer, offset: offset + 4 }));
        const of = target({ ...pointer, offset: offset + 4 + pointerSize });
        const width = Math.max(1, bytes.readInt32LE(offset + 4 + 2 * pointerSize));
        result.members.set(name, { type, of, width, offset: result.size });
        result.size += sizeOf(type, width, of);
      }
      return result;
    };
    const struct = (type, section, offset) => ({
      names: () => [...type.members.keys()],
      get(name) {
        const member = type.members.get(name);
        return member && read(member, section, offset + member.offset);
      },
    });
    const within = (count, size, first) => {
      if (count === 0) return;
      if (!first || count * size > sections[first.section].bytes.length - first.offset)
        throw new Error('an array is longer than its file');
    };
    const array = (type, count, first) => {
      within(count, type.size, first);
      return Array.from({ length: count }, (_, i) =>
        struct(type, first.section, first.offset + i * type.size)
      );
    };
    const read = ({ type, of, width }, section, offset) => {
      const { bytes } = sections[section];
      const number = numbers[type];
      if (number !== undefined) {
        const [size, readNumber] = number;
        return Array.from({ length: width }, (_, i) => readNumber(bytes, offset + i * size));
      }
      const after = (size) => ({ section, offset: offset + size });
      const pointer = target({ section, offset });
      switch (type) {
        case INLINE:
          return struct(typeAt(of), section, offset);
        case REFERENCE:
          return pointer && struct(typeAt(of), pointer.section, pointer.offset);
        case STRING:
          return pointer && string(pointer);
        case ARRAY:
          return array(typeAt(of), bytes.readUInt32LE(offset), target(after(4)));
        case ARRAY_OF_REFERENCES: {
          const first = target(after(4));
          within(bytes.readUInt32LE(offset), pointerSize, first);
          return Array.from({ length: bytes.readUInt32LE(offset) }, (_, i) => {
            const element = target({
              section: first.section,
              offset: first.offset + i * pointerSize,
            });
            return struct(typeAt(of), element.section, element.offset);
          });
        }
        case VARIANT: {
          const data = target(after(pointerSize));
          return pointer && data && struct(typeAt(pointer), data.section, data.offset);
        }
        case VARIANT_ARRAY:
          return (
            pointer &&
            array(
              typeAt(pointer),
              bytes.readUInt32LE(offset + pointerSize),
              target(after(pointerSize + 4))
            )
          );
        case TRANSFORM: {
          const floats = (from, count) =>
            Array.from({ length: count }, (_, i) => bytes.readFloatLE(offset + 4 + (from + i) * 4));
          return { position: floats(0, 3), orientation: floats(3, 4), scaleShear: floats(7, 9) };
        }
        default:
          throw new Error(`Cannot read type ${type}`);
      }
    };
    const root = (offset) => ({
      section: file.readUInt32LE(offset),
      offset: file.readUInt32LE(offset + 4),
    });
    const start = root(60);
    return struct(typeAt(root(52)), start.section, start.offset);
  };
}
