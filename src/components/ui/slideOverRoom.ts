export const SLIDE_OVER_ROOM = {
  from115rem: 'min-[115rem]:[body:has([data-slide-over=right])_&]:pr-[26rem]',
} as const;

const PANEL_REM = 26;
const MIN_VIEWPORT_REM = 80;

export function slideOverOverlapPx(contentRight: number, viewportWidth: number, remPx: number) {
  if (viewportWidth < MIN_VIEWPORT_REM * remPx) return 0;
  return Math.max(0, Math.ceil(contentRight - (viewportWidth - PANEL_REM * remPx)));
}
