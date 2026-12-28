export const W = 1200,
  H = 900;
export const colors = [
  [231, 201, 155],
  [195, 149, 109],
  [240, 226, 201],
];
export const surface = document.createElement("canvas");
surface.width = W;
surface.height = H;
const ctx = surface.getContext("2d"),
  img = ctx.createImageData(W, H);
const grain = new Float32Array(W * H);
export const height = new Float32Array(W * H);
for (let i = 0; i < grain.length; i++) {
  const x = i % W,
    y = Math.floor(i / W);
  const wave =
    y + 48 * Math.sin(x / 170 + y / 130) + 10 * Math.sin(x / 78 + y / 77);
  grain[i] =
    (Math.random() + Math.random() - 1) * 34 +
    (Math.random() < 0.025 ? -Math.random() * 62 : 0) +
    3 * Math.sin(wave / 30) +
    2 * Math.sin(wave / 9) +
    3 * Math.cos(x / 70 + y / 100) +
    3 * Math.sin(wave / 67);
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function shade(tone, x0 = 0, y0 = 0, x1 = W, y1 = H) {
  const color = colors[tone];
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      const i = x + y * W,
        h = height[i],
        d = img.data;
      const slope =
        (height[i - 1] ?? h) -
        (height[i + 1] ?? h) +
        1.4 * ((height[i - W] ?? h) - (height[i + W] ?? h));
      let light = grain[i] + clamp(slope * 15, -69, 36) + h * 0.85;
      if (h <= -24) {
        light =
          grain[i] * 0.19 +
          4 * Math.sin(x / 5 + Math.sin(y / 4) + y * 0.53) +
          Math.max(0, 20 + (h + 24) * 3) +
          clamp(slope * 3, -22, 16);
        d[i * 4] = 86 + light;
        d[i * 4 + 1] = 165 + light;
        d[i * 4 + 2] = 179 + light;
      } else for (let k = 0; k < 3; k++) d[i * 4 + k] = color[k] + light;
      d[i * 4 + 3] = 255;
    }
  ctx.putImageData(img, 0, 0, x0, y0, x1 - x0, y1 - y0);
}
export function stroke(a, b, tool, r, tone) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / (r * 0.13)));
  for (let j = 1; j <= steps; j++) {
    const cx = a.x + (dx * j) / steps,
      cy = a.y + (dy * j) / steps;
    for (let y = Math.max(0, Math.floor(cy - r)); y < Math.min(H, cy + r); y++)
      for (
        let x = Math.max(0, Math.floor(cx - r));
        x < Math.min(W, cx + r);
        x++
      ) {
        const X = x - cx,
          Y = y - cy,
          t = (X * X + Y * Y) / (r * r);
        if (t >= 1) continue;
        const i = y * W + x,
          f = (1 - t) ** 2;
        let h = height[i];
        if (tool === "Smooth") h *= 1 - Math.min(1, f * 0.75);
        if (tool === "Build") h += f * 2.7;
        if (tool === "Dig")
          h +=
            t < 0.48
              ? -3.8 * (1 - t / 0.48) ** 2
              : 0.6 * Math.sin((t - 0.48) * 6);
        if (tool === "Water")
          h = Math.min(h, -38 * Math.min(1, (1 - t) * 1.75));
        if (tool === "Rake") {
          const distance = (X * dy - Y * dx) / (Math.hypot(dx, dy) || 1);
          if (dx || dy) h += f * 1.55 * Math.cos((19 * distance) / r);
        }
        height[i] = clamp(h, -38, 42);
      }
  }
  const bounds = (p, q, max) => [
    Math.max(0, Math.floor(Math.min(p, q) - r - 2)),
    Math.min(max, Math.ceil(Math.max(p, q) + r + 2)),
  ];
  const [l, u] = bounds(a.x, b.x, W),
    [t, v] = bounds(a.y, b.y, H);
  shade(tone, l, t, u, v);
}
