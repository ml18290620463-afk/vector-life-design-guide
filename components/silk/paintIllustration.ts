import type { Illustration } from './illustrationTransition';
type Point = [number, number];
const { sin, cos, PI, exp } = Math,
  tau = PI * 2;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
// D4 uses seven strands on a 200 × 100 coordinate plane. t runs along a strand and u across the bundle.
function path(i: Illustration, t: number, u: number): Point {
  let a = t * tau;
  if (i === 'review') {
    a = (t - 1) * tau * 2.32 - 0.24 - 0.34 * (1 - u) * t ** 7;
    const r = 6 + 77 * t ** 1.23 - (1 - u) * t * (17 + 9 * sin(a + 0.4)),
      x = r * cos(a),
      y = 0.62 * r * sin(a);
    return [0.94 * x + 0.342 * y - 4, -0.342 * x + 0.94 * y + 3];
  }
  if (i === 'insight') {
    const r = 12 + 60 * u ** 1.31;
    return [
      r * cos(a - 0.24),
      0.55 * r * sin(a - 0.24) + 17 * (1 - u) - 6 - 0.2 * r * cos(a - 0.24),
    ];
  }
  if (i === 'avatar') {
    const x = (54 + 19 * u) * cos(a);
    return [x, (11 + 21 * u) * sin(2 * a) + 10 * cos(a) * (1 - 2 * u)];
  }
  const h = (u - 0.5) * 2;
  if (t <= 0.5) {
    const q = 2 * t,
      r = 1 - q;
    const x =
      r ** 3 * (10 + 3 * h) + 3 * r * r * q * (2 - 32 * h) + 3 * r * q * q * (-141 + 18 * h);
    const y =
      r ** 3 * (-11 + 2 * h) +
      3 * r * r * q * (-92 + 18 * h) +
      3 * r * q * q * (62 - 7 * h) +
      q ** 3 * 11;
    return [x, y];
  }
  const q = 2 * t - 1,
    r = 1 - q;
  const x =
    3 * r * r * q * 36 + 3 * r * q * q * 60 + q ** 3 * (82 - (i === 'direction' ? 8 * u : 0));
  const y =
    11 * r ** 3 +
    3 * r * r * q * -2 +
    3 * r * q * q * (-11 + (i === 'direction' ? 12 : 27) * h) +
    q ** 3 * (-44 + (i === 'direction' ? 35 * u : 0));
  return [x, y];
}
function node(i: Illustration): Point {
  return i === 'review'
    ? path(i, 0.833, 1)
    : i === 'insight'
      ? [0, 11]
      : i === 'avatar'
        ? [0, 0]
        : path(i, i === 'direction' ? 0.5 : 0.891, 0.5);
}

