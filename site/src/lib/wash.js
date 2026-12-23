// A seamless tile of uneven watercolour pigment: white where the wash is thin,
// violet-grey where it pooled. Drawn once and shared by every cartoon.
let url;
export function washTile(N = 256) {
  if (url) return url;
  const c = Object.assign(document.createElement('canvas'), { width: N, height: N });
  const ctx = c.getContext('2d'), im = ctx.createImageData(N, N);
  const rnd = (x, y, s) => { const v = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return v - Math.floor(v); };
  const ease = (t) => t * t * (3 - 2 * t);
  const noise = (x, y, n) => {                    // value noise on an n x n grid that wraps
    const u = (x / N) * n, v = (y / N) * n, i = Math.floor(u), j = Math.floor(v), a = ease(u - i), b = ease(v - j);
    const g = (p, q) => rnd(p % n, q % n, n);
    return (g(i, j) * (1 - a) + g(i + 1, j) * a) * (1 - b) + (g(i, j + 1) * (1 - a) + g(i + 1, j + 1) * a) * b;
  };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const blot = 0.55 * noise(x, y, 5) + 0.3 * noise(x, y, 11) + 0.15 * noise(x, y, 23) - 0.5;
    const t = blot + 0.10 * (rnd(x, y, 1) - 0.5);          // paper grain
    im.data.set(t > 0 ? [255, 251, 242, 255 * Math.min(0.36, t * 1.1)] : [70, 52, 92, 255 * Math.min(0.3, -t * 0.75)], 4 * (y * N + x));
  }
  ctx.putImageData(im, 0, 0);
  return (url = c.toDataURL());
}
