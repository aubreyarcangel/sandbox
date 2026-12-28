import { test } from "node:test";
import assert from "node:assert/strict";
import Fig from "./figures.js";

test("All shelf models have finite geometry", () => {
  for (const id of Fig.ids) {
    const mesh = Fig.mesh(id, Fig[id].v0 ?? 0);
    assert(mesh.data.length > 0 && mesh.data.every(Number.isFinite), id);
  }
});

test("Opening the editor preserves the model and complexion changes only affect colors", () => {
  for (const id of Fig.ids.filter((key) => Fig[key].person)) {
    const model = Fig[id];
    const original = Fig.mesh(id, model.v0);
    const appearance = model.look(model.v0);
    assert.deepEqual(Fig.mesh(id, appearance).data, original.data, id);
    for (const skin of Fig.skinTones.keys()) {
      const changed = Fig.mesh(id, { ...appearance, skin });
      assert.equal(original.data.length, changed.data.length, id);
      let changedColors = false;
      for (let i = 0; i < original.data.length; i++) {
        if (i % 9 < 6) assert.equal(changed.data[i], original.data[i], id);
        else if (original.data[i] !== changed.data[i]) changedColors = true;
      }
      assert.equal(changedColors, skin !== model.v0, id);
    }
  }
});

test("Wheelchair user clothing can change independently of skin tone", () => {
  const model = Fig.chair;
  assert(model.canDress);
  const original = model.look(model.v0);
  const changed = { ...original, dress: true };
  const data = Fig.mesh("chair", changed).data;
  assert(data.every(Number.isFinite));
  assert(data.length > Fig.mesh("chair", original).data.length);
  assert.equal(changed.skin, original.skin);
});
