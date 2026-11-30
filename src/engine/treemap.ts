export interface TreemapItem {
  key: string;
  value: number;
}

export interface TreemapBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TreemapRect extends TreemapBox {
  key: string;
}

interface Sized {
  key: string;
  area: number;
}

function worstAspect(areas: number[], side: number): number {
  const sum = areas.reduce((total, a) => total + a, 0);
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  const sideSq = side * side;
  const sumSq = sum * sum;
  return Math.max((sideSq * max) / sumSq, sumSq / (sideSq * min));
}

function placeRow(row: Sized[], box: TreemapBox, out: TreemapRect[], last: boolean): TreemapBox {
  const sum = row.reduce((total, item) => total + item.area, 0);
  const horizontal = box.w >= box.h;
  const side = horizontal ? box.h : box.w;
  const thickness = last ? (horizontal ? box.w : box.h) : sum / side;
  let offset = 0;
  row.forEach((item, i) => {
    const length = i === row.length - 1 ? side - offset : item.area / thickness;
    out.push(
      horizontal
        ? { key: item.key, x: box.x, y: box.y + offset, w: thickness, h: length }
        : { key: item.key, x: box.x + offset, y: box.y, w: length, h: thickness }
    );
    offset += length;
  });
  return horizontal
    ? { x: box.x + thickness, y: box.y, w: box.w - thickness, h: box.h }
    : { x: box.x, y: box.y + thickness, w: box.w, h: box.h - thickness };
}

export function squarify(items: TreemapItem[], box: TreemapBox): TreemapRect[] {
  const positive = items.filter((item) => item.value > 0).sort((a, b) => b.value - a.value);
  const total = positive.reduce((sum, item) => sum + item.value, 0);
  if (total <= 0 || box.w <= 0 || box.h <= 0) return [];
  const scale = (box.w * box.h) / total;
  const sized = positive.map((item) => ({ key: item.key, area: item.value * scale }));
  const out: TreemapRect[] = [];
  let rest = box;
  let row: Sized[] = [];
  sized.forEach((item, i) => {
    const side = Math.min(rest.w, rest.h);
    const areas = row.map((r) => r.area);
    if (row.length > 0 && worstAspect([...areas, item.area], side) > worstAspect(areas, side)) {
      rest = placeRow(row, rest, out, false);
      row = [];
    }
    row.push(item);
    if (i === sized.length - 1) placeRow(row, rest, out, true);
  });
  return out;
}
