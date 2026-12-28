import { indexMesh } from "./geometry.js";
import Fig from "./figures.js";
import assert from "node:assert/strict";
let before = 0,
  after = 0;
for (const id of Fig.ids) {
  const { data } = Fig.mesh(id, Fig[id].v0 || 0);
  const { vertices, indices } = indexMesh(data);
  before += data.byteLength;
  after += vertices.byteLength + indices.byteLength;
  assert.equal(indices.length * 9, data.length);
  for (let i = 0; i < indices.length; i++) {
    for (let j = 0; j < 9; j++)
      if (data[i * 9 + j] !== vertices[indices[i] * 9 + j]) assert.fail(id);
  }
}
assert(after < before);
console.log({ before, after });

import { contactWeight } from "./materials.js";
assert.equal(contactWeight(-2, 1), 0);
assert.equal(contactWeight(2, 1), 0);
assert(contactWeight(-0.9, 1) < contactWeight(0, 1));
assert(contactWeight(0, 1) > 0);
