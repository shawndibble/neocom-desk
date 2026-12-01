import { lerpColor } from '@/engine/securityStatus';
import { ALLIANCES } from './starMapFixtures';

const ALLIANCE_COLORS = [
  '#57c7f4',
  '#f5b94a',
  '#5fd584',
  '#d8beff',
  '#ff7369',
  '#7e9cfd',
  '#e8a13d',
  '#4fd1c5',
  '#f28fb0',
  '#c3e86b',
  '#a3adb8',
  '#b98bff',
];
const FW_COLORS = ['#57c7f4', '#5fd584', '#f5b94a', '#ff7369'];
const FAINT = { r: 0x3a, g: 0x46, b: 0x56 };
export const ACCENT_RGB = { r: 0x57, g: 0xc7, b: 0xf4 };
export const WARNING_RGB = { r: 0xf5, g: 0xb9, b: 0x4a };

export function allianceColor(name: string): string {
  return ALLIANCE_COLORS[ALLIANCES.indexOf(name) % ALLIANCE_COLORS.length];
}
export const fwColor = (faction: number): string => FW_COLORS[faction];

export function rampColor(value: number, max: number, to: typeof ACCENT_RGB): string {
  return lerpColor(FAINT, to, Math.min(1, Math.sqrt(value / max)));
}
