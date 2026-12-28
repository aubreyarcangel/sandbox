// One seamless tile supplies grain, mineral flecks and surface-normal variation.
// Mipmaps keep the fine pattern stable as the view tilts and zooms.
export function contactWeight(offset, height) {
  const exposed = Math.max(
    0,
    Math.min(1, (offset + height) / Math.max(0.01, height * 0.35)),
  );
  return 135 * exposed * Math.max(0, 1 - Math.max(0, offset) / 1.6);
}

export function installMaterials(gl) {
  function bind(unit) {
    gl.activeTexture(unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  }
  bind(gl.TEXTURE2);
  const size = 256;
  const tile = new Uint8Array(size * size * 4);
  let seed = 18521;
  for (let i = 0; i < tile.length; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    tile[i] = seed >>> 24;
  }
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    size,
    size,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    tile,
  );
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR,
  );

  // Bake soft contact shading into a small single-channel map. Moving the
  // camera can reuse it, and the fragment cost is independent of figure count.
  bind(gl.TEXTURE3);
  const w = 240,
    h = 160,
    pixels = new Uint8Array(w * h);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.R8,
    w,
    h,
    0,
    gl.RED,
    gl.UNSIGNED_BYTE,
    null,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.activeTexture(gl.TEXTURE0);
  return (figures, base, sand) => {
    pixels.fill(0);
    for (const f of figures) {
      const b = base(f);
      const weight = contactWeight(f.y - sand.at(f.x, f.z), b.h);
      if (!weight) continue;
      const x = (f.x + (b.x0 + b.x1) * 0.5) * 8 + w / 2 - 0.5;
      const z = (f.z + (b.z0 + b.z1) * 0.5) * 8 + h / 2 - 0.5;
      const rx = 4 + (b.x1 - b.x0) * 5,
        rz = 4 + (b.z1 - b.z0) * 5;
      for (
        let j = Math.max(0, Math.ceil(z - rz));
        j <= Math.min(h - 1, z + rz);
        j++
      ) {
        const row = 1 - ((j - z) / rz) ** 2;
        for (
          let i = Math.max(0, Math.ceil(x - rx));
          i <= Math.min(w - 1, x + rx);
          i++
        ) {
          const k = row - ((i - x) / rx) ** 2;
          if (k > 0)
            pixels[j * w + i] = Math.min(
              163,
              pixels[j * w + i] + weight * k * k * k,
            );
        }
      }
    }
    gl.activeTexture(gl.TEXTURE3);
    gl.texSubImage2D(
      gl.TEXTURE_2D,
      0,
      0,
      0,
      w,
      h,
      gl.RED,
      gl.UNSIGNED_BYTE,
      pixels,
    );
    gl.activeTexture(gl.TEXTURE0);
  };
}

// Sweep a rounded cross section around a mitred hardwood frame.
export function frameMesh(w, d, top) {
  const points = [
    [0, -0.6, -1, 0],
    [0, top - 0.13, -1, 0],
    [0.035, top - 0.04, -0.7, 0.7],
    [0.115, top, 0, 1],
    [0.85, top, 0, 1],
    [0.96, top - 0.045, 0.71, 0.71],
    [1, top - 0.145, 1, 0],
    [1, -0.34, 1, 0],
    [0.94, -0.5, 0.8, -0.6],
    [0.8, -0.6, 0, -1],
  ];
  const mesh = [];
  for (let side = 0; side < 4; side++) {
    const nx = [0, 1, 0, -1][side],
      nz = [1, 0, -1, 0][side];
    const vertex = ([r, y, h, v], end) => {
      const x = (nx + nz * end) * (w / 2 + 0.12 + r);
      const z = (nz - nx * end) * (d / 2 + 0.12 + r);
      mesh.push(x, y, z, nx * h, v, nz * h, 0.53, 0.263, 0.104);
    };
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1],
        b = points[i];
      vertex(a, -1);
      vertex(b, -1);
      vertex(b, 1);
      vertex(a, -1);
      vertex(b, 1);
      vertex(a, 1);
    }
  }
  return mesh;
}
