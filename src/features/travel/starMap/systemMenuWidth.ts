export const SYSTEM_MENU_PX = 240;

export function menuAnchorX(clientX: number, viewportWidth: number, padding: number): number {
  const room = SYSTEM_MENU_PX + padding;
  const fits = clientX + room <= viewportWidth || clientX - room >= 0;
  return fits ? clientX : Math.max(padding, viewportWidth - room);
}
