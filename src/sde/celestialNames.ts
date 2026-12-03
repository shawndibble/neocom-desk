const ROMAN: readonly (readonly [number, string])[] = [
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

export function romanNumeral(n: number): string {
  let rest = n;
  let out = '';
  for (const [value, numeral] of ROMAN) {
    while (rest >= value) {
      out += numeral;
      rest -= value;
    }
  }
  return out;
}

export function planetName(systemName: string, celestialIndex: number): string {
  return `${systemName} ${romanNumeral(celestialIndex)}`;
}

export function moonName(systemName: string, celestialIndex: number, orbitIndex: number): string {
  return `${planetName(systemName, celestialIndex)} - Moon ${orbitIndex}`;
}

export function stargateName(destinationName: string): string {
  return `Stargate (${destinationName})`;
}
