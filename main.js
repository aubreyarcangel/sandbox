import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/lora/latin-600.css";
import "./style.css";
import {
  createElement,
  Hand,
  Shovel,
  Mountain,
  Brush,
  Droplets,
  AlignJustify,
  Undo2,
  Redo2,
  Trash2,
  Camera,
  Maximize,
  Search,
  Minus,
  Plus,
  FlipHorizontal,
  RotateCw,
  Copy,
  X,
} from "lucide";
import { W, H, height, colors, shade, stroke, surface } from "./sand";
const $ = (s) => document.querySelector(s),
  tray = $("#tray"),
  ctx = tray.getContext("2d"),
  edit = $("#edit"),
  range = $("input"),
  grid = $("#grid"),
  query = $("#query"),
  category = $("select");
function icon(el, img, size = 20) {
  el.prepend(
    createElement(img, { width: size, height: size, "stroke-width": 1.8 }),
  );
}
function button(parent, name, fn, img, label = false) {
  const el = document.createElement("button");
  el.title = name;
  el.setAttribute("aria-label", name);
  el.onclick = fn;
  if (label) el.textContent = name;
  if (img) icon(el, img, label ? 24 : 20);
  parent.append(el);
  return el;
}
for (const [id, img] of Object.entries({
  undo: Undo2,
  redo: Redo2,
  clear: Trash2,
  save: Camera,
  focus: Maximize,
  search: Search,
}))
  icon($("#" + id), img);
let tool = "Dig",
  tone = 0,
  objects = [],
  selected = null,
  pending = null,
  gesture = null;
const past = [],
  future = [],
  sprites = [];
const names =
  "Oak Pine Rocks Flowers Palm Fox Bear Rabbit Horse Wolf Cottage Castle Bridge Fence Lighthouse Woman Man Girl Boy Elder Dragon Heart Sailboat Treasure Angel".split(
    " ",
  );
const categories = ["Nature", "Animals", "Structures", "People", "Other"];
function render() {
  ctx.drawImage(surface, 0, 0);
  const ratio = tray.clientWidth / tray.clientHeight;
  for (const o of objects) {
    ctx.save();
    ctx.translate(o.x, o.y);
    ctx.scale(W / H / ratio, 1);
    ctx.rotate(o.angle);
    ctx.scale(o.flip, 1);
    const s = o.size;
    ctx.save();
    ctx.translate(s * 0.025, s * (o.id === 13 ? 0.28 : 0.415));
    ctx.scale(s * 0.47, s * 0.095);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shadow.addColorStop(0, "#33190991");
    shadow.addColorStop(1, "#33190900");
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.drawImage(sprites[o.id], -s / 2, -s / 2, s, s);
    if (o === selected) {
      ctx.strokeStyle = "#265644";
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.strokeRect(-s / 2, -s / 2, s, s);
    }
    ctx.restore();
  }
  edit.hidden = !selected;
  $("#undo").disabled = !past.length;
  $("#redo").disabled = !future.length;
}
function snapshot() {
  return {
    objects: objects.map((o) => ({ ...o })),
    tone,
    height: height.slice(),
  };
}
function remember() {
  past.push(snapshot());
  if (past.length > 12) past.shift();
  future.length = 0;
}
function restore(from, to) {
  if (!from.length) return;
  to.push(snapshot());
  const state = from.pop();
  objects = state.objects;
  tone = state.tone;
  height.set(state.height);
  shade(tone);
  choose(tool);
}
function choose(name, id = null) {
  tool = name;
  pending = id;
  selected = null;
  document
    .querySelectorAll("nav button")
    .forEach((el) => el.classList.toggle("active", el.title === name));
  grid
    .querySelectorAll("button")
    .forEach((el) => el.classList.toggle("active", el.title === names[id]));
  document
    .querySelectorAll("#tones button")
    .forEach((el, i) => el.classList.toggle("active", i === tone));
  tray.style.cursor = name === "Move" && id === null ? "grab" : "crosshair";
  render();
}
for (const [name, img] of Object.entries({
  Move: Hand,
  Dig: Shovel,
  Build: Mountain,
  Rake: AlignJustify,
  Smooth: Brush,
  Water: Droplets,
}))
  button($("nav"), name, () => choose(name), img, true);
colors.forEach(
  (color, i) =>
    (button($("#tones"), ["Golden sand", "Earth sand", "Pale sand"][i], () => {
      remember();
      tone = i;
      shade(i);
      choose(tool);
    }).style.background = "rgb(" + color + ")"),
);
range.oninput = () => {
  $("b").style.width = $("b").style.height = 6 + range.value * 0.13 + "px";
};
range.oninput();
$("#undo").onclick = () => restore(past, future);
$("#redo").onclick = () => restore(future, past);
$("#focus").onclick = () => {
  document.body.classList.toggle("focused");
  render();
};
$("#save").onclick = () => {
  selected = null;
  render();
  const link = document.createElement("a");
  link.download = "sandscape.png";
  const photo = document.createElement("canvas");
  photo.width = W;
  photo.height = Math.round((W * tray.clientHeight) / tray.clientWidth);
  photo.getContext("2d").drawImage(tray, 0, 0, W, photo.height);
  link.href = photo.toDataURL();
  link.click();
};
$("#clear").onclick = () => {
  if (!confirm("Clear the tray and undo history? This cannot be undone."))
    return;
  height.fill(0);
  objects = [];
  past.length = future.length = 0;
  shade(tone);
  choose("Dig");
};
function add(id, x, y) {
  const o = {
    id,
    x,
    y,
    size: [161, 119, 165, 132, 130][Math.floor(id / 5)],
    angle: 0,
    flip: 1,
  };
  objects.push(o);
  return o;
}
for (const [name, img, change] of [
  ["Smaller", Minus, (o) => (o.size = Math.max(42, o.size - 22))],
  ["Larger", Plus, (o) => (o.size = Math.min(400, o.size + 22))],
  ["Flip", FlipHorizontal, (o) => (o.flip *= -1)],
  ["Rotate", RotateCw, (o) => (o.angle += Math.PI / 8)],
  [
    "Duplicate",
    Copy,
    (o) => {
      selected = { ...o, x: (o.x + 75) % W };
      objects.push(selected);
    },
  ],
  [
    "Remove",
    Trash2,
    (o) => {
      objects.splice(objects.indexOf(o), 1);
      selected = null;
    },
  ],
  ["Done", X, () => (selected = null)],
])
  button(
    edit,
    name,
    () => {
      if (name !== "Done") remember();
      change(selected);
      render();
    },
    img,
  );
