const SIZES = { string: 2, wstring: 2, uint: 4, float: 4, bool: 1 };
const CLASS_NAME = /^[A-Z]\w*$/;

export function stringTables(bytes) {
  const tables = [];
  let offset = 8;
  for (const encoding of ['latin1', 'utf16le']) {
    const end = offset + 4 + bytes.readUInt32LE(offset);
    tables.push(bytes.toString(encoding, offset + 6, end).split('\0'));
    offset = end;
  }
  return { strings: tables[0], dataStart: offset };
}

export const floatsAt = (bytes, at, count) =>
  Array.from({ length: count }, (_, i) => bytes.readFloatLE(at + i * 4));

export class BlackReader {
  constructor(bytes, { membersOf, strict = false, structs = {}, lenient = false }) {
    const { strings, dataStart } = stringTables(bytes);
    this.bytes = bytes;
    this.strings = strings;
    this.offset = dataStart;
    this.membersOf = membersOf;
    this.strict = strict;
    this.structs = structs;
    this.lenient = lenient;
    this.limit = bytes.length;
    this.seen = new Map();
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
    const stored = this.bytes.readUInt16LE(this.offset);
    this.offset += 2;
    if (stored !== size) throw new Error(`a row of ${stored} bytes, not ${size}`);
    return Array.from({ length: count }, () => {
      this.offset += size;
      return read(this.bytes.subarray(this.offset - size, this.offset), this.strings);
    });
  }

  list() {
    const length = this.uint();
    if (length > this.bytes.length - this.offset) throw new Error('A list is longer than its file');
    return Array.from({ length }, () => this.object());
  }

  value(kind) {
    if (typeof kind === 'number') {
      this.offset += kind * 4;
      return floatsAt(this.bytes, this.offset - kind * 4, kind);
    }
    if (kind === 'object') return this.object();
    if (kind === 'embed') return this.body({});
    if (kind === 'skip') {
      const length = this.uint();
      this.offset += length;
      return undefined;
    }
    if (this.structs[kind]) return this.rows(this.structs[kind]);
    if (!(kind in SIZES)) return this.list();
    const at = this.offset;
    this.offset += SIZES[kind];
    if (kind === 'float') return this.bytes.readFloatLE(at);
    if (kind === 'uint') return this.bytes.readUInt32LE(at);
    if (kind === 'bool') return this.bytes[at] !== 0;
    return this.strings[this.bytes.readUInt16LE(at)];
  }

  object() {
    const id = this.uint();
    if (id === 0) return undefined;
    if (!this.strict) return this.body({});
    if (this.seen.has(id)) return this.seen.get(id);
    const result = {};
    this.seen.set(id, result);
    if (this.lenient && !this.startsObject()) return Object.assign(result, { unread: true });
    return this.body(result);
  }

  startsObject() {
    if (this.offset + 6 > this.limit) return false;
    const end = this.offset + 4 + this.bytes.readUInt32LE(this.offset);
    return (
      end <= this.limit && CLASS_NAME.test(this.strings[this.bytes.readUInt16LE(this.offset + 4)])
    );
  }

  skipped(result, end) {
    for (const name of Object.keys(result)) if (name !== 'class') delete result[name];
    this.offset = end;
    return Object.assign(result, { unread: true });
  }

  body(result) {
    const end = this.uint() + this.offset;
    const className = this.string();
    const members = this.membersOf(className);
    if (this.strict) {
      result.class = className;
      if (!members) {
        if (this.lenient) return this.skipped(result, end);
        throw new Error(`the class ${className} is not read`);
      }
      const outer = this.limit;
      this.limit = end;
      try {
        while (this.offset < end) {
          const name = this.string();
          if (!(name in members)) {
            if (this.lenient) break;
            throw new Error(`the member ${className}.${name} is not read`);
          }
          result[name] = this.value(members[name]);
        }
      } finally {
        this.limit = outer;
      }
      if (this.offset !== end) {
        if (this.lenient) return this.skipped(result, end);
        throw new Error(`${className} does not end where it says`);
      }
      return result;
    }
    if (members) {
      try {
        while (this.offset < end) {
          const name = this.string();
          result[name] = this.value(members[name]);
        }
      } catch {
        result.unreadable = true;
      }
    }
    this.offset = end;
    return result;
  }
}
