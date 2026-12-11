import { describe, expect, it } from 'vitest';
import { createGr2Reader } from '../hologram-skins/gr2.mjs';

const STRING = 8;
const ARRAY = 3;
const VARIANT = 5;
const TRANSFORM = 9;
const UINT32 = 20;
const MEMBER_BYTES = 32;
const HEADER_BYTES = 72;
const SECTION_BYTES = 44;

function granny({ items = [7, 9], claimed = items.length } = {}) {
  const data = Buffer.alloc(1024);
  const pointers = [];
  let end = 0;
  const put = (size) => {
    const at = end;
    end += size;
    return at;
  };
  const text = (value) => {
    const at = put(value.length + 1);
    data.write(value, at, 'latin1');
    return at;
  };
  const type = (members) => {
    const names = members.map(([, name]) => text(name));
    const at = put(members.length * MEMBER_BYTES + 4);
    members.forEach(([kind, , of], i) => {
      data.writeUInt32LE(kind, at + i * MEMBER_BYTES);
      pointers.push([at + i * MEMBER_BYTES + 4, names[i]]);
      if (of !== undefined) pointers.push([at + i * MEMBER_BYTES + 8, of]);
    });
    return at;
  };
  const item = type([[UINT32, 'Value']]);
  const rootType = type([
    [STRING, 'Name'],
    [ARRAY, 'Items', item],
    [VARIANT, 'Extra'],
    [TRANSFORM, 'Transform'],
  ]);
  const name = text('Rotor');
  const list = put(items.length * 4);
  items.forEach((value, i) => data.writeUInt32LE(value, list + i * 4));
  const extra = put(4);
  data.writeUInt32LE(42, extra);
  const root = put(88);
  pointers.push([root, name], [root + 8, list], [root + 12, item], [root + 16, extra]);
  data.writeUInt32LE(claimed, root + 4);
  [1, 2, 3, 0, 0, 0, 1].forEach((value, i) => data.writeFloatLE(value, root + 24 + i * 4));

  const file = Buffer.alloc(HEADER_BYTES + SECTION_BYTES + end + pointers.length * 12);
  const dataAt = HEADER_BYTES + SECTION_BYTES;
  file.writeUInt32LE(HEADER_BYTES - 32, 44);
  file.writeUInt32LE(1, 48);
  file.writeUInt32LE(rootType, 56);
  file.writeUInt32LE(root, 64);
  file.writeUInt32LE(dataAt, HEADER_BYTES + 4);
  file.writeUInt32LE(end, HEADER_BYTES + 8);
  file.writeUInt32LE(end, HEADER_BYTES + 12);
  file.writeUInt32LE(dataAt + end, HEADER_BYTES + 28);
  file.writeUInt32LE(pointers.length, HEADER_BYTES + 32);
  data.copy(file, dataAt, 0, end);
  pointers.forEach(([from, to], i) => {
    file.writeUInt32LE(from, dataAt + end + i * 12);
    file.writeUInt32LE(to, dataAt + end + i * 12 + 8);
  });
  return file;
}

const refuse = () => {
  throw new Error('nothing here is packed');
};
const readGr2 = createGr2Reader({ unpackBitKnit2: refuse, unpackOodle1: refuse });

describe('createGr2Reader', () => {
  it('reads a string, an array, a variant and a transform of an unpacked file', () => {
    const root = readGr2(granny());
    expect(root.names()).toEqual(['Name', 'Items', 'Extra', 'Transform']);
    expect(root.get('Name')).toBe('Rotor');
    expect(root.get('Items').map((item) => item.get('Value'))).toEqual([[7], [9]]);
    expect(root.get('Extra').get('Value')).toEqual([42]);
    expect(root.get('Transform').position).toEqual([1, 2, 3]);
    expect(root.get('Transform').orientation).toEqual([0, 0, 0, 1]);
    expect(root.get('Missing')).toBeUndefined();
  });

  it('reads an empty array', () => {
    expect(readGr2(granny({ items: [] })).get('Items')).toEqual([]);
  });

  it('refuses an array that claims more than its file holds', () => {
    const root = readGr2(granny({ claimed: 1_000_000 }));
    expect(() => root.get('Items')).toThrow('an array is longer than its file');
  });
});
