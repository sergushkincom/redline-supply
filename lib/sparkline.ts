interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface Point {
  x: number;
  y: number;
}

const round = (value: number) => Math.round(value * 1000) / 1000;

/** Top of the scale: four equal steps up from zero, each a multiple of 5 in its second digit. */
function scaleTop(max: number): number {
  const step = max / 4;
  const unit = 10 ** (Math.floor(Math.log10(step)) + 1);
  return 4 * Math.ceil(round(step / unit / 0.05)) * 0.05 * unit;
}

/** The slope at a point. It never overshoots, so the line shows no peak the numbers do not have. */
function slope(before: Point, at: Point, after: Point): number {
  const widthIn = at.x - before.x;
  const widthOut = after.x - at.x;
  const rise = (at.y - before.y) / widthIn;
  const fall = (after.y - at.y) / widthOut;
  const mean = (rise * widthOut + fall * widthIn) / (widthIn + widthOut);
  return (Math.sign(rise) + Math.sign(fall)) * Math.min(Math.abs(rise), Math.abs(fall), 0.5 * Math.abs(mean)) || 0;
}

/** A smooth line through every value, on a scale that starts at zero. */
export function sparklinePath(values: readonly number[], box: Box): string {
  if (values.length === 0) return '';
  const top = scaleTop(Math.max(...values, 1));
  const gap = values.length > 1 ? (box.right - box.left) / (values.length - 1) : 0;
  const points = values.map((value, index) => ({
    x: box.left + index * gap,
    y: box.bottom - (Math.max(value, 0) / top) * (box.bottom - box.top),
  }));
  const last = points.length - 1;
  const start = `M${round(points[0].x)},${round(points[0].y)}`;
  if (last === 0) return start;
  if (last === 1) return `${start}L${round(points[1].x)},${round(points[1].y)}`;

  const slopes = points.map((point, index) => (index === 0 || index === last ? 0 : slope(points[index - 1], point, points[index + 1])));
  const edge = (from: number, to: number, inner: number) => (3 * (points[to].y - points[from].y)) / (points[to].x - points[from].x) / 2 - inner / 2;
  slopes[0] = edge(0, 1, slopes[1]);
  slopes[last] = edge(last - 1, last, slopes[last - 1]);

  return points.slice(1).reduce((path, point, index) => {
    const from = points[index];
    const third = (point.x - from.x) / 3;
    const first = `${round(from.x + third)},${round(from.y + third * slopes[index])}`;
    const second = `${round(point.x - third)},${round(point.y - third * slopes[index + 1])}`;
    return `${path}C${first},${second},${round(point.x)},${round(point.y)}`;
  }, start);
}