function point(e) {
  const r = tray.getBoundingClientRect();
  return {
    x: ((e.clientX - r.left) * W) / r.width,
    y: ((e.clientY - r.top) * H) / r.height,
  };
}
function inside(p) {
  return p.x >= 0 && p.x < W && p.y >= 0 && p.y < H;
}
function paint(a, b) {
  stroke(a, b, tool, +range.value, tone);
  render();
}
tray.onpointerdown = (e) => {
  if (gesture || e.button !== 0) return;
  tray.setPointerCapture(e.pointerId);
  const p = point(e);
  gesture = { id: e.pointerId, p };
  if (pending !== null) {
    remember();
    const o = add(pending, p.x, p.y);
    choose("Move");
    selected = o;
    gesture.saved = true;
  } else if (tool === "Move") {
    selected = objects
      .slice()
      .reverse()
      .find(
        (o) =>
          Math.abs(o.x - p.x) <
            (((o.size * 0.5 * W) / H) * tray.clientHeight) / tray.clientWidth &&
          Math.abs(o.y - p.y) < o.size * 0.5,
      );
  } else {
    remember();
    paint(p, p);
  }
  render();
};
tray.onpointermove = (e) => {
  if (!gesture || gesture.id !== e.pointerId) return;
  const p = point(e),
    a = gesture.p;
  if (!inside(p)) return;
  if (tool !== "Move") paint(a, p);
  else if (selected) {
    if (!gesture.saved) {
      remember();
      gesture.saved = true;
    }
    selected.x = Math.min(W, Math.max(0, selected.x + p.x - a.x));
    selected.y = Math.min(H, Math.max(0, selected.y + p.y - a.y));
    render();
  }
  gesture.p = p;
};
tray.onlostpointercapture = () => (gesture = null);
function shelf() {
  grid.replaceChildren();
  names.forEach((name, id) => {
    if (
      !name.toLowerCase().includes(query.value.trim().toLowerCase()) ||
      (category.selectedIndex &&
        category.selectedIndex !== 1 + Math.floor(id / 5))
    )
      return;
    const el = button(
      grid,
      name,
      () => choose("Move", pending === id ? null : id),
      null,
      true,
    );
    const img = new Image();
    img.alt = "";
    img.src = sprites[id].toDataURL();
    el.prepend(img);
    let start,
      preview = false;
    el.onpointerdown = (e) => {
      start = point(e);
      el.setPointerCapture(e.pointerId);
    };

    el.onpointermove = (e) => {
      if (preview) {
        render();
        preview = false;
      }
      if (start && inside(point(e))) {
        preview = true;
        selected = null;
        render();
        const p = point(e);
        ctx.drawImage(sprites[id], p.x - 65, p.y - 65, 130, 130);
      }
    };
    el.onpointerup = (e) => {
      const p = point(e);
      if (start && inside(p)) {
        remember();
        const o = add(id, p.x, p.y);
        choose("Move");
        selected = o;
        render();
        const click = el.onclick;
        el.onclick = null;
        setTimeout(() => (el.onclick = click), 100);
      } else render();
      start = null;
    };
    el.onpointercancel = () => {
      start = null;
      render();
    };
  });
  if (!grid.children.length) grid.textContent = "No matches";
  grid.scrollTop = 0;
}
categories.forEach((c) => category.add(new Option(c)));
category.onchange = query.oninput = () => {
  choose(tool);
  shelf();
};
$("#search").onclick = () => {
  query.hidden = !query.hidden;
  query.value = "";
  if (!query.hidden) query.focus();
  shelf();
};
const sheet = new Image();
sheet.onload = () => {
  // Transparent gutters vary slightly across the sculpted clay atlas.
  const rows = [0, 250, 503, 744, 992, sheet.height];
  const columns = [0, 268, 500, 748, 1010, sheet.width];
  for (let id = 0; id < 25; id++) {
    const tile = document.createElement("canvas");
    tile.width = tile.height = 250;
    const c = tile.getContext("2d"),
      row = Math.floor(id / 5);
    const col = id % 5;
    const left = row === 4 ? 996 : columns[4];
    const x = col === 4 ? left : columns[col];
    const w = (col === 3 ? left : columns[col + 1]) - x;
    const h = rows[row + 1] - rows[row];
    const scale = 250 / Math.max(w, h);
    c.drawImage(
      sheet,
      x,
      rows[row],
      w,
      h,
      (250 - w * scale) / 2,
      (250 - h * scale) / 2,
      w * scale,
      h * scale,
    );
    sprites.push(tile);
  }
  shelf();
};
sheet.src = "/figures.png";
shade(tone);
choose(tool);
new ResizeObserver(render).observe(tray);
