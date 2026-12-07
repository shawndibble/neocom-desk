import { describe, expect, it } from 'vitest';
import { isSurveyScanText, parseSurveyScan } from './parseScan';

const SCAN = [
  'Pyroxeres\t8,016\t2,404 m3\t184,000.00 ISK\t33 km',
  'Pyroxeres II-Grade\t9,840\t2,952 m3\t221,000.00 ISK\t13 km',
  'Pyroxeres III-Grade\t4,268\t1,280 m3\t107,000.00 ISK\t34 km',
  'Veldspar\t82,608\t8,260 m3\t772,000.00 ISK\t23 km',
].join('\n');

describe('parseSurveyScan', () => {
  it('reads ore, units, volume and distance from tab-separated rows', () => {
    expect(parseSurveyScan(SCAN)).toEqual([
      { ore: 'Pyroxeres', units: 8016, volume: 2404, isk: 184_000, distanceM: 33_000 },
      { ore: 'Pyroxeres II-Grade', units: 9840, volume: 2952, isk: 221_000, distanceM: 13_000 },
      { ore: 'Pyroxeres III-Grade', units: 4268, volume: 1280, isk: 107_000, distanceM: 34_000 },
      { ore: 'Veldspar', units: 82608, volume: 8260, isk: 772_000, distanceM: 23_000 },
    ]);
  });

  it('reads the same rows when the tabs arrived as runs of spaces', () => {
    const spaced = SCAN.replace(/\t/g, '    ');
    expect(parseSurveyScan(spaced)).toEqual(parseSurveyScan(SCAN));
  });

  it('accepts m3 written as m³, CRLF line endings, blank lines and plain metres', () => {
    const rows = parseSurveyScan('Scordite\t35,162\t5,274 m³\t570,000.00 ISK\t950 m\r\n\r\n');
    expect(rows).toEqual([
      { ore: 'Scordite', units: 35162, volume: 5274, isk: 570_000, distanceM: 950 },
    ]);
  });

  it('accepts a row without the ISK column and distances in AU', () => {
    const rows = parseSurveyScan('Veldspar\t100\t10 m3\t1.5 AU');
    expect(rows).toEqual([{ ore: 'Veldspar', units: 100, volume: 10, distanceM: 224_396_806_050 }]);
  });

  it('reads a dash in the ISK column as an unpriced rock', () => {
    const rows = parseSurveyScan(
      'Kylixium II-Grade    16\u2019492    19\u2019790 m3    -    119 km\nOmber    107\u2019520    64\u2019512 m3    11\u2019800\u2019000.00 ISK    22 km'
    );
    expect(rows).toEqual([
      { ore: 'Kylixium II-Grade', units: 16492, volume: 19790, distanceM: 119_000 },
      { ore: 'Omber', units: 107520, volume: 64512, isk: 11_800_000, distanceM: 22_000 },
    ]);
  });

  it('parses a scan where every rock is unpriced', () => {
    const rows = parseSurveyScan('Kernite\t100\t200 m3\t-\t5 km\nKernite\t300\t600 m3\t-\t7 km');
    expect(rows).toEqual([
      { ore: 'Kernite', units: 100, volume: 200, distanceM: 5000 },
      { ore: 'Kernite', units: 300, volume: 600, distanceM: 7000 },
    ]);
  });

  it('skips the group header line the scanner prints above each ore', () => {
    const text = [
      'Pyroxeres II-Grade',
      'Pyroxeres II-Grade\t2,312\t693 m3\t51,900.00 ISK\t8,656 m',
      'Pyroxeres II-Grade\t9,840\t2,952 m3\t221,000.00 ISK\t12 km',
      'Scordite',
      'Scordite\t35,162\t5,274 m3\t570,000.00 ISK\t36 km',
    ].join('\n');
    expect(parseSurveyScan(text)).toEqual([
      { ore: 'Pyroxeres II-Grade', units: 2312, volume: 693, isk: 51_900, distanceM: 8656 },
      { ore: 'Pyroxeres II-Grade', units: 9840, volume: 2952, isk: 221_000, distanceM: 12_000 },
      { ore: 'Scordite', units: 35162, volume: 5274, isk: 570_000, distanceM: 36_000 },
    ]);
  });

  it('does not accept headers with no rows at all', () => {
    expect(parseSurveyScan('Scordite\nVeldspar')).toBeNull();
    expect(parseSurveyScan('Tritanium\nPyerite\nMexallon')).toBeNull();
  });

  it('skips the header of an ore group that has no rocks, wherever it sits', () => {
    const text = [
      'Pyroxeres\t3,928\t1,178 m3\t90,000.00 ISK\t22 km',
      'Pyroxeres II-Grade',
      'Pyroxeres II-Grade\t3,644\t1,093 m3\t81,700.00 ISK\t21 km',
      'Scordite II-Grade',
      'Scordite II-Grade\t7,396\t1,109 m3\t128,000.00 ISK\t19 km',
      'Scordite III-Grade',
      'Veldspar',
      'Veldspar\t23,799\t2,379 m3\t223,000.00 ISK\t20 km',
      'Veldspar III-Grade',
      'Veldspar III-Grade\t34,126\t3,412 m3\t364,000.00 ISK\t19 km',
      'Veldspar IV-Grade',
    ].join('\n');
    expect(parseSurveyScan(text)?.map((r) => r.ore)).toEqual([
      'Pyroxeres',
      'Pyroxeres II-Grade',
      'Scordite II-Grade',
      'Veldspar',
      'Veldspar III-Grade',
    ]);
  });

  it('is still not a scan when a stray line sits among the rows', () => {
    const text = [
      'Veldspar\t23,799\t2,379 m3\t223,000.00 ISK\t20 km',
      'not a header 12',
      'Veldspar\t28,422\t2,842 m3\t266,000.00 ISK\t23 km',
    ].join('\n');
    expect(parseSurveyScan(text)).toBeNull();
  });

  it('reads an ice scan, where a unit is 1,000 m3', () => {
    const ice = [
      'Clear Icicle\t25\t25,000 m3\t5,120,000.00 ISK\t28 km',
      'Clear Icicle\t29\t29,000 m3\t5,940,000.00 ISK\t7,222 m',
    ].join('\n');
    expect(parseSurveyScan(ice)).toEqual([
      { ore: 'Clear Icicle', units: 25, volume: 25_000, isk: 5_120_000, distanceM: 28_000 },
      { ore: 'Clear Icicle', units: 29, volume: 29_000, isk: 5_940_000, distanceM: 7222 },
    ]);
  });

  it('returns null for text that is not a survey scan', () => {
    expect(parseSurveyScan('')).toBeNull();
    expect(parseSurveyScan('Tritanium\t1000\nPyerite\t500')).toBeNull();
    expect(parseSurveyScan('[Rifter, Rifter]\nSmall Armor Repairer I')).toBeNull();
  });

  it('returns null when any line is not a scan row', () => {
    expect(parseSurveyScan(`${SCAN}\nsomething else`)).toBeNull();
  });
});

