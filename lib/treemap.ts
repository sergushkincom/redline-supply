export interface TreemapItem {
  id: string;
  value: number;
}

export interface TreemapRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Squarified treemap (Bruls, Huizing, van Wijk). Larger values stay closer to square,
// which is what a supplier mosaic needs when one supplier holds a third of the articles.
export function squarify(items: TreemapItem[], width: number, height: number, gap = 0): TreemapRect[] {
  const usable = items.filter((item) => item.value > 0);
  if (usable.length === 0 || width <= 0 || height <= 0) return [];

  const sorted = [...usable].sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
  const total = sorted.reduce((sum, item) => sum + item.value, 0);
  const scale = (width * height) / total;
  const nodes = sorted.map((item) => ({ id: item.id, area: item.value * scale }));
  const placed: TreemapRect[] = [];
  layout(nodes, { x: 0, y: 0, w: width, h: height }, placed);

  if (gap <= 0) return placed;
  const inset = gap / 2;
  return placed.map((rect) => {
    const w = Math.max(1, rect.w - gap);
    const h = Math.max(1, rect.h - gap);
    return { id: rect.id, x: rect.x + inset, y: rect.y + inset, w, h };
  });
}

function layout(nodes: { id: string; area: number }[], box: Box, out: TreemapRect[]) {
  if (nodes.length === 0 || box.w <= 0 || box.h <= 0) return;
  if (nodes.length === 1) {
    out.push({ id: nodes[0].id, x: box.x, y: box.y, w: box.w, h: box.h });
    return;
  }

  const short = Math.min(box.w, box.h);
  const row: { id: string; area: number }[] = [];
  let index = 0;
  while (index < nodes.length) {
    const next = nodes[index];
    if (row.length === 0 || worst(row, short) >= worst([...row, next], short)) {
      row.push(next);
      index += 1;
    } else {
      break;
    }
  }

  const rowArea = row.reduce((sum, item) => sum + item.area, 0);
  const rest = nodes.slice(row.length);
  if (box.w >= box.h) {
    const rowWidth = rowArea / box.h;
    let y = box.y;
    for (const item of row) {
      const h = item.area / rowWidth;
      out.push({ id: item.id, x: box.x, y, w: rowWidth, h });
      y += h;
    }
    layout(rest, { x: box.x + rowWidth, y: box.y, w: box.w - rowWidth, h: box.h }, out);
  } else {
    const rowHeight = rowArea / box.w;
    let x = box.x;
    for (const item of row) {
      const w = item.area / rowHeight;
      out.push({ id: item.id, x, y: box.y, w, h: rowHeight });
      x += w;
    }
    layout(rest, { x: box.x, y: box.y + rowHeight, w: box.w, h: box.h - rowHeight }, out);
  }
}

function worst(row: { area: number }[], short: number): number {
  const sum = row.reduce((total, item) => total + item.area, 0);
  if (sum <= 0 || short <= 0) return Number.POSITIVE_INFINITY;
  let max = 0;
  let min = Number.POSITIVE_INFINITY;
  for (const item of row) {
    if (item.area > max) max = item.area;
    if (item.area < min) min = item.area;
  }
  const side = short * short;
  const square = sum * sum;
  return Math.max((side * max) / square, square / (side * min));
}
