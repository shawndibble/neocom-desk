const HEADER = 36;
const RANGE = 16384;
const LONG_LENGTHS = [128, 192, 256, 512];
class Decoder {
  #bytes;
  #read = 0;
  #numerator;
  #denominator = 128;
  #step = 0;
  constructor(bytes) {
    this.#bytes = bytes;
    this.#numerator = bytes[0] >> 1;
  }
  peek(max) {
    while (this.#denominator <= 8388608) {
      this.#denominator *= 256;
      const byte = (this.#bytes[this.#read] << 7) | ((this.#bytes[this.#read + 1] ?? 0) >> 1);
      this.#numerator = this.#numerator * 256 + (byte & 255);
      this.#read++;
    }
    this.#step = (this.#denominator / max) >>> 0;
    return Math.min((this.#numerator / this.#step) >>> 0, max - 1);
  }
  take(max, start, size) {
    this.#numerator -= this.#step * start;
    this.#denominator =
      start + size < max ? this.#step * size : this.#denominator - this.#step * start;
  }
  next(max) {
    const value = this.peek(max);
    this.take(max, value, 1);
    return value;
  }
}
class Window {
  #capacity;
  #maxTotal;
  #maxIncrease;
  #ranges;
  #rangeCount = 2;
  #lookup = new Uint16Array(RANGE >> 6);
  #useLookup = false;
  #weights;
  #values;
  #count = 1;
  #total = 4;
  #increase = 4;
  #rebuildAt = 8;
  constructor(max, capacity) {
    this.#capacity = capacity + 1;
    this.#maxTotal = Math.max(256, Math.min(32 * max, 15160));
    this.#maxIncrease = max > 64 ? Math.min(2 * max, (this.#maxTotal >> 1) - 32) : 128;
    this.#weights = new Int32Array(this.#capacity + 1);
    this.#values = new Int32Array(this.#capacity + 1);
    this.#ranges = new Int32Array(this.#capacity + 2);
    this.#weights[0] = 4;
    this.#ranges[1] = RANGE;
  }
  #halveWeights() {
    const weights = this.#weights;
    const values = this.#values;
    let count = this.#count;
    let total = 0;
    for (let i = 0; i < count; i++) {
      weights[i] >>= 1;
      total += weights[i];
    }
    this.#total = total;
    for (let i = 1; i < count; i++) {
      while (i < count && weights[i] === 0) {
        count--;
        weights[i] = weights[count];
        values[i] = values[count];
      }
    }
    if (count > 1) {
      const last = count - 1;
      let heaviest = 1;
      for (let i = 2; i < count; i++) if (weights[i] > weights[heaviest]) heaviest = i;
      [weights[heaviest], weights[last]] = [weights[last], weights[heaviest]];
      [values[heaviest], values[last]] = [values[last], values[heaviest]];
    }
    if (count < this.#capacity && weights[0] === 0) {
      weights[0] = 1;
      this.#total++;
    }
    this.#count = count;
  }
  #rebuild() {
    if (this.#rebuildAt >= this.#maxTotal) this.#halveWeights();
    const weights = this.#weights;
    const count = this.#count;
    const scale = Math.floor((8 * RANGE) / this.#total);
    if (this.#ranges.length < count + 1) this.#ranges = new Int32Array(weights.length + 1);
    const ranges = this.#ranges;
    let start = 0;
    for (let i = 0; i < count; i++) {
      start += Math.floor((weights[i] * scale) / 8);
      ranges[i + 1] = start;
    }
    ranges[count] = RANGE;
    this.#rangeCount = count + 1;
    this.#useLookup = count > 16;
    if (this.#useLookup) {
      let index = 0;
      for (let slot = 0; slot < this.#lookup.length; slot++) {
        while (ranges[index + 1] <= slot << 6) index++;
        this.#lookup[slot] = index;
      }
    }
    if (this.#increase > this.#maxIncrease >> 1) {
      this.#rebuildAt = this.#total + this.#maxIncrease;
    } else {
      this.#increase *= 2;
      this.#rebuildAt = this.#total + this.#increase;
    }
  }
  next(decoder, max) {
    if (this.#total >= this.#rebuildAt) this.#rebuild();
    const ranges = this.#ranges;
    const rangeCount = this.#rangeCount;
    const code = decoder.peek(RANGE);
    let index = 0;
    if (this.#useLookup) {
      index = this.#lookup[code >> 6];
      while (ranges[index + 1] <= code) index++;
    } else {
      let end = rangeCount;
      while (end - index > 1) {
        const middle = (index + end) >> 1;
        if (ranges[middle] <= code) index = middle;
        else end = middle;
      }
    }
    decoder.take(RANGE, ranges[index], ranges[index + 1] - ranges[index]);
    this.#weights[index]++;
    this.#total++;
    if (index > 0) return this.#values[index];
    if (this.#count >= rangeCount && decoder.next(2) === 1) {
      const recent = rangeCount + decoder.next(this.#count - rangeCount + 1) - 1;
      this.#weights[recent] += 2;
      this.#total += 2;
      return this.#values[recent];
    }
    if (this.#count === this.#weights.length) {
      this.#weights = Int32Array.from({ length: 2 * this.#count }, (_, i) => this.#weights[i] ?? 0);
      this.#values = Int32Array.from({ length: 2 * this.#count }, (_, i) => this.#values[i] ?? 0);
    }
    const added = this.#count++;
    this.#weights[added] = 2;
    this.#total += 2;
    if (this.#count === this.#capacity) {
      this.#total -= this.#weights[0];
      this.#weights[0] = 0;
    }
    const value = decoder.next(max);
    this.#values[added] = value;
    return value;
  }
}
function unpackOodle1(packed, size, ends) {
  const output = Buffer.alloc(size);
  const decoder = new Decoder(packed.subarray(HEADER));
  let written = 0;
  ends.forEach((end, part) => {
    const sizes = packed.readUInt32LE(part * 12);
    const counts = packed.readUInt32LE(part * 12 + 4);
    const literalMax = sizes % 512;
    const distanceMax = sizes >>> 9;
    const lowMax = Math.min(distanceMax + 1, 4);
    const middleMax = Math.min((distanceMax >> 2) + 1, 256);
    const highMax = (distanceMax >> 10) + 1;
    const low = new Window(lowMax - 1, lowMax);
    const high = new Window(highMax - 1, (counts >>> 19) + 1);
    const middles = Array.from({ length: highMax }, () => new Window(middleMax - 1, middleMax));
    const literals = Array.from({ length: 4 }, () => new Window(literalMax - 1, counts % 512));
    const lengths = Array.from(
      { length: 65 },
      (_, i) => new Window(64, packed[part * 12 + 8 + (i < 64 ? 3 - (i >> 4) : 0)])
    );
    let partWritten = 0;
    let lengthCode = 0;
    while (written < end) {
      lengthCode = lengths[lengthCode].next(decoder, 65);
      if (lengthCode === 0) {
        output[written] = literals[written % 4].next(decoder, literalMax);
        written++;
        partWritten++;
        continue;
      }
      const length = lengthCode < 61 ? lengthCode + 1 : LONG_LENGTHS[lengthCode - 61];
      const reach = Math.min(distanceMax, partWritten);
      const lowPart = low.next(decoder, lowMax);
      const highPart = high.next(decoder, (reach >> 10) + 1);
      const middlePart = middles[highPart].next(decoder, Math.min((reach >> 2) + 1, 256));
      const distance = highPart * 1024 + middlePart * 4 + lowPart + 1;
      for (let i = 0; i < length; i++, written++) output[written] = output[written - distance];
      partWritten += length;
    }
  });
  return output;
}
export { unpackOodle1 };
