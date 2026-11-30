import { rootFontScale } from './fontScale';

const LABEL_PAD_PX = 4;
const DEFAULT_CHAR_PX = 6.2;
const CHAR_CLASSES: readonly { test: RegExp; px: number }[] = [
  { test: /[.,:;'!| ]/, px: 3.2 },
  { test: /[0-9]/, px: 6.6 },
  { test: /[A-Z-]/, px: 7.6 },
];

const charPx = (char: string): number =>
  CHAR_CLASSES.find((c) => c.test.test(char))?.px ?? DEFAULT_CHAR_PX;

export function chartLabelWidthPx(text: string, scale: number = rootFontScale()): number {
  return [...text].reduce((sum, char) => sum + charPx(char), LABEL_PAD_PX) * scale;
}

const XS_OVER_LABEL = 12 / 11;

export const xsLabelWidthPx = (text: string): number =>
  Math.ceil(chartLabelWidthPx(text) * XS_OVER_LABEL);

export const chartLabelFits = (text: string, slotPx: number): boolean =>
  slotPx <= 0 || chartLabelWidthPx(text) <= slotPx;