export function paintIllustration(
  ctx: CanvasRenderingContext2D,
  cssWidth: number,
  i: Illustration,
  j: Illustration,
  f: number,
) {
  const w = ctx.canvas.width;
  ctx.clearRect(0, 0, w, w / 2);
  ctx.save();
  ctx.setTransform(w / 200, 0, 0, w / 200, w / 2, w / 4);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const width = (0.15 * 200) / cssWidth;
  const changingPast = (i === 'review' && j === 'insight') || (i === 'insight' && j === 'review');
  const future = (shape: Illustration) => shape === 'direction' || shape === 'progress';
  // Unwind the spiral into rings, then open the rings along the future paths.
  const point = (t: number, u: number): Point => {
    if (i === j) return path(i, t, u);
    if (changingPast) {
      const z = i === 'review' ? f : 1 - f;
      const a = mix((t - 1) * tau * 2.32 - 0.24 - 0.34 * (1 - u) * t ** 7, (t - 1) * tau - 0.24, z);
      const r = mix(
        6 + 77 * t ** 1.23 - (1 - u) * t * (17 + 9 * sin(a + 0.4)),
        12 + 60 * u ** 1.31,
        z,
      );
      const x = r * cos(a),
        y = r * mix(0.62, 0.55, z) * sin(a);
      return [
        mix(0.94 * x + 0.342 * y - 4, x, z),
        mix(-0.342 * x + 0.94 * y + 3, y + 17 * (1 - u) - 6 - 0.2 * r * cos(a), z),
      ];
    }
    if ((i === 'insight' && future(j)) || (j === 'insight' && future(i))) {
      let z = i === 'insight' ? f : 1 - f;
      const k = i === 'insight' ? j : i,
        r = 12 + 60 * u ** 1.31;
      const a = 1.5 * PI - t * tau + Math.max(0, t - 0.5) * tau * 0.85 * z;
      const A = [r * cos(a), r * 0.55 * sin(a) + 17 * (1 - u) - 6 - 0.2 * r * cos(a)],
        B = path(k, t, u);
      z += z * (1 - z) * 0.28 * (0.5 - u);
      return [mix(A[0], B[0], z), mix(A[1], B[1], z)];
    }
    const A = path(i, t, u),
      B = path(j, t, u);
    return [mix(A[0], B[0], f), mix(A[1], B[1], f)];
  };
  const a = node(i),
    b = node(j);
  let p: Point = [mix(a[0], b[0], f), mix(a[1], b[1], f)];
  if (future(i) && future(j))
    p = point(mix(i === 'direction' ? 0.5 : 0.891, j === 'direction' ? 0.5 : 0.891, f), 0.5);
  if (changingPast) {
    const z = i === 'review' ? f : 1 - f;
    p = point(0.833, 1 - z);
    p[0] *= 1 - z ** 4;
    p[1] = mix(p[1], 11, z ** 4);
  }
  const strands = [];
  for (const m of [0, 1, 2, 4, 5, 6, 3]) {
    const u = m / 6;
    const emph = (k: Illustration) =>
      k === 'review'
        ? u ** 3
        : k === 'insight'
          ? (1 - u) ** 2
          : k === 'avatar'
            ? u ** 2
            : m === 3
              ? 1
              : 0.135 + 0.25 * u;
    const weight = mix(emph(i), emph(j), f);

    const grad = ctx.createLinearGradient(-82, 0, 82, 0);
    function opacity(k: Illustration, x: number) {
      const base = 0.32 + 0.58 * emph(k);
      if (future(k)) {
        const head = (p[0] + 82) / 164;
        const left = (0.28 + 0.6 * u ** 2) * (0.7 + 0.3 * x) * (k === 'progress' ? 0.83 : 1);
        const right =
          base *
          (0.66 + 0.34 / (1 + exp(50 * (x - head - 0.01)))) *
          (0.74 + 0.26 * sin(PI * x) ** 0.48);
        return mix(left, right, 1 / (1 + exp(-45 * (x - 0.52))));
      }
      return base * (0.61 + 0.39 * sin(PI * x) ** 0.9);
    }
    for (let n = 0; n <= 48; n++) {
      const x = n / 48;
      const glint = (0.5 + 0.5 * cos(PI * (4.8 * x + 0.56 * u - 0.75))) ** 4;
      const shine = 0.21 * (1 - weight) + (0.77 + 0.01 * (1 - weight)) * glint;
      const alpha = Math.min(1, 0.42 + mix(opacity(i, x), opacity(j, x), f) ** 0.78);
      const color = [mix(58, 179, shine), mix(126, 205, shine), mix(195, 235, shine)].map(
        Math.round,
      );
      grad.addColorStop(x, 'rgba(' + color.join(',') + ',' + alpha + ')');
    }

    const curve = new Path2D();
    for (let sample = 0; sample <= 480; sample++) curve.lineTo(...point(sample / 480, u));
    strands.push({ curve, grad, weight });
  }
  // Draw the three soft-light passes underneath the hairlines.
  for (const [size, alpha] of [
    [5, 0.018],
    [3, 0.04],
    [1.7, 0.12],
  ]) {
    ctx.lineWidth = size * width * 0.94;
    for (const { curve, weight } of strands) {
      ctx.strokeStyle = 'rgba(92,158,222,' + alpha * 0.88 * (0.74 + 0.26 * weight) + ')';
      ctx.stroke(curve);
    }
  }
  ctx.lineWidth = width;
  for (const { curve, grad } of strands) {
    ctx.strokeStyle = grad;
    ctx.stroke(curve);
  }
  const g = ctx.createRadialGradient(...p, 0, ...p, 8);
  g.addColorStop(0, '#79b9ef88');
  g.addColorStop(1, '#79b9ef00');
  ctx.fillStyle = g;
  ctx.fillRect(p[0] - 8, p[1] - 8, 16, 16);
  ctx.beginPath();
  ctx.arc(...p, 2.57, 0, tau);
  const metal = ctx.createRadialGradient(p[0] - 0.86, p[1] - 1.1, 0, p[0], p[1], 2.62);
  metal.addColorStop(0, '#ffffff');
  metal.addColorStop(0.48, '#bdddf5');
  metal.addColorStop(1, '#659bce');
  ctx.fillStyle = metal;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.25;
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = 'white';
  ctx.beginPath();
  ctx.arc(...p, 1.45, 0, tau);
  ctx.fill();
  ctx.restore();
}
