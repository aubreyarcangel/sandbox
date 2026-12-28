// Collision and ray picking still consume triangle lists. Upload the shared
// vertices only once, preserving separate normals and colors at hard edges.
export function indexMesh(data) {
  const count = data.length / 9;
  const bits = new Uint32Array(data.buffer, data.byteOffset, data.length);
  const mask = 2 ** Math.ceil(Math.log2(count * 2)) - 1;
  const table = new Uint32Array(mask + 1);
  const vertices = new Float32Array(data.length);
  const indices =
    count < 65535 ? new Uint16Array(count) : new Uint32Array(count);
  let n = 0;
  for (let i = 0; i < count; i++) {
    const start = i * 9;
    let hash = 2166136261;
    for (let j = 0; j < 9; j++)
      hash = Math.imul(hash ^ bits[start + j], 16777619);
    let slot = (hash ^ (hash >>> 16)) & mask;
    while (table[slot]) {
      const candidate = (table[slot] - 1) * 9;
      let j = 0;
      while (j < 9 && vertices[candidate + j] === data[start + j]) j++;
      if (j === 9) break;
      slot = (slot + 1) & mask;
    }
    if (!table[slot]) {
      for (let j = 0; j < 9; j++) vertices[9 * n + j] = data[start + j];
      table[slot] = ++n;
    }
    indices[i] = table[slot] - 1;
  }
  return { vertices: vertices.subarray(0, n * 9), indices };
}