describe('isSurveyScanText', () => {
  it('is true for a scan and false for item lists the Appraisal tab takes', () => {
    expect(isSurveyScanText(SCAN)).toBe(true);
    expect(isSurveyScanText('Tritanium\t1000\nPyerite\t500')).toBe(false);
    expect(isSurveyScanText('Veldspar\t1000 m3')).toBe(false);
  });

  it('reads a scan pasted from a client that swaps the period and the comma', () => {
    const text = [
      'Bitumens\t13.812\t138.120 m3\t5.100.000,00 ISK\t112 km',
      'Bitumens\t964\t9.640 m3\t356.000,00 ISK\t1.178 m',
      'Sylvite',
      'Sylvite\t4.718\t47.180 m3\t1.820.000,50 ISK\t1,5 AU',
    ].join('\n');
    expect(parseSurveyScan(text)).toEqual([
      { ore: 'Bitumens', units: 13812, volume: 138_120, isk: 5_100_000, distanceM: 112_000 },
      { ore: 'Bitumens', units: 964, volume: 9640, isk: 356_000, distanceM: 1178 },
      { ore: 'Sylvite', units: 4718, volume: 47_180, isk: 1_820_000.5, distanceM: 224_396_806_050 },
    ]);
  });

  it('reads a scan pasted from a Swiss client, whose thousands mark is an apostrophe', () => {
    const text = [
      'Zeolites\t11’202\t112’020 m3\t8’370’000.00 ISK\t48 km',
      'Brimful Sylvite',
      "Brimful Sylvite\t2'836\t28'360 m3\t2'760'000.00 ISK\t7'035 m",
    ].join('\n');
    expect(parseSurveyScan(text)).toEqual([
      { ore: 'Zeolites', units: 11_202, volume: 112_020, isk: 8_370_000, distanceM: 48_000 },
      { ore: 'Brimful Sylvite', units: 2836, volume: 28_360, isk: 2_760_000, distanceM: 7035 },
    ]);
    expect(isSurveyScanText(text)).toBe(true);
  });
});
