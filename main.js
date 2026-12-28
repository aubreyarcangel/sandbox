import { createGraphicsCheck } from "./graphics-check";
import { indexMesh } from "./geometry";
import { installMaterials, frameMesh } from "./materials";
import LIT from "./light.glsl?raw";
import meshShader from "./mesh.glsl?raw";
import sandShader from "./sand.glsl?raw";
import { editFigure } from "./appearance";
import { TrayHistory } from "./history";
import "@fontsource/dm-sans/latin-500.css";
import "@fontsource/lora/latin-600.css";
import "./style.css";
import Fig from "./figures";
import Sand from "./sand";
import {
  createElement,
  Pointer,
  Plus,
  Minus,
  Scan,
  Undo2,
  Redo2,
  EyeOff,
  Camera,
  Ellipsis,
  Box,
} from "lucide";

// Safari can ignore viewport scale limits. Cancel native zoom without
// stopping the tray's pointer events or single-finger shelf scrolling.
document.addEventListener("gesturestart", (e) => e.preventDefault(), {
  passive: false,
});
document.addEventListener(
  "touchmove",
  (e) => {
    if (e.touches.length > 1) e.preventDefault();
  },
  { passive: false },
);
document.addEventListener(
  "wheel",
  (e) => {
    if (e.ctrlKey) e.preventDefault();
  },
  { passive: false },
);
document.addEventListener("keydown", (e) => {
  if ((e.ctrlKey || e.metaKey) && ["+", "=", "-", "0"].includes(e.key))
    e.preventDefault();
});

for (const [id, icon] of Object.entries({
  plus: Plus,
  minus: Minus,
  home: Scan,
  undo: Undo2,
  redo: Redo2,
  cover: EyeOff,
  save: Camera,
  more: Ellipsis,
  view: Box,
})) {
  const b = document.getElementById(id);
  b.title = b.textContent;
  b.setAttribute("aria-label", b.title);
  b.textContent = "";
  b.append(createElement(icon, { width: 20, height: 20 }));
  if (["view", "save", "cover"].includes(id)) {
    const label = document.createElement("span");
    label.textContent = b.title;
    b.append(label);
  }
}

/* ---------- 3. Drawing, touch and controls ---------- */
function startSession(hist = new TrayHistory(), recovery) {
  const $ = (i) => document.getElementById(i),
    cv = $("c"),
    gl = cv.getContext("webgl2", { antialias: true, alpha: true });
  const PI = Math.PI,
    { W, D, NX, NZ, CELL } = Sand;
  if (!gl) {
    $("hint").hidden = false;
    $("hint").textContent =
      "This browser cannot draw 3D, so the sand tray cannot run here. Try a recent phone, tablet or computer.";
  } else {
    const calm = matchMedia("(prefers-reduced-motion:reduce)").matches;
    // --- small maths
    const norm = (a) => {
        const l = Math.hypot(...a) || 1;
        return a.map((v) => v / l);
      },
      cross = (a, b) => [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
      ],
      dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
      clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const mul = (a, b) => {
      const o = new Float32Array(16);
      for (let c = 0; c < 4; c++)
        for (let r = 0; r < 4; r++)
          o[c * 4 + r] =
            a[r] * b[c * 4] +
            a[4 + r] * b[c * 4 + 1] +
            a[8 + r] * b[c * 4 + 2] +
            a[12 + r] * b[c * 4 + 3];
      return o;
    };
    const look = (e, t, up) => {
      const f = norm([t[0] - e[0], t[1] - e[1], t[2] - e[2]]),
        s = norm(cross(f, up)),
        u = cross(s, f);
      return {
        m: [
          s[0],
          u[0],
          -f[0],
          0,
          s[1],
          u[1],
          -f[1],
          0,
          s[2],
          u[2],
          -f[2],
          0,
          -dot(s, e),
          -dot(u, e),
          dot(f, e),
          1,
        ],
        s,
        u,
        f,
        e,
      };
    };
    const persp = (t, a, n, f) => [
      1 / (t * a),
      0,
      0,
      0,
      0,
      1 / t,
      0,
      0,
      0,
      0,
      (f + n) / (n - f),
      -1,
      0,
      0,
      (2 * f * n) / (n - f),
      0,
    ];
    const ortho = (w, n, f) => [
      1 / w,
      0,
      0,
      0,
      0,
      1 / w,
      0,
      0,
      0,
      0,
      -2 / (f - n),
      0,
      0,
      0,
      -(f + n) / (f - n),
      1,
    ];
    const LDIR = norm([-0.55, 0.8, 0.42]),
      LM = mul(
        ortho(21, 1, 70),
        look(
          LDIR.map((v) => v * 35),
          [0, 0, 0],
          [0, 1, 0],
        ).m,
      );
    // --- shaders
    const prog = (v, f) => {
      const p = gl.createProgram();
      for (const [t, s] of [
        [gl.VERTEX_SHADER, v],
        [gl.FRAGMENT_SHADER, f],
      ]) {
        const o = gl.createShader(t);
        gl.shaderSource(o, "#version 300 es\n" + s);
        gl.compileShader(o);
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
          throw Error(gl.getShaderInfoLog(o));
        gl.attachShader(p, o);
        gl.deleteShader(o);
      }
      ["aP", "aN", "aC"].forEach((n, i) => gl.bindAttribLocation(p, i, n));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(p));
      const u = {};
      for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i--;) {
        const n = gl.getActiveUniform(p, i).name;
        u[n] = gl.getUniformLocation(p, n);
      }
      return { p, u };
    };
    const NIL = "precision mediump float;void main(){}";
    const MV = `in vec3 aP,aN,aC;uniform mat4 uV,uM;uniform vec3 uEye;uniform float uNear;out vec3 vP,vN,vC,vL;void main(){vL=aP;vec4 w=uM*vec4(aP,1.);vP=w.xyz;vN=mat3(uM)*aN;vC=aC;gl_Position=uV*w;if(uNear>0.){vec4 q=uV*vec4(w.xyz+normalize(uEye-w.xyz)*uNear,1.);gl_Position.z=q.z/q.w*gl_Position.w;}}`;
    const pMesh = prog(MV, LIT + meshShader);
    const pMeshD = prog(MV, NIL);
    const SV = `layout(location=0) in vec2 aP;uniform highp sampler2D uH;uniform mat4 uV;out vec3 vP,vN;out float vA;
float H(ivec2 p){return texelFetch(uH,clamp(p,ivec2(0),ivec2(${NX - 1},${NZ - 1})),0).r;}
void main(){ivec2 i=ivec2(aP);float h=H(i),a=H(i+ivec2(1,0)),b=H(i-ivec2(1,0)),c=H(i+ivec2(0,1)),d=H(i-ivec2(0,1));vP=vec3(aP.x*${CELL}-${W / 2}.,h,aP.y*${CELL}-${D / 2}.);vN=vec3(b-a,${2 * CELL},d-c);float far=(H(i+ivec2(6,0))+H(i-ivec2(6,0))+H(i+ivec2(0,6))+H(i-ivec2(0,6)))*.25;vA=clamp((far-h)*.55,-.12,.4);gl_Position=uV*vec4(vP,1.);}`;
    const pSand = prog(SV, LIT + sandShader);
    const pSandD = prog(SV, NIL);
    const pDot = prog(
      `in vec3 aP;uniform mat4 uV;uniform float uS;void main(){gl_Position=uV*vec4(aP,1.);gl_PointSize=uS/gl_Position.w;}`,
      `precision mediump float;out vec4 o;void main(){if(length(gl_PointCoord-.5)>.5)discard;o=vec4(.93,.79,.55,1.);}`,
    );
    // --- buffers
    const vao = (data, sizes) => {
      const v = gl.createVertexArray(),
        b = gl.createBuffer();
      gl.bindVertexArray(v);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const st = sizes.reduce((a, c) => a + c) * 4;
      let o = 0;
      sizes.forEach((s, i) => {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(i, s, gl.FLOAT, false, st, o);
        o += s * 4;
      });
      return { v, b };
    };
    const gpuMeshes = new WeakMap();
    const gm = (id, v) => {
      const m = Fig.mesh(id, v);
      if (!gpuMeshes.has(m)) {
        const { vertices, indices } = indexMesh(m.data);
        const v = vao(vertices, [3, 3, 3]).v;
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
        gpuMeshes.set(m, {
          v,
          n: m.n,
          lo: m.lo,
          hi: m.hi,
          type:
            indices.BYTES_PER_ELEMENT === 2
              ? gl.UNSIGNED_SHORT
              : gl.UNSIGNED_INT,
        });
      }
      return gpuMeshes.get(m);
    };
    const gp = new Float32Array(NX * NZ * 2);
    for (let j = 0, k = 0; j < NZ; j++)
      for (let i = 0; i < NX; i++) {
        gp[k++] = i;
        gp[k++] = j;
      }
    const sv = vao(gp, [2]).v,
      ix = new Uint16Array((NX - 1) * (NZ - 1) * 6);
    for (let j = 0, k = 0; j < NZ - 1; j++)
      for (let i = 0; i < NX - 1; i++) {
        const a = j * NX + i;
        ix.set([a, a + NX, a + 1, a + 1, a + NX, a + NX + 1], k);
        k += 6;
      }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
    const TOP = 3.1,
      bl = "#267e92";
    const tray = [
      frameMesh(W, D, TOP),
      Fig.box(bl, 0, -0.6, -D / 2 - 0.06, W + 0.24, TOP + 0.45, 0.12),
      Fig.box(bl, 0, -0.6, D / 2 + 0.06, W + 0.24, TOP + 0.45, 0.12),
      Fig.box(bl, -W / 2 - 0.06, -0.6, 0, 0.12, TOP + 0.45, D),
      Fig.box(bl, W / 2 + 0.06, -0.6, 0, 0.12, TOP + 0.45, D),
    ].flat();
    const tv = vao(new Float32Array(tray), [3, 3, 3]).v,
      fl = new Float32Array(Fig.box("#ffffff", 0, -0.8, 0, 400, 0.2, 400)),
      fv = vao(fl, [3, 3, 3]).v;
    const DOTS = 700,
      dots = [],
      dbuf = new Float32Array(DOTS * 3),
      dv = vao(dbuf, [3]);
    const ht = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, ht);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.R32F,
      NX,
      NZ,
      0,
      gl.RED,
      gl.FLOAT,
      Sand.h,
    );
    for (const [a, b] of [
      [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
      [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, a, b);
    const SM = navigator.maxTouchPoints ? 1024 : 1536,
      st = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, st);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      SM,
      SM,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null,
    );
    for (const [a, b] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, a, b);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.DEPTH_ATTACHMENT,
      gl.TEXTURE_2D,
      st,
      0,
    );
    gl.drawBuffers([gl.NONE]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.activeTexture(gl.TEXTURE0);
    gl.enable(gl.DEPTH_TEST);
    const updateContact = installMaterials(gl);
    const ID = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

    // --- scene state
    let figs = [],
      sel = null,
      held = null,
      dirty = true,
      shDirty = true,
      tool = "dig",
      sz = 1,
      uid = 1,
      replaying = false;
    let awake = 60,
      pend = 0,
      quiet = 0;
    const cam = { yaw: 0, pitch: 0.95, dist: 40, tx: 0, tz: 0 },
      touchd = () => {
        dirty = shDirty = true;
        awake = 45;
      };
    const SZ = [0.6, 1.2, 2],
      TS = [0.75, 1.15, 1.7],
      G = 0.16,
      SOFT = new Set([
        "tree",
        "pine",
        "bare",
        "palm",
        "bush",
        "grass",
        "flower",
      ]);
    const rotm = (yaw, a, spin = 0) => {
      const c = Math.cos(yaw),
        s = Math.sin(yaw),
        p = Math.cos(a),
        q = Math.sin(a),
        X = [c, 0, -s],
        Y = [s * q, p, c * q],
        Z = [s * p, -q, c * p];
      if (!spin) return [...X, ...Y, ...Z];
      const u = Math.cos(spin),
        v = Math.sin(spin);
      return [
        ...X.map((k, i) => k * u - Z[i] * v),
        ...Y,
        ...X.map((k, i) => k * v + Z[i] * u),
      ];
    };
    const R = (f) => rotm(f.yaw, (f.tip * PI) / 2, f.spin || 0);
    const model = (f) => {
      let r = R(f),
        s = f.s,
        b = base(f),
        lo = b.lo,
        k = 1;
      if (f.tl > 0) {
        r = rotm(f.yaw, ((f.tip - f.tl) * PI) / 2, f.spin || 0);
        k = 1 - f.tl;
        const m = Fig.mesh(f.t, f.v);
        lo = 1e9;
        for (let i = 0; i < 8; i++)
          lo = Math.min(
            lo,
            (r[1] * (i & 1 ? m.hi[0] : m.lo[0]) +
              r[4] * (i & 2 ? m.hi[1] : m.lo[1]) +
              r[7] * (i & 4 ? m.hi[2] : m.lo[2])) *
              s,
          );
        lo = lo * f.tl + b.lo * k;
      }
      return [
        r[0] * s,
        r[1] * s,
        r[2] * s,
        0,
        r[3] * s,
        r[4] * s,
        r[5] * s,
        0,
        r[6] * s,
        r[7] * s,
        r[8] * s,
        0,
        f.x - b.cx * k,
        f.y - lo,
        f.z - b.cz * k,
        1,
      ];
    };
    // the figure's real outline as it stands or lies: how high its top and underside are in every little cell
    const base = (f) => {
      const k =
        f.t + f.v + "|" + f.yaw + "|" + f.tip + "|" + f.s + "|" + (f.spin || 0);
      if (f.bk === k && f.lastLook === f.v) return f.b;
      f.lastLook = f.v;
      const m = Fig.mesh(f.t, f.v),
        r = R(f),
        d = m.data,
        n = m.n,
        q = new Float32Array(n * 3),
        lo = [1e9, 1e9, 1e9],
        hi = [-1e9, -1e9, -1e9];
      for (let i = 0; i < n; i++) {
        const x = d[i * 9] * f.s,
          y = d[i * 9 + 1] * f.s,
          z = d[i * 9 + 2] * f.s;
        for (let a = 0; a < 3; a++) {
          const v = r[a] * x + r[3 + a] * y + r[6 + a] * z;
          q[i * 3 + a] = v;
          if (v < lo[a]) lo[a] = v;
          if (v > hi[a]) hi[a] = v;
        }
      }
      const t = f.tip % 2 ? 1 : 0,
        cx = (t * (lo[0] + hi[0])) / 2,
        cz = (t * (lo[2] + hi[2])) / 2,
        x0 = lo[0] - cx,
        z0 = lo[2] - cz,
        x1 = hi[0] - cx,
        z1 = hi[2] - cz,
        b = {
          lo: lo[1],
          h: hi[1] - lo[1],
          cx,
          cz,
          x0,
          z0,
          x1,
          z1,
          r: Math.min(x1 - x0, z1 - z0) / 2,
          rr: Math.max(x1 - x0, z1 - z0) / 2,
          soft: SOFT.has(f.t) && !t,
        };
      if (!b.soft) {
        const nx = (b.nx = Math.ceil((x1 - x0) / G) + 1),
          nz = (b.nz = Math.ceil((z1 - z0) / G) + 1),
          T = (b.top = new Float32Array(nx * nz).fill(-1e9)),
          B = (b.bot = new Float32Array(nx * nz).fill(1e9)),
          set = (i, j, y) => {
            const c = j * nx + i;
            if (y > T[c]) T[c] = y;
            if (y < B[c]) B[c] = y;
          };
        for (let i = 0; i < n; i += 3) {
          const X = [],
            Z = [],
            Y = [];
          for (let e = 0; e < 3; e++) {
            X[e] = (q[(i + e) * 3] - lo[0]) / G;
            Y[e] = q[(i + e) * 3 + 1] - lo[1];
            Z[e] = (q[(i + e) * 3 + 2] - lo[2]) / G;
            set(Math.round(X[e]), Math.round(Z[e]), Y[e]);
          }
          const D =
            (Z[1] - Z[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Z[0] - Z[2]);
          if (Math.abs(D) < 1e-6) continue;
          for (let j = Math.ceil(Math.min(...Z)); j <= Math.max(...Z); j++)
            for (let k = Math.ceil(Math.min(...X)); k <= Math.max(...X); k++) {
              const u =
                  ((Z[1] - Z[2]) * (k - X[2]) + (X[2] - X[1]) * (j - Z[2])) / D,
                v =
                  ((Z[2] - Z[0]) * (k - X[2]) + (X[0] - X[2]) * (j - Z[2])) / D,
                w = 1 - u - v;
              if (u >= 0 && v >= 0 && w >= 0)
                set(k, j, u * Y[0] + v * Y[1] + w * Y[2]);
            }
        }
      }
      f.bk = k;
      return (f.b = b);
    };
    const apart = (f, a, o, b) =>
      f.x + a.x0 > o.x + b.x1 ||
      f.x + a.x1 < o.x + b.x0 ||
      f.z + a.z0 > o.z + b.z1 ||
      f.z + a.z1 < o.z + b.z0;
    const cells = (f, a, o, b, fn) => {
      for (let j = 0; j < a.nz; j++) {
        const bj = Math.round((f.z + a.z0 + j * G - o.z - b.z0) / G);
        if (bj < 0 || bj >= b.nz) continue;
        for (let i = 0; i < a.nx; i++) {
          const c = j * a.nx + i;
          if (a.bot[c] > 1e8) continue;
          const bi = Math.round((f.x + a.x0 + i * G - o.x - b.x0) / G);
          if (bi < 0 || bi >= b.nx) continue;
          const e = bj * b.nx + bi;
          if (b.top[e] < -1e8) continue;
          fn(o.y + b.top[e] - a.bot[c], a.x0 + i * G, a.z0 + j * G, c, e);
        }
      }
    };
    // what a figure touches: the height it would rest at on others, where it touches, and anything it is jammed into
    const touch = (f, from = f.y) => {
      const a = base(f),
        near = [];
      let y = -1e9,
        deep = null;
      for (const o of figs) {
        if (o === f || o === held || (f.kn > 0 && o.kn > 0)) continue;
        const b = base(o);
        if (apart(f, a, o, b)) continue;
        if (a.soft || b.soft) {
          if (
            Math.hypot(f.x - o.x, f.z - o.z) <
            (a.soft && b.soft ? 0.5 : 0.35 + Math.min(a.r, b.r) * 0.8)
          )
            deep = o;
          continue;
        }
        let m = -1e9,
          pen = 0;
        cells(f, a, o, b, (v, _x, _z, c, e) => {
          if (v > m) m = v;
          if (
            f.y + a.bot[c] < o.y + b.top[e] - 0.03 &&
            f.y + a.top[c] > o.y + b.bot[e] + 0.03
          )
            pen++;
        });
        if (m < -1e8) continue;
        if (from + 0.3 >= m) {
          near.push([o, b]);
          if (m > y) y = m;
        } else if (pen > 1) deep = o;
      }
      let n = 0,
        x = 0,
        z = 0;
      for (const [o, b] of near)
        cells(f, a, o, b, (v, q, w) => {
          if (v > y - 0.18) {
            n++;
            x += q;
            z += w;
          }
        });
      return {
        y,
        n,
        x: n ? x / n : 0,
        z: n ? z / n : 0,
        deep,
        on: near.map((p) => p[0]),
      };
    };
    const bed = (f) => {
      const r = base(f).r * 0.6;
      let s = Sand.at(f.x, f.z) * 2;
      for (const [a, b] of [
        [r, 0],
        [-r, 0],
        [0, r],
        [0, -r],
      ])
        s += Sand.at(f.x + a, f.z + b);
      return s / 6 - 0.06;
    };
    const support = (f, from = f.y) => Math.max(bed(f), touch(f, from).y);
    const topAt = (x, z) => {
      let y = Sand.at(clamp(x, -W / 2, W / 2), clamp(z, -D / 2, D / 2)),
        w = null;
      for (const f of figs) {
        if (f === held) continue;
        const b = base(f);
        if (b.soft) continue;
        const i = Math.round((x - f.x - b.x0) / G),
          j = Math.round((z - f.z - b.z0) / G);
        if (i >= 0 && j >= 0 && i < b.nx && j < b.nz) {
          const t = f.y + b.top[j * b.nx + i];
          if (t > y) {
            y = t;
            w = f;
          }
        }
      }
      return { y, w };
    };
    // everything piled together with this figure, lowest first
    const over = (a, b) => {
      const p = base(a),
        q = base(b);
      return (
        a !== b &&
        a !== held &&
        b !== held &&
        a.y > b.y + 0.1 &&
        a.y <= b.y + q.h + 0.25 &&
        a.y > bed(a) + 0.15 &&
        !apart(a, p, b, q)
      );
    };
    const stackOf = (f) => {
      const S = new Set([f]),
        L = [f];
      while (L.length) {
        const a = L.pop();
        for (const b of figs)
          if (!S.has(b) && (over(a, b) || over(b, a))) {
            S.add(b);
            L.push(b);
          }
      }
      return [...S].sort((a, b) => a.y - b.y);
    };
    const restingOn = (f) => {
      const S = new Set([f]),
        L = [f];
      while (L.length) {
        const a = L.pop();
        for (const b of figs)
          if (!S.has(b) && over(b, a)) {
            S.add(b);
            L.push(b);
          }
      }
      return [...S].sort((a, b) => a.y - b.y);
    };
    // send one object tumbling far enough to clear the pile it was in
    const fling = (o, a, reach, pw) => {
      const b = base(o),
        H = Math.max(0, o.y - Sand.at(o.x, o.z)),
        up = 0.14 + Math.min(0.1, H * 0.02),
        t = (up + Math.sqrt(up * up + 0.06 * H)) / 0.03,
        v = clamp((reach + b.rr * 0.6) / t, 0.05, 0.3);
      o.vx = Math.sin(a) * v;
      o.vz = Math.cos(a) * v;
      o.vy = -up;
      o.kn = Math.ceil(t) + 6;
      o.pw = pw;
      o.sl = o.js = 0;
      if (b.h > b.rr * 1.1 || H > 0.3) {
        if (o.tip % 2) o.tip = (o.tip + 1) % 4;
        else if (o.tip) o.tip = 3;
        else {
          o.spin = (o.spin || 0) + o.yaw - a;
          o.yaw = a;
          o.tip = 1;
        }
        o.tl = 1;
      }
    };
    const stuck = (o) => Sand.at(o.x, o.z) > o.y + base(o).h * 0.45;
    const knock = (f, dir, power = 1) => {
      const hit = dir !== undefined,
        st = (hit ? restingOn(f) : stackOf(f)).filter((o) => !stuck(o)),
        n = st.length,
        th = hit ? dir : cam.yaw + PI + (Math.random() - 0.5) * 2,
        low = st[0],
        wide = low ? base(low).rr : 1;
      st.forEach((o, i) => {
        const b = base(o),
          onSand = o.y < bed(o) + 0.15;
        if (onSand && !(hit && o === f) && b.h < b.rr * 2.6) return;
        if (onSand && b.rr > 2.2) return;
        // fan the pieces out so they do not land back on each other
        const a =
          th +
          (n > 1 ? (((i * 0.618) % 1) - 0.5) * (hit ? 1.7 : 3.4) : 0) +
          (Math.random() - 0.5) * 0.3;
        fling(o, a, (hit ? 1.2 : wide + 0.8) + (i % 3) * 0.9 * power, power);
      });
      loud = 0.8;
      touchd();
      settle();
    };

    // --- the little tools: each one stays in the tray where it was put down
    const TOOL = { dig: { len: 4.4 }, rake: { len: 4 }, smooth: {}, pour: {} },
      out = () => Object.entries(TOOL).filter(([, t]) => t.out);
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    const hold = (p) => {
      const t = TOOL[tool];
      if (!t || pts.size > 2) return;
      if (!t.held) {
        t.held = true;
        t.snap = Sand.h.slice();
        t.cut = [0.34, 0.5, 0.72][sz];
        t.rev = 0;
        t.hx = t.hz = 0;
        t.sz = sz;
        if (!t.out) {
          t.out = true;
          t.new = 1;
          t.yaw = cam.yaw;
          t.a = tool == "pour" ? 0.2 : 0.5;
        }
      } else {
        const dx = p[0] - t.tx,
          dz = p[2] - t.tz;
        t.rev = dx * t.hx + dz * t.hz < 0 ? t.rev + Math.hypot(dx, dz) : 0;
        if (t.rev > 0.5) {
          t.snap = Sand.h.slice();
          t.rev = 0;
        }
        t.hx = t.hx * 0.88 + (p[0] - t.tx);
        t.hz = t.hz * 0.88 + (p[2] - t.tz);
      }
      t.tx = p[0];
      t.tz = p[2];
      dirty = shDirty = true;
    };
    const letGo = () => {
      for (const [, t] of out())
        if (t.held) {
          t.held = false;
          t.vy = t.va = 0;
          t.rest = 0;
          t.down = 0;
        }
    };
    const lipL = (s) => (1.62 * Math.sin(1.22) + 0.8 * Math.cos(1.22)) * s;
    const moveTools = () => {
      for (const [n, t] of out()) {
        const s = TS[t.sz];
        if (t.held) {
          const vx = Math.sin(cam.yaw),
            vz = Math.cos(cam.yaw),
            hl = Math.hypot(t.hx, t.hz);
          let yaw = t.yaw,
            a = 0,
            x = t.tx,
            z = t.tz;
          const gx = Math.round((clamp(x, -W / 2, W / 2) + W / 2) / CELL),
            gz = Math.round((clamp(z, -D / 2, D / 2) + D / 2) / CELL);
          let y =
            n == "pour"
              ? Sand.at(clamp(x, -W / 2, W / 2), clamp(z, -D / 2, D / 2))
              : t.snap[gz * NX + gx];
          if (n == "dig") {
            const k = hl > 0.3 ? 0.55 / Math.max(hl, 0.8) : 0;
            yaw = Math.atan2(vx - t.hx * k, vz - t.hz * k);
            a = 0.8;
            y = Math.max(0, y - t.cut * 0.7);
          }
          if (n == "rake" || n == "smooth") {
            if (hl > 0.45) {
              yaw = Math.atan2(t.hx, t.hz);
              if (Math.abs(wrap(yaw - t.yaw)) > PI / 2) yaw += PI;
            }
            if (n == "rake") {
              a = 1.05;
              y -= 0.12 * s;
            }
          }
          if (n == "pour") {
            yaw = Math.atan2(-vz * 0.95 + -vx * 0.3, vx * 0.95 - vz * 0.3);
            a = ptr?.wait ? 0.25 : 1.22;
            let g = y;
            for (const f of figs)
              if (f !== held && Math.hypot(f.x - x, f.z - z) < base(f).rr + 1.2)
                g = Math.max(g, f.y + base(f).h);
            t.drop = t.drop
              ? t.drop + (g + 1.5 + 0.5 * s - t.drop) * 0.12
              : g + 1.5 + 0.5 * s;
            x -= Math.sin(yaw) * lipL(s);
            z -= Math.cos(yaw) * lipL(s);
            y = t.drop + 0.3 * s;
          }
          if (t.new) {
            t.x = x;
            t.y = y;
            t.z = z;
            t.yaw = yaw;
            t.new = 0;
          }
          const k = 0.45;
          t.x += (x - t.x) * k;
          t.z += (z - t.z) * k;
          t.y += (y - t.y) * (n == "pour" ? 0.22 : 0.14);
          t.yaw += wrap(yaw - t.yaw) * 0.14;
          t.a += (a - t.a) * 0.18;
          dirty = shDirty = true;
          continue;
        }
        // put down: fall over and come to rest on whatever is underneath
        if (t.rest > 30 && !awake) continue;
        t.drop = 0;
        let a = 0,
          y,
          m = 0.6 * s;
        t.x = clamp(t.x, -W / 2 + m, W / 2 - m);
        t.z = clamp(t.z, -D / 2 + m, D / 2 - m);
        if ((t.ns = t.rest ? 0 : t.ns || 0) < 160) {
          const L = (t.len || 0) * s;
          for (const [k, v] of t.len
            ? [
                [0, 0],
                [0.2, 0],
                [0.4, 0],
                [0.6, 0],
                [0.8, 0],
                [1, 0],
                [0.05, 0.8],
                [0.05, -0.8],
                [0.18, 0.8],
                [0.18, -0.8],
                [0.32, 0.7],
                [0.32, -0.7],
              ]
            : [
                [0, 0],
                [0, 0.8],
                [0, -0.8],
              ]) {
            const X = t.x + Math.sin(t.yaw) * L * k + Math.cos(t.yaw) * v * s,
              Z = t.z + Math.cos(t.yaw) * L * k - Math.sin(t.yaw) * v * s,
              p = topAt(X, Z);
            if (
              p.w &&
              p.y >
                Sand.at(clamp(X, -W / 2, W / 2), clamp(Z, -D / 2, D / 2)) + 0.9
            ) {
              const w =
                Math.hypot(X - p.w.x, Z - p.w.z) < 0.05
                  ? t.yaw + 1.57
                  : Math.atan2(X - p.w.x, Z - p.w.z);
              t.x += Math.sin(w) * 0.09;
              t.z += Math.cos(w) * 0.09;
              t.ns++;
              t.rest = 0;
              break;
            }
          }
        }
        if (t.len) {
          const L = t.len * s,
            In = (w) =>
              Math.abs(t.x + Math.sin(w) * L) < W / 2 - 0.2 &&
              Math.abs(t.z + Math.cos(w) * L) < D / 2 - 0.2;
          if (!In(t.yaw)) {
            let b = t.yaw;
            for (let i = 1; i < 16; i++) {
              const w = t.yaw + (i & 1 ? 1 : -1) * Math.ceil(i / 2) * 0.42;
              if (In(w)) {
                b = w;
                break;
              }
            }
            t.yaw += wrap(b - t.yaw) * 0.2;
          }
          const d = [Math.sin(t.yaw), Math.cos(t.yaw)],
            g = (k) => topAt(t.x + d[0] * L * k, t.z + d[1] * L * k).y,
            off = n == "rake" ? -0.5 * s : 0,
            h0 = g(0),
            h1 = g(1) + off;
          let up = 0;
          for (let k = 0.15; k < 1; k += 0.17)
            up = Math.max(up, g(k) + off * k - (h0 + (h1 - h0) * k));
          for (const k of n == "dig" ? [0.05, 0.18, 0.32] : [0])
            for (const w of [-0.8, -0.4, 0.4, 0.8])
              up = Math.max(
                up,
                topAt(
                  t.x + d[0] * L * k + d[1] * w * s,
                  t.z + d[1] * L * k - d[0] * w * s,
                ).y +
                  off * k -
                  (h0 + (h1 - h0) * k) -
                  (n == "dig" ? 0.14 * Math.abs(w) * s : 0),
              );
          const lie = n == "rake" ? -0.1 : 0.14 * s,
            n0 = h0 + up + lie,
            n1 = h1 + up + lie,
            e0 = t.down ? Math.min(t.y, n0) : n0,
            e1 = t.down ? Math.min(t.y + Math.cos(t.a) * L, n1) : n1;
          y = e0;
          if (!t.down && t.y < y)
            ((t.y = Math.min(y, t.y + Math.max(0.012, (y - t.y) * 0.25))),
              (t.vy = -0.03));
          a = PI / 2 - Math.asin(clamp((e1 - e0) / L, -1, 1));
        } else {
          const q = (n == "pour" ? 0.45 : 0.35) * s;
          y =
            Math.max(
              topAt(t.x, t.z).y,
              (topAt(t.x + q, t.z).y +
                topAt(t.x - q, t.z).y +
                topAt(t.x, t.z + q).y +
                topAt(t.x, t.z - q).y) /
                4,
            ) - 0.05;
          y = Math.min(y, t.y);
        }
        const px = t.y,
          pa = t.a;
        t.vy = (t.vy || 0) + 0.03;
        t.y -= t.vy;
        if (t.y <= y) {
          if (t.down || t.y > y - 0.1 || !t.len) t.y = y;
          if (t.vy > 0.16) loud = Math.max(loud, 0.45);
          t.vy = t.vy > 0.12 ? -t.vy * 0.22 : 0;
        }
        const e = a - t.a,
          sg = Math.sign(e) || 1;
        t.va = (t.va || 0) + sg * 0.009;
        t.a += t.va;
        if ((a - t.a) * sg <= 0) {
          t.a = a;
          t.va = Math.abs(t.va) > 0.05 ? -t.va * 0.25 : 0;
        }
        if (Math.abs(px - t.y) + Math.abs(pa - t.a) > 0.002) {
          t.rest = 0;
          dirty = shDirty = true;
        } else {
          t.rest = (t.rest || 0) + 1;
          if (t.rest > 3) t.down = 1;
        }
      }
    };
    const toolM = (t) => {
      const s = TS[t.sz],
        r = rotm(t.yaw, t.a);
      return [
        r[0] * s,
        r[1] * s,
        r[2] * s,
        0,
        r[3] * s,
        r[4] * s,
        r[5] * s,
        0,
        r[6] * s,
        r[7] * s,
        r[8] * s,
        0,
        t.x,
        t.y,
        t.z,
        1,
      ];
    };
    // a finger near a tool that is lying in the tray
    const hitTool = (e) => {
      const b = cv.getBoundingClientRect(),
        lim = e.pointerType == "mouse" ? 16 : 26;
      let best = null,
        bd = lim;
      for (const [n, t] of out()) {
        if (t.held) continue;
        const r = rotm(t.yaw, t.a),
          L = (t.len || 1) * TS[t.sz];
        for (let k = 0; k <= 1; k += 0.1) {
          const X = t.x + r[3] * L * k,
            Y = t.y + r[4] * L * k + 0.15,
            Z = t.z + r[5] * L * k;
          if (
            Y + (t.len ? 0.1 : 1.2 * TS[t.sz]) <
            Sand.at(clamp(X, -W / 2, W / 2), clamp(Z, -D / 2, D / 2))
          )
            continue;
          const q = proj([X, Y, Z]),
            d =
              Math.hypot(
                ((q[0] + 1) / 2) * b.width + b.left - e.clientX,
                ((1 - q[1]) / 2) * b.height + b.top - e.clientY,
              ) - (t.len ? 0 : 8);
          if (d < bd) {
            bd = d;
            best = n;
          }
        }
      }
      return best && { n: best, d: bd };
    };
    const save = () => ({
      h: Sand.pack(),
      f: figs.map(({ t, v, x, y, z, yaw, tip, s, spin = 0 }) => ({
        t,
        v,
        x,
        y,
        z,
        yaw,
        tip,
        s,
        spin,
      })),
    });
    const load = (o) => {
      Sand.unpack(o.h);
      figs = o.f
        .filter((f) => Fig[f.t])
        .map((f) => ({ ...f, vy: 0, id: uid++ }));
      pick(null);
      Sand.busy = false;
      pend = 0;
      touchd();
    };
    const mark = () => {
      hist.record(save());
      bar();
    };
    const bar = () => {
      $("undo").disabled = hist.length < 2;
      $("redo").disabled = !hist.canRedo;
      $("replay").disabled = hist.length < 2;
    };

    // --- camera
    let V, VP;
    const FOV = 0.36;
    const view = () => {
      const a = cv.width / cv.height,
        cp = Math.cos(cam.pitch),
        e = [
          cam.tx + Math.sin(cam.yaw) * cp * cam.dist,
          1 + Math.sin(cam.pitch) * cam.dist,
          cam.tz + Math.cos(cam.yaw) * cp * cam.dist,
        ];
      V = look(
        e,
        [cam.tx, 1, cam.tz],
        cam.pitch > 1.5
          ? [-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw)]
          : [0, 1, 0],
      );
      V.a = a;
      VP = mul(persp(FOV, a, 1, 300), V.m);
    };
    const proj = (p) => {
      const w = VP[3] * p[0] + VP[7] * p[1] + VP[11] * p[2] + VP[15];
      return [
        (VP[0] * p[0] + VP[4] * p[1] + VP[8] * p[2] + VP[12]) / w,
        (VP[1] * p[0] + VP[5] * p[1] + VP[9] * p[2] + VP[13]) / w,
        w,
      ];
    };
    const fit = () => {
      cam.tx = cam.tz = 0;
      for (let k = 0; k < 3; k++) {
        for (cam.dist = 14; cam.dist < 140; cam.dist += 1) {
          view();
          if (
            [-1, 1].every((x) =>
              [-1, 1].every((z) =>
                [-0.5, TOP].every((y) => {
                  const q = proj([x * (W / 2 + 1.1), y, z * (D / 2 + 1.1)]);
                  return (
                    q[2] > 0 && Math.abs(q[0]) < 0.97 && Math.abs(q[1]) < 0.95
                  );
                }),
              ),
            )
          )
            break;
        }
        let lo = 9,
          hi = -9;
        for (const x of [-1, 1])
          for (const z of [-1, 1]) {
            const y = proj([x * (W / 2 + 1), TOP, z * (D / 2 + 1)])[1];
            lo = Math.min(lo, y);
            hi = Math.max(hi, y);
          }
        const m = ((lo + hi) / 2) * cam.dist * FOV * 0.7;
        cam.tx += -Math.sin(cam.yaw) * m;
        cam.tz += -Math.cos(cam.yaw) * m;
      }
      view();
      dirty = true;
    };
    const VIEWS = [
      ["Angled view", 0.95],
      ["From above", 1.55],
      ["Down low", 0.42],
    ];
    let vi = 0,
      moved = false;
    let scale = 1;
    const size = (refit = true) => {
      const r = Math.min(
          devicePixelRatio || 1,
          2,
          Math.sqrt(1450000 / Math.max(1, cv.clientWidth * cv.clientHeight)),
        ),
        w = Math.round(cv.clientWidth * r * scale),
        h = Math.round(cv.clientHeight * r * scale);
      if (!w || !h) return;
      if (cv.width !== w || cv.height !== h) {
        const p = cv.width < cv.height;
        cv.width = w;
        cv.height = h;
        if (refit && !moved) cam.yaw = w < h * 0.95 ? PI / 2 : 0;
        if (refit && (!moved || p !== w < h)) fit();
        view();
        dirty = true;
      }
    };

    // --- draw
    const use = (P, m) => {
      gl.useProgram(P.p);
      const u = P.u;
      if (u.uV) gl.uniformMatrix4fv(u.uV, false, m);
      if (u.uL) gl.uniformMatrix4fv(u.uL, false, LM);
      if (u.uSun) gl.uniform3fv(u.uSun, LDIR);
      if (u.uEye) gl.uniform3fv(u.uEye, V.e);
      if (u.uGrain) gl.uniform1i(u.uGrain, 2);
      if (u.uContact) gl.uniform1i(u.uContact, 3);
      if (u.uSh) gl.uniform1i(u.uSh, 1);
      if (u.uH) gl.uniform1i(u.uH, 0);
      if (u.uUseSh) gl.uniform1f(u.uUseSh, 1);
      return u;
    };
    const things = (u) => {
      for (const f of figs) {
        const m = gm(f.t, f.v);
        gl.uniformMatrix4fv(u.uM, false, model(f));
        if (u.uSel) {
          gl.uniform1f(u.uSel, f === sel ? 1 : 0);
          gl.uniform1f(u.uMat, Fig[f.t].mat || 0);
        }
        gl.bindVertexArray(m.v);
        gl.drawElements(gl.TRIANGLES, m.n, m.type, 0);
      }
      if (!replaying)
        for (const [n, t] of out()) {
          const m = gm("_" + n, 0);
          gl.uniformMatrix4fv(u.uM, false, toolM(t));
          if (u.uSel) {
            gl.uniform1f(u.uSel, 0);
            gl.uniform1f(u.uMat, 0);
            gl.uniform1f(u.uNear, t.held && n != "pour" ? 1.1 : 0);
            gl.uniform1f(u.uUseSh, t.held ? 0 : 1);
          }
          gl.bindVertexArray(m.v);
          gl.drawElements(gl.TRIANGLES, m.n, m.type, 0);
          if (u.uSel) {
            gl.uniform1f(u.uNear, 0);
            gl.uniform1f(u.uUseSh, 1);
          }
        }
    };
    let tab = [0.93, 0.91, 0.87];
    const theme = () => {
      const c = getComputedStyle(document.body)
        .backgroundColor.match(/[\d.]+/g)
        .map(Number);
      tab = c.slice(0, 3).map((v) => (v > 1 || c[0] > 1 ? v / 255 : v));
      dirty = true;
    };
    const draw = () => {
      if (shDirty) {
        updateContact(figs, base, Sand);
        gl.bindTexture(gl.TEXTURE_2D, ht);
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          NX,
          NZ,
          gl.RED,
          gl.FLOAT,
          Sand.h,
        );
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, null);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.viewport(0, 0, SM, SM);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        use(pSandD, LM);
        gl.bindVertexArray(sv);
        gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
        const u = use(pMeshD, LM);
        gl.uniformMatrix4fv(u.uM, false, ID);
        gl.bindVertexArray(tv);
        gl.drawArrays(gl.TRIANGLES, 0, tray.length / 9);
        things(u);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, st);
        gl.activeTexture(gl.TEXTURE0);
        shDirty = false;
      }
      gl.viewport(0, 0, cv.width, cv.height);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      let u = use(pMesh, VP);
      gl.uniform3fv(u.uTab, tab);
      gl.uniformMatrix4fv(u.uM, false, ID);
      gl.uniform1f(u.uSel, 0);
      gl.uniform1f(u.uWood, 1);
      gl.bindVertexArray(tv);
      gl.drawArrays(gl.TRIANGLES, 0, tray.length / 9);
      gl.uniform1f(u.uWood, 0);
      things(u);
      u = use(pSand, VP);
      gl.uniform1f(u.uTone, $("tone").selectedIndex);
      gl.uniform1f(u.uDamp, Sand.damp || 0);
      if (sel) {
        const b = base(sel);
        gl.uniform4f(u.uRing, sel.x, sel.z, b.rr + 0.3, 1);
      } else gl.uniform4f(u.uRing, 0, 0, 0, 0);
      gl.bindVertexArray(sv);
      gl.drawElements(gl.TRIANGLES, ix.length, gl.UNSIGNED_SHORT, 0);
      u = use(pMesh, VP);
      gl.uniformMatrix4fv(u.uM, false, ID);
      gl.uniform1f(u.uWood, 2);
      gl.bindVertexArray(fv);
      gl.drawArrays(gl.TRIANGLES, 0, fl.length / 9);
      if (dots.length) {
        dots.forEach((d, i) => dbuf.set([d.x, d.y, d.z], i * 3));
        gl.bindVertexArray(dv.v);
        gl.bindBuffer(gl.ARRAY_BUFFER, dv.b);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, dbuf);
        u = use(pDot, VP);
        gl.uniform1f(u.uS, cv.height * 0.17);
        gl.drawArrays(gl.POINTS, 0, dots.length);
      }
      dirty = false;
    };

    // --- sound: filtered noise that follows the hand
    let ac,
      gain,
      filt,
      loud = 0,
      sound = false;
    const wake = () => {
      if (!sound || ac) return;
      try {
        ac = new (self.AudioContext || webkitAudioContext)();
        const b = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate),
          d = b.getChannelData(0);
        for (let i = 0; i < d.length; i++)
          d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.random());
        const s = ac.createBufferSource();
        s.buffer = b;
        s.loop = true;
        filt = ac.createBiquadFilter();
        filt.type = "bandpass";
        filt.frequency.value = 2600;
        filt.Q.value = 0.5;
        gain = ac.createGain();
        gain.gain.value = 0;
        s.connect(filt).connect(gain).connect(ac.destination);
        s.start();
        ac.resume?.().catch(() => {});
      } catch {
        ac = null;
      }
    };
    const hiss = () => {
      if (gain)
        gain.gain.setTargetAtTime(
          sound ? loud * 0.09 : 0,
          ac.currentTime,
          0.05,
        );
      loud *= 0.8;
    };

    // --- frame
    const run = (n = 1) => {
      // physics
      if (ptr?.kind == "sand") {
        if (tool == "finger" && !ptr.wait && performance.now() - ptr.tm > 140) {
          ptr.pending = false;
          Sand.dig(ptr.p[0], ptr.p[2], SZ[sz], 0, 0, 0.075);
        }
        if (ptr.wait && performance.now() - ptr.t0 > 320) {
          ptr.wait = null;
          if (tool != "pour") stroke(ptr.p, ptr.p);
        }
        if (!ptr.wait && tool == "pour") {
          const q = ptr.p,
            w = ptr.pp || q,
            r = [0.5, 0.95, 1.5][sz];
          hold(q);
          if (TOOL.pour.a > 0.95) {
            const l = Math.hypot(q[0] - w[0], q[2] - w[2]),
              n = clamp(Math.ceil(l / 0.35), 1, 8),
              top = TOOL.pour.drop || 4;
            for (let i = 1; i <= n; i++)
              Sand.pour(
                w[0] + ((q[0] - w[0]) * i) / n,
                w[2] + ((q[2] - w[2]) * i) / n,
                r,
                0.085 / n ** 0.8,
              );
            loud = 0.8;
            for (let i = 0; i < [6, 11, 18][sz] && dots.length < DOTS; i++) {
              const k = Math.random();
              dots.push({
                x: w[0] + (q[0] - w[0]) * k + (Math.random() - 0.5) * r * 0.7,
                z: w[2] + (q[2] - w[2]) * k + (Math.random() - 0.5) * r * 0.7,
                y: top - Math.random() * 0.5,
                v: 0.04,
                vx: 0,
                vz: 0,
              });
            }
            ptr.pp = q;
          }
        }
        if (!ptr.wait && tool == "dig" && performance.now() - ptr.tm > 140) {
          {
            const t = TOOL.dig;
            if (t.snap) {
              t.cut = Math.min(4, t.cut + 0.03);
              Sand.dig(
                ptr.p[0],
                ptr.p[2],
                0.75 * TS[sz],
                0,
                0,
                0.07,
                t.snap,
                t.cut,
              );
            }
          }
          hold(ptr.p);
          loud = Math.max(loud, 0.3);
        }
      }
      if (pushing && sel) {
        sink(sel, 0.045);
        loud = 0.35;
      }
      if (burying) {
        const f = burying,
          b = base(f);
        if (!figs.includes(f)) burying = null;
        else {
          f.y = Math.max(0, touch(f).y, f.y - 0.06);
          let open = false;
          const w = b.rr + 0.35;
          for (let i = 0; i < 5; i++) {
            const a = Math.random() * 6.283,
              q = Math.sqrt(Math.random()) * w,
              x = clamp(f.x + Math.cos(a) * q, -W / 2, W / 2),
              z = clamp(f.z + Math.sin(a) * q, -D / 2, D / 2);
            Sand.pour(x, z, 0.6, 0.12);
            if (dots.length < DOTS)
              dots.push({ x, z, y: Sand.at(x, z) + 2.2, v: 0.05 });
          }
          for (let a = 0; a < 6.2; a += 0.78)
            for (const q of [0, 0.45, 0.85])
              if (
                Sand.at(
                  f.x + Math.cos(a) * q * b.rr,
                  f.z + Math.sin(a) * q * b.rr,
                ) <
                f.y + b.h * (q > 0.6 ? 0.75 : 1) + 0.08
              )
                open = true;
          loud = 0.7;
          touchd();
          if (!open || ++f.bt > 500) {
            burying = null;
            settle();
            say(
              open
                ? "Covered as high as the sand can go here."
                : "Covered. Use the shovel to uncover it.",
            );
          }
        }
      }
      if (Sand.busy) {
        for (let i = 0; i < 4 && Sand.step(); i++);
        touchd();
      }
      for (let i = dots.length; i--;) {
        const d = dots[i];
        d.v += 0.022;
        d.y -= d.v;
        d.x += d.vx || 0;
        d.z += d.vz || 0;
        const t = d.b ? { y: Sand.at(d.x, d.z) } : topAt(d.x, d.z);
        if (d.y < t.y) {
          if (t.w || (!d.b && Math.random() < 0.35)) {
            const a = t.w
                ? Math.atan2(d.x - t.w.x, d.z - t.w.z) + (Math.random() - 0.5)
                : Math.random() * 6.283,
              k = t.w ? 0.05 + Math.random() * 0.05 : 0.03;
            d.b = 1;
            d.y = t.y;
            d.v = -0.05 - Math.random() * 0.07;
            d.vx = Math.sin(a) * k;
            d.vz = Math.cos(a) * k;
          } else dots.splice(i, 1);
        }
        dirty = true;
      }
      moveTools();
      let busy = Sand.busy;
      if (awake > 0) {
        awake--;
        for (const f of [...figs].sort((a, b) => a.y - b.y))
          if (f !== held && f !== burying) {
            const b = base(f),
              s = bed(f),
              c = touch(f),
              y = Math.max(s, c.y);
            let go = false;
            if (f.kn > 0) {
              f.kn--;
              go = true;
              if (f.pw > 0.45 && Math.hypot(f.vx || 0, f.vz || 0) > 0.04)
                for (const o of figs) {
                  if (o === f || o.kn > 0 || o === held) continue;
                  const q = base(o);
                  if (
                    q.soft ||
                    q.rr > b.rr * 1.6 ||
                    q.rr > 2.2 ||
                    stuck(o) ||
                    apart(f, b, o, q) ||
                    f.y > o.y + q.h ||
                    f.y + b.h < o.y + 0.1
                  )
                    continue;
                  const w =
                      Math.atan2(f.vx, f.vz) + (Math.random() - 0.5) * 0.7,
                    p = f.pw * 0.7;
                  for (const m of restingOn(o))
                    if (!(m.kn > 0) && !stuck(m))
                      fling(m, w + (Math.random() - 0.5) * 0.6, 1.1 * p, p);
                }
            }
            if (f.tl > 0) {
              f.tl = Math.max(0, f.tl - 0.055);
              go = true;
            }
            if (f.vx || f.vz) {
              f.x += f.vx;
              f.z += f.vz;
              const k = f.y > y + 0.03 || f.kn > 0 ? 0.99 : 0.8;
              f.vx *= k;
              f.vz *= k;
              if (
                (f.kn <= 0 &&
                  f.y <= y + 0.03 &&
                  Math.hypot(f.vx, f.vz) < 0.02) ||
                Math.hypot(f.vx, f.vz) < 0.006
              )
                f.vx = f.vz = 0;
              go = true;
            }
            if (f.y > y + 0.004 || f.vy < 0) {
              f.vy = (f.vy || 0) + 0.03;
              f.y -= f.vy;
              if (f.y <= y) {
                f.y = y;
                if (f.vy > 0.2) loud = Math.max(loud, 0.5);
                f.vy = f.vy > 0.22 ? -f.vy * 0.22 : 0;
              }
              go = true;
            } else {
              f.vy = 0;
              const d = Math.hypot(c.x, c.z);
              if (
                c.y > s + 0.03 &&
                (c.n < 2 || d > Math.max(0.5 * b.r, 0.14)) &&
                (f.sl = (f.sl || 0) + 1) < 260
              ) {
                const a =
                  c.n < 2 && d < 0.05 ? f.id * 2.4 : Math.atan2(-c.x, -c.z);
                f.x += Math.sin(a) * 0.05;
                f.z += Math.cos(a) * 0.05;
                go = true;
              }
            }
            if (c.deep && (f.js = (f.js || 0) + 1) < 600) {
              const o = c.deep,
                q = base(o);
              if (
                b.rr < q.rr ||
                (b.rr === q.rr && f.id > o.id) ||
                (f.js > 50 && !(q.soft || b.rr > 2.2))
              ) {
                const a =
                  Math.hypot(f.x - o.x, f.z - o.z) < 0.02
                    ? f.id
                    : Math.atan2(f.x - o.x, f.z - o.z);
                f.x += Math.sin(a) * 0.06;
                f.z += Math.cos(a) * 0.06;
                go = true;
              }
            }
            if (go) {
              inside(f);
              busy = true;
              touchd();
            }
          }
      }
      if (pend && !ptr && !pushing && !burying) {
        quiet = busy ? 0 : quiet + 1;
        if (quiet > 4 || ++pend > 700) flush();
      }
    };
    let frame,
      lastDraw = 0,
      slowFrames = 0;
    // Reduce pixel count only after sustained missed frames. The physics grid,
    // pointer coordinates, saved images and resting view stay full resolution.
    function setScale(next) {
      if (next === scale) return;
      scale = next;
      size(false);
    }
    const graphicsCheck =
      new URLSearchParams(location.search).get("check") === "1"
        ? createGraphicsCheck(cam, () => {
            view();
            dirty = shDirty = true;
          })
        : null;
    const loop = (now) => {
      graphicsCheck?.frame(now, scale);
      if (!replaying) run();
      hiss();
      const elapsed = now - lastDraw;
      if (dirty) {
        slowFrames = elapsed > 35 && elapsed < 300 ? slowFrames + 1 : 0;
        if (slowFrames >= 5 && cv.width * cv.height > 650000) setScale(0.74);
        draw();
        lastDraw = now;
      } else if (scale < 1 && elapsed > 450 && !pts.size) {
        setScale(1);
        draw();
        slowFrames = 0;
      }
      frame = requestAnimationFrame(loop);
    };

    // --- pointing
    const ray = (e) => {
      const b = cv.getBoundingClientRect(),
        x = (((e.clientX - b.left) / b.width) * 2 - 1) * FOV * V.a,
        y = (1 - ((e.clientY - b.top) / b.height) * 2) * FOV;
      return norm([0, 1, 2].map((i) => V.f[i] + V.s[i] * x + V.u[i] * y));
    };
    const hitSand = (d) => {
      const e = V.e;
      let a = Math.max(0, (e[1] - 7) / -d[1]);
      if (d[1] >= -0.01) return null;
      const end = e[1] / -d[1];
      for (; a < end + 0.2; a += 0.12) {
        const x = e[0] + d[0] * a,
          y = e[1] + d[1] * a,
          z = e[2] + d[2] * a,
          on = Math.abs(x) <= W / 2 && Math.abs(z) <= D / 2;
        if (on && y <= Sand.at(x, z)) return [x, y, z, a];
      }
      return null;
    };
    const atY = (d, y) => {
      const a = (y - V.e[1]) / d[1];
      return [V.e[0] + d[0] * a, y, V.e[2] + d[2] * a];
    };
    const hitFig = (d, max) => {
      let best = null,
        bt = max;
      for (const f of figs) {
        const r = R(f),
          b = base(f),
          m = Fig.mesh(f.t, f.v),
          o = [V.e[0] - f.x + b.cx, V.e[1] - f.y + b.lo, V.e[2] - f.z + b.cz];
        let t0 = 0,
          t1 = 1e9;
        for (let a = 0; a < 3; a++) {
          const ax = [r[a * 3], r[a * 3 + 1], r[a * 3 + 2]],
            oo = dot(ax, o) / f.s,
            dd = dot(ax, d) / f.s,
            g = 0.12;
          let p = (m.lo[a] - g - oo) / dd,
            q = (m.hi[a] + g - oo) / dd;
          if (p > q) [p, q] = [q, p];
          t0 = Math.max(t0, p);
          t1 = Math.min(t1, q);
        }
        if (t0 < t1 && t0 < max && f === sel) return f;
        if (t0 < t1 && t0 < bt) {
          bt = t0;
          best = f;
        }
      }
      return best;
    };
    const inside = (f) => {
      const b = base(f),
        q = b.soft ? 0.45 : 0,
        fx = (v, a, b, m) => (b - a > 2 * m ? 0 : clamp(v, -m - a, m - b));
      f.x = fx(f.x, q ? -q : b.x0, q || b.x1, W / 2 - 0.05);
      f.z = fx(f.z, q ? -q : b.z0, q || b.z1, D / 2 - 0.05);
    };
    let swipe = false;
    let ptr = null,
      pushing = false,
      burying = null;
    const pts = new Map();
    // press a figure into the sand; the sand it displaces rises around it
    const sink = (f, k) => {
      const b = base(f),
        y = Math.max(-0.05, touch(f).y, f.y - k);
      if (y < f.y) {
        f.y = y;
        Sand.dig(f.x, f.z, Math.max(0.4, b.r), 0, 0, k * 0.5);
      }
      touchd();
    };
    const near = (e) => {
      const b = cv.getBoundingClientRect();
      let best = null,
        bd = swipe ? 16 : 40;
      for (const f of figs) {
        const h = base(f).h;
        if (f.y + h < Sand.at(f.x, f.z) + 0.02) continue;
        const q = proj([f.x, f.y + h * 0.5, f.z]),
          d = Math.hypot(
            ((q[0] + 1) / 2) * b.width + b.left - e.clientX,
            ((1 - q[1]) / 2) * b.height + b.top - e.clientY,
          );
        if (d < bd) {
          bd = d;
          best = f;
        }
      }
      return best;
    };
    const stroke = (p, q, k) => {
      const dx = q[0] - p[0],
        dz = q[2] - p[2],
        l = Math.hypot(dx, dz),
        ux = l ? dx / l : 0,
        uz = l ? dz / l : 0,
        r =
          k ||
          (tool == "dig"
            ? 0.75 * TS[sz]
            : tool == "smooth"
              ? 0.77 * TS[sz]
              : SZ[sz]),
        T = TOOL[tool] || {};
      if (tool == "rake") {
        if (!l) return;
        const n = k ? 2 : [3, 5, 5][sz],
          sp = k ? 0.5 : [0.6, 0.46, 0.68][sz],
          tr = k ? 0.26 : [0.2, 0.23, 0.32][sz];
        for (let s = 0; s <= l; s += 0.12)
          for (let i = 0; i < n; i++) {
            const o = (i - (n - 1) / 2) * sp;
            Sand.dig(
              p[0] + ux * s - uz * o,
              p[2] + uz * s + ux * o,
              tr,
              ux,
              uz,
              0.09,
            );
          }
      } else {
        const st = r * 0.25;
        for (let s = st * 0.5; s <= l + st * 0.5; s += st) {
          const x = p[0] + ux * s,
            z = p[2] + uz * s;
          if (tool == "dig")
            k
              ? Sand.dig(x, z, r, ux, uz, 0.24)
              : Sand.dig(x, z, r, ux, uz, 0.3, T.snap, T.cut);
          if (tool == "finger") Sand.dig(x, z, r, ux, uz, 0.24);
          if (tool == "smooth") Sand.smooth(x, z, r * 1.5, 0.3);
        }
      }
      if (!k) hold(q);
      loud = Math.min(1, Math.max(loud, 0.25 + l * 1.2));
    };
    const lift = (f, e, dy) => {
      ptr = {
        kind: "fig",
        f,
        dy,
        go: false,
        x: e.clientX,
        y: e.clientY,
        from: f.y,
      };
      pick(f);
    };
    const carry = (e) => {
      const f = ptr.f;
      if (!ptr.go) {
        if (Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) < 6) return;
        ptr.go = true;
        held = f;
      }
      const d = ray({ clientX: e.clientX, clientY: e.clientY + ptr.dy });
      let g = hitSand(d) || atY(d, Sand.DEPTH);
      f.x = g[0];
      f.z = g[2];
      inside(f);
      f.y = support(f, 99) + 0.7;
      f.vy = 0;
      touchd();
    };
    const orbit = () => {
      const a = [...pts.values()];
      return a.length > 1
        ? {
            x: (a[0].x + a[1].x) / 2,
            y: (a[0].y + a[1].y) / 2,
            d: Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y),
            r: Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x),
          }
        : null;
    };
    let ob = null;
    const turn = (dx, dy) => {
      cam.yaw -= dx * 0.007;
      cam.pitch = clamp(cam.pitch + dy * 0.006, 0.22, 1.55);
      moved = true;
      view();
      dirty = true;
    };
    const zoom = (k) => {
      cam.dist = clamp(cam.dist * k, 12, 130);
      moved = true;
      view();
      dirty = true;
    };
    const down = (e) => {
      if (replaying) return;
      $("hint").hidden = true;
      menu(false);
      wake();
      try {
        cv.setPointerCapture(e.pointerId);
      } catch {}
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size > 2 && tool != "hand") {
        ob = null;
        letGo();
        ptr = { kind: "many" };
        for (const q of pts.values()) {
          q.p = hitSand(ray({ clientX: q.x, clientY: q.y }));
          if (q.p && tool != "pour")
            stroke(q.p, q.p, tool === "finger" ? SZ[sz] : 0.55);
        }
        return;
      }
      if (pts.size > 1) {
        if (ptr?.kind == "sand" && !ptr.wait && !ptr.pending) settle();
        drop(false);
        ptr = null;
        letGo();
        ob = orbit();
        ob.x0 = ob.x;
        ob.y0 = ob.y;
        ob.d0 = ob.d;
        return;
      }
      const lifted =
          tool === "finger"
            ? 0
            : e.pointerType == "touch"
              ? tool == "pour"
                ? 84
                : 42
              : e.pointerType == "pen"
                ? 20
                : 0,
        grab = e.button === 2 || tool === "finger" ? null : hitTool(e);
      let d = ray(e),
        s = hitSand(d);
      let f = e.button === 2 ? null : hitFig(d, s ? s[3] + 0.05 : 1e9);
      if (!f && tool == "hand" && e.button !== 2) f = near(e);
      if (grab && tool == "pour" && grab.n != "pour") {
        f = null;
        const g = ray({ clientX: e.clientX, clientY: e.clientY - lifted }),
          p = hitSand(g) || s || atY(d, Sand.DEPTH);
        pick(null);
        ptr = {
          kind: "sand",
          p,
          wait: { tool: grab.n },
          t0: performance.now(),
          tm: performance.now(),
          x: e.clientX,
          y: e.clientY,
          off: [0, -lifted],
          lift: lifted,
        };
        return;
      }
      if (grab && (!f || grab.d < 6)) {
        const t = TOOL[grab.n],
          b = cv.getBoundingClientRect();
        setTool(grab.n);
        pick(null);
        const w = e.pointerType == "touch" ? (grab.n == "pour" ? 84 : 42) : 0,
          q = proj([t.x, t.y, t.z]),
          off = [
            clamp(((q[0] + 1) / 2) * b.width + b.left - e.clientX, -90, 90),
            clamp(((1 - q[1]) / 2) * b.height + b.top - e.clientY, -90, 90),
          ];
        const p = [t.x, t.y, t.z];
        ptr = {
          kind: "sand",
          p,
          wait: { tool: grab.n },
          t0: 1e15,
          tm: performance.now(),
          x: e.clientX,
          y: e.clientY,
          off,
          lift: w,
        };
        return;
      }
      if (lifted && tool != "hand" && !f) {
        const g = ray({ clientX: e.clientX, clientY: e.clientY - lifted }),
          h = hitSand(g);
        if (h) {
          d = g;
          s = h;
        }
      }
      if (e.button === 2 || (!s && !f))
        ptr = { kind: "cam", x: e.clientX, y: e.clientY };
      else if (tool == "hand") {
        if (f) {
          const g = proj([f.x, f.y, f.z]),
            b = cv.getBoundingClientRect();
          lift(f, e, ((1 - g[1]) / 2) * b.height + b.top - e.clientY);
        } else if (swipe) {
          pick(null);
          ptr = {
            kind: "swipe",
            x: e.clientX,
            y: e.clientY,
            t: performance.now(),
            v: 0,
            hit: new Set(),
          };
        } else {
          pick(null);
          ptr = { kind: "cam", x: e.clientX, y: e.clientY };
        }
      } else {
        if (sel) pick(null);
        const p = s || atY(d, Sand.DEPTH);
        ptr = {
          kind: "sand",
          p,
          wait: f,
          // Let a second touch start a pinch before making a dent.
          pending: tool === "finger" && !f,
          t0: performance.now(),
          tm: performance.now(),
          x: e.clientX,
          y: e.clientY,
          off: [0, s && f ? 0 : -lifted],
          lift: lifted,
        };
        if (!f && !ptr.pending) {
          hold(p);
          if (tool != "pour") stroke(p, p);
        }
      }
    };
    const move = (e) => {
      if (!pts.has(e.pointerId)) return;
      {
        const q = pts.get(e.pointerId);
        q.x = e.clientX;
        q.y = e.clientY;
      }
      if (ptr?.kind == "many") {
        const q = pts.get(e.pointerId),
          g = hitSand(ray(e));
        if (g) {
          if (tool == "pour") Sand.pour(g[0], g[2], 0.5, 0.1);
          else if (q.p) stroke(q.p, g, tool === "finger" ? SZ[sz] : 0.55);
        }
        // A finger returning from outside the tray starts a new trail.
        q.p = g;
        return;
      }
      if (pts.size > 1) {
        const o = orbit();
        if (ob && o) {
          if (ob.x0 !== undefined) {
            if (
              Math.hypot(o.x - ob.x0, o.y - ob.y0) < 10 &&
              Math.abs(o.d - ob.d0) < 16
            )
              return;
            ob = o;
            return;
          }
          let r = o.r - ob.r;
          r = Math.atan2(Math.sin(r), Math.cos(r));
          cam.yaw += r;
          turn((o.x - ob.x) * 0.6, (o.y - ob.y) * 0.8);
          zoom(ob.d / Math.max(o.d, 20));
        }
        ob = o;
        return;
      }
      if (ptr?.kind == "swipe") {
        const x = e.clientX - ptr.x,
          y = e.clientY - ptr.y,
          l = Math.hypot(x, y),
          now = performance.now();
        if (l < 4) return;
        ptr.v = ptr.v * 0.4 + (l / Math.max(4, now - ptr.t)) * 0.6;
        if (ptr.v > 0.35) {
          const c = Math.cos(cam.yaw),
            q = Math.sin(cam.yaw),
            th = Math.atan2(x * c + y * q, -x * q + y * c);
          for (let k = 0; k <= l; k += 6) {
            const d = ray({
                clientX: ptr.x + (x * k) / l,
                clientY: ptr.y + (y * k) / l,
              }),
              g = hitSand(d),
              f = hitFig(d, g ? g[3] + 0.05 : 1e9);
            if (f && !ptr.hit.has(f)) {
              for (const o of restingOn(f)) ptr.hit.add(o);
              knock(f, th, clamp(ptr.v, 0.8, 1.8));
            }
          }
        }
        ptr.x = e.clientX;
        ptr.y = e.clientY;
        ptr.t = now;
        return;
      }
      if (!ptr) return;
      if (ptr.kind == "cam") {
        turn(e.clientX - ptr.x, e.clientY - ptr.y);
        ptr.x = e.clientX;
        ptr.y = e.clientY;
      } else if (ptr.kind == "fig") carry(e);
      else if (
        (ptr.wait || ptr.pending) &&
        Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) < 8
      )
        return;
      else {
        const o = ptr.off;
        o[0] *= 0.94;
        o[1] += (-ptr.lift - o[1]) * 0.06;
      }
      if (
        ptr?.kind == "sand" &&
        !(ptr.wait && Math.hypot(e.clientX - ptr.x, e.clientY - ptr.y) < 8)
      )
        for (const q of e.getCoalescedEvents?.().length
          ? e.getCoalescedEvents()
          : [e]) {
          const d = ray({
            clientX: q.clientX + ptr.off[0],
            clientY: q.clientY + ptr.off[1],
          });
          let g = hitSand(d);
          if (!g) {
            g = atY(d, Sand.DEPTH);
            g[0] = clamp(g[0], -W / 2, W / 2);
            g[2] = clamp(g[2], -D / 2, D / 2);
          }
          if (ptr.wait) {
            ptr.wait = null;
            hold(ptr.p);
          }
          ptr.pending = false;
          if (tool != "pour") stroke(ptr.p, g);
          ptr.p = g;
          ptr.tm = performance.now();
        }
    };
    const drop = (m = true) => {
      if (held) {
        held = null;
        if (m) settle();
      }
    };
    // wait for everything to stop moving, then remember this step for Undo and the replay
    const settle = () => {
        pend = 1;
        quiet = 0;
      },
      flush = () => {
        if (!pend) return;
        pend = 0;
        for (const f of figs) f.sl = f.js = 0;
        mark();
        if (sel) pick(sel);
      };
    const up = (e) => {
      if (!pts.delete(e.pointerId)) return;
      ob = null;
      letGo();
      touchd();
      if (!ptr) return;
      if (ptr.kind == "many") {
        if (!pts.size) {
          ptr = null;
          settle();
        }
        return;
      }
      const p = ptr;
      ptr = null;
      if (p.kind == "swipe") {
        if (p.hit.size) settle();
        else say("Swipe quickly across an object to knock it over.");
      } else if (p.kind == "sand") {
        if (p.wait?.tool) {
          setTool(p.wait.tool);
          say(HOW[p.wait.tool]);
        } else if (p.wait) {
          setTool("hand");
          pick(p.wait);
          say("Now drag it to move it.");
        } else {
          if (p.pending) {
            if (e.type !== "pointerup") return;
            stroke(p.p, p.p);
          }
          settle();
        }
      } else if (p.kind == "fig") {
        if (p.go || p.isNew) {
          held = null;
          settle();
        }
      }
    };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("contextmenu", (e) => e.preventDefault());
    cv.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        zoom(Math.exp(e.deltaY * 0.001));
      },
      { passive: false },
    );

    // --- figures: add, change, remove
    const add = (t, x, z, y) => {
      const f = {
        t,
        v: 0,
        x,
        z,
        y: 0,
        yaw: cam.yaw + (Math.random() - 0.5) * 0.5,
        tip: 0,
        s: Fig[t].rock ? 0.75 + Math.random() * 0.65 : 1.2,
        vy: 0,
        id: uid++,
      };
      const same = figs.filter((o) => o.t === t).length;
      if (Fig[t].rock) {
        f.v = (Math.random() * Fig.variantCount) | 0;
        f.yaw = Math.random() * 6.28;
      } else if (Fig[t].a) f.v = ((Fig[t].v0 || 0) + same) % Fig.variantCount;
      figs.push(f);
      inside(f);
      f.y = y ?? support(f, 99) + 1.6;
      touchd();
      return f;
    };
    let lastSelected;
    const pick = (f) => {
      if (!f) lastSelected = null;
      sel = f;
      $("figs").hidden = !f;
      if (f) {
        if (f !== lastSelected) $("figs").scrollLeft = 0;
        lastSelected = f;
        $("customize").hidden = !Fig[f.t].person;
        $("fcol").hidden = !Fig[f.t].a || Fig[f.t].person;
        $("fknk").hidden = f === held || stackOf(f).length < 2;
      }
      dirty = true;
    };
    const act = (fn) => () => {
      if (!sel) return;
      fn(sel);
      touchd();
      if (sel) pick(sel);
      settle();
    };
    const FB = [
      ["customize", "Customize"],
      ["fswipe", "Swipe to knock over"],
      ["fbur", "Lower"],
      ["fcov", "Cover"],
      ["fknk", "Knock over", (f) => knock(f)],
      ["fup", "Lift", (f) => (f.y = support(f, 99) + 0.5)],
      ["fturn", "Turn", (f) => (f.yaw += PI / 6)],
      [
        "ftip",
        "Tip over",
        (f) => {
          f.tip = (f.tip + 1) % 4;
          f.tl = 1;
          f.y += 0.3;
        },
      ],
      ["fbig", "Bigger", (f) => (f.s = Math.min(2.4, f.s * 1.15))],
      ["fsml", "Smaller", (f) => (f.s = Math.max(0.45, f.s / 1.15))],
      ["fcol", "Change look", (f) => (f.v = (f.v + 1) % Fig.variantCount)],
      [
        "fdel",
        "Back to shelf",
        (f) => {
          figs = figs.filter((o) => o !== f);
          pick(null);
        },
      ],
    ];
    $("figs").innerHTML = FB.map(
      ([i, n]) => `<button id="${i}">${n}</button>`,
    ).join("");
    FB.forEach(([i, , fn]) => {
      if (fn) $(i).onclick = act(fn);
    });
    {
      const b = $("fbur");
      let t = 0;
      const go = (e) => {
          wake();
          t = performance.now();
          pushing = true;
        },
        end = () => {
          if (!pushing) return;
          pushing = false;
          if (sel && performance.now() - t < 220) sink(sel, 0.35);
          settle();
        };
      b.onpointerdown = go;
      b.onpointerup = b.onpointerleave = b.onpointercancel = end;
      b.onclick = (e) => {
        if (!e.detail && sel) {
          sink(sel, 0.35);
          settle();
        }
      };
    }
    $("fcov").onclick = () => {
      if (!sel || burying) return;
      wake();
      const f = sel;
      if (base(f).h > 1.7 && base(f).rr * 2 < base(f).h && !(f.tip % 2)) {
        f.tip = 1;
        f.y += 0.3;
      }
      f.bt = 0;
      burying = f;
    };
    const keydown = (e) => {
      if (
        document.querySelector("dialog[open]") ||
        e.target.matches("input,select")
      )
        return;
      if (e.key === "Escape") {
        menu(false);
        $("ask").hidden = $("info").hidden = true;
        pick(null);
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "z") {
        e.preventDefault();
        undo();
      }
      if (
        !sel ||
        e.target.matches("input") ||
        document.activeElement?.closest("#shelf,#cats")
      )
        return;
      const k = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      }[e.key];
      if (k) {
        e.preventDefault();
        const c = Math.cos(cam.yaw),
          s = Math.sin(cam.yaw);
        sel.x += (k[0] * c + k[1] * s) * 0.5;
        sel.z += (-k[0] * s + k[1] * c) * 0.5;
        inside(sel);
        sel.y = support(sel, 99) + 0.3;
        touchd();
        settle();
      }
      if (e.key === "Delete") $("fdel").click();
    };
    addEventListener("keydown", keydown);

    // --- tools and shelf
    const TL = [
      ["hand", "Move"],
      ["finger", "Fingers"],
      ["dig", "Shovel"],
      ["pour", "Bucket"],
      ["smooth", "Smoother"],
      ["rake", "Rake"],
    ];
    $("tools").innerHTML = TL.map(
      ([i, n]) => `<button id="t-${i}"><span>${n}</span></button>`,
    ).join("");
    const tools = () => {
      TL.forEach(([i]) => $("t-" + i).setAttribute("aria-pressed", i === tool));
      $("sizes").hidden = tool == "hand";
      [0, 1, 2].forEach((i) =>
        $("z" + i).setAttribute("aria-pressed", i === sz),
      );
    };
    const setTool = (t) => {
        tool = t;
        if (TOOL[t]?.out) sz = TOOL[t].sz;
        tools();
      },
      HOW = {
        hand: "Drag an object to move it.",
        finger: "Press or drag to dig. Use three fingers for separate trails.",
        dig: "Drag to dig, or hold still to dig a hole.",
        pour: "Hold to pour. Works over objects too.",
        smooth: "Rub to flatten the sand.",
        rake: "Drag to make lines.",
      };
    TL.forEach(
      ([i]) =>
        ($("t-" + i).onclick = () => {
          if (i === tool && (i === "finger" || TOOL[i]?.out)) {
            if (TOOL[i]) TOOL[i].out = false;
            setTool("hand");
            touchd();
            say(i === "finger" ? HOW.hand : "Back on the shelf.");
            return;
          }
          setTool(i);
          if (i != "hand") pick(null);
          say(HOW[i]);
        }),
    );
    [0, 1, 2].forEach(
      (i) =>
        ($("z" + i).onclick = () => {
          sz = i;
          // Picking up a resting tool reads its own size. Resize it now too.
          const t = TOOL[tool];
          if (t?.out) {
            t.sz = sz;
            t.rest = 0;
            touchd();
          }
          tools();
          say(["Small", "Medium", "Large"][i] + " tool");
        }),
    );
    tools();
    const thumbs = {};
    const thumb = (id, customLook) => {
      if (!customLook && thumbs[id]) return thumbs[id];
      const N = Math.min(customLook ? 320 : 128, cv.width, cv.height),
        m = gm(id, customLook ?? Fig[id].v0 ?? 0),
        c = document.createElement("canvas");
      c.width = c.height = N;
      const oV = V,
        oP = VP;
      const mid = [0, 1, 2].map((i) => (m.lo[i] + m.hi[i]) / 2),
        rad = Math.hypot(...[0, 1, 2].map((i) => m.hi[i] - m.lo[i])) / 2,
        e = norm([0.5, 0.42, 1]).map(
          (v, i) => mid[i] + v * rad * (id[0] == "_" ? 4.1 : 4.6),
        );
      V = look(e, mid, [0, 1, 0]);
      VP = mul(persp(0.225, 1, 0.1, 100), V.m);

      gl.viewport(0, 0, N, N);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const u = use(pMesh, VP);
      gl.uniform1f(u.uUseSh, 0);
      gl.uniform1f(u.uWood, 0);
      gl.uniform1f(u.uSel, 0.6);
      gl.uniform1f(u.uMat, Fig[id].mat || 0);
      const q =
          id[0] == "_" && id != "_hand" && id != "_pour" && id != "_smooth"
            ? 0.7
            : 0,
        qc = Math.cos(q),
        qs = Math.sin(q);
      gl.uniformMatrix4fv(u.uM, false, [
        qc,
        -qs,
        0,
        0,
        qs,
        qc,
        0,
        0,
        0,
        0,
        1,
        0,
        mid[0] - qc * mid[0] - qs * mid[1],
        mid[1] + qs * mid[0] - qc * mid[1],
        0,
        1,
      ]);
      gl.bindVertexArray(m.v);
      gl.drawElements(gl.TRIANGLES, m.n, m.type, 0);
      c.getContext("2d").drawImage(cv, 0, cv.height - N, N, N, 0, 0, N, N);
      V = oV;
      VP = oP;
      dirty = true;
      return customLook ? c : (thumbs[id] = c);
    };
    TL.forEach(([i]) =>
      $("t-" + i).prepend(
        i === "finger"
          ? createElement(Pointer, { "aria-hidden": "true" })
          : thumb("_" + i),
      ),
    );
    $("customize").onclick = () => {
      if (!sel || !Fig[sel.t].person) return;
      flush();
      const target = sel;
      editFigure(
        target,
        (look) => thumb(target.t, look),
        (look) => {
          target.v = look;
          inside(target);
          touchd();
          settle();
        },
      );
    };
    let cat = "Animals";
    const shelf = () => {
      $("cats").innerHTML = Fig.cats
        .map(
          (c, i) =>
            `<button id="k${i}" aria-pressed="${c === cat}">${c}</button>`,
        )
        .join("");
      Fig.cats.forEach(
        (c, i) =>
          ($("k" + i).onclick = () => {
            cat = c;
            $("search").value = "";
            shelf();
            $("k" + i).focus({ preventScroll: true });
            $("shelf").scrollLeft = 0;
          }),
      );
      const query = $("search").value.trim().toLowerCase();
      $("shelf").textContent = "";
      for (const id of Fig.ids.filter((i) =>
        query
          ? [Fig[i].name, Fig[i].keywords, Fig[i].cat]
              .join(" ")
              .toLowerCase()
              .includes(query)
          : Fig[i].cat === cat,
      )) {
        const b = document.createElement("button");
        b.id = "s-" + id;
        b.append(thumb(id), Fig[id].name);
        let s = null;
        b.onpointerdown = (e) => {
          s = { x: e.clientX, y: e.clientY };
          wake();
        };
        b.onpointermove = (e) => {
          if (!s || replaying) return;
          if (s.f) {
            carry(e);
            return;
          }
          if (
            s.y - e.clientY > 14 &&
            s.y - e.clientY > Math.abs(e.clientX - s.x) * 0.7
          ) {
            $("hint").hidden = true;
            s.f = add(id, 0, 0);
            setTool("hand");
            held = s.f;
            ptr = { kind: "fig", f: s.f, dy: -24, go: true };
            pick(s.f);
            try {
              b.setPointerCapture(e.pointerId);
            } catch {}
            carry(e);
          }
        };
        const end = () => {
          if (s?.f) {
            held = null;
            ptr = null;
            settle();
            b.skip = true;
            setTimeout(() => (b.skip = false), 60);
          }
          s = null;
        };
        b.onpointerup = end;
        b.onpointercancel = end;
        b.onclick = () => {
          if (b.skip || replaying) return;
          $("hint").hidden = true;
          let x = 0,
            z = 0;
          const w0 = ((m) =>
            Math.max(m.hi[0] - m.lo[0], m.hi[2] - m.lo[2]) * 0.62)(
            Fig.mesh(id, Fig[id].v0 || 0),
          );
          for (let i = 0; i < 140; i++) {
            const r = 0.75 * Math.sqrt(i),
              a = i * 2.4;
            x = Math.cos(a) * r;
            z = Math.sin(a) * r;
            if (
              Math.abs(x) < W / 2 - w0 &&
              Math.abs(z) < D / 2 - w0 &&
              !figs.some(
                (o) => Math.hypot(o.x - x, o.z - z) < base(o).rr + w0 + 0.25,
              )
            )
              break;
          }
          const f = add(id, x, z);
          setTool("hand");
          pick(f);
          settle();
          say("Drag it to move it.");
        };
        $("shelf").append(b);
      }
      if (!$("shelf").children.length) $("shelf").textContent = "No matches";
      if (!query && cat == Fig.cats[0]) {
        const b = document.createElement("button"),
          c = document.createElement("canvas");
        b.id = "s-handful";
        c.width = c.height = 128;
        const g = c.getContext("2d");
        [
          ["rock", 0, 0],
          ["polish", 60, 4],
          ["river", 4, 58],
          ["white", 58, 62],
          ["moss", 30, 30],
        ].forEach(([i, x, y]) => g.drawImage(thumb(i), x, y, 68, 68));
        b.append(c, "Handful");
        $("shelf").prepend(b);
        b.onclick = () => {
          if (replaying) return;
          $("hint").hidden = true;
          const R = Fig.ids.filter(
              (i) => Fig[i].rock && !["geode", "gem", "peb"].includes(i),
            ),
            X = (Math.random() - 0.5) * 14,
            Z = (Math.random() - 0.5) * 8;
          for (let i = 0; i < 9; i++) {
            const q = Math.sqrt(i) * 0.95,
              f = add(
                R[(Math.random() * R.length) | 0],
                X + Math.cos(i * 2.4) * q,
                Z + Math.sin(i * 2.4) * q,
              );
            f.y += i * 0.35;
            f.s *= 0.85;
          }
          setTool("hand");
          pick(null);
          settle();
          say("A handful of rocks. Drag any of them.");
        };
      }
      dirty = true;
    };

    // --- menu, history, replay
    const menu = (o) => {
      $("menu").hidden = !o;
      $("more").setAttribute("aria-expanded", o);
    };
    $("more").onclick = () => menu($("menu").hidden);
    const navigateHistory = (direction) => {
      if (replaying) return;
      flush();
      const snapshot = direction === "undo" ? hist.undo() : hist.redo();
      if (snapshot) {
        load(snapshot);
        bar();
      }
    };
    const undo = () => navigateHistory("undo");
    $("undo").onclick = undo;
    $("redo").onclick = () => navigateHistory("redo");
    const say = (t) => {
      $("hint").textContent = t;
      $("hint").hidden = false;
      clearTimeout(say.t);
      say.t = setTimeout(() => ($("hint").hidden = true), 2600);
    };
    $("view").onclick = () => {
      vi = (vi + 1) % 3;
      cam.pitch = VIEWS[vi][1];
      cam.yaw = (Math.round(cam.yaw / (PI / 2)) * PI) / 2;
      fit();
      say(VIEWS[vi][0]);
    };
    $("damp").onclick = () => {
      const on = !Sand.damp;
      Sand.setDamp(on);
      $("damp").setAttribute("aria-pressed", on);
      touchd();
    };
    const syncSwipe = () => {
      for (const id of ["swipe", "fswipe"])
        $(id).setAttribute("aria-pressed", swipe);
    };
    $("fswipe").onclick = $("swipe").onclick = () => {
      swipe = !swipe;
      syncSwipe();
      if (swipe) setTool("hand");
      menu(false);
      say(
        swipe
          ? "Swipe on: with Move chosen, start on the sand and swipe through."
          : "Swipe off.",
      );
    };
    $("sound").onclick = () => {
      sound = !sound;
      $("sound").setAttribute("aria-pressed", sound);
      wake();
    };
    let pendingScene;
    function askToReplace(scene) {
      pendingScene = scene;
      $("yes").textContent = scene === "example" ? "Load example" : "New tray";
      menu(false);
      $("ask").hidden = false;
      $("yes").focus();
    }
    $("fresh").onclick = () => askToReplace("empty");
    $("demo").onclick = () => askToReplace("example");
    $("no").onclick = () => ($("ask").hidden = true);
    $("yes").onclick = () => {
      $("ask").hidden = true;
      Sand.fresh();
      figs = [];
      for (const t of Object.values(TOOL)) t.out = t.held = false;
      pend = 0;
      pick(null);
      pts.clear();
      held = ptr = ob = null;
      pushing = false;
      $("search").value = "";
      cat = "Animals";
      sound = false;
      swipe = false;
      $("sound").setAttribute("aria-pressed", false);
      syncSwipe();
      shelf();
      $("shelf").scrollLeft = 0;
      $("home").click();
      $("hint").hidden = true;

      dots.length = 0;
      burying = null;
      Sand.busy = false;
      hist.reset(save());
      if (pendingScene === "example") example();
      setTool("hand");
      bar();
      touchd();
    };
    $("help").onclick = () => {
      menu(false);
      $("info").hidden = false;
      $("ok").focus();
    };
    $("ok").onclick = () => ($("info").hidden = true);
    let pt = 0;
    const show = (i) => {
        load(hist.at(i));
        $("seek").value = i;
      },
      stop = () => {
        clearInterval(pt);
        pt = 0;
        $("pp").textContent = "Play";
      };
    const play = () => {
      if (pt) return stop();
      if (+$("seek").value >= hist.length - 1) show(0);
      $("pp").textContent = "Pause";
      pt = setInterval(() => {
        const i = +$("seek").value + 1;
        if (i >= hist.length) return stop();
        show(i);
        if (i === hist.length - 1) stop();
      }, 650);
    };
    const mode = (o) => {
      replaying = o;
      for (const id of ["fresh", "demo", "redo", "replay"]) $(id).disabled = o;
      $("play").hidden = !o;
      $("lib").hidden = o;
      pick(null);
      $("tools").hidden = o;
      $("sizes").hidden = o || tool == "hand";
      $("undo").disabled = o;
      if (!o) bar();
    };
    $("replay").onclick = () => {
      flush();
      menu(false);
      mode(true);
      $("seek").max = hist.length - 1;
      show(0);
      play();
    };
    $("seek").oninput = () => {
      stop();
      load(hist.at(+$("seek").value));
    };
    $("pp").onclick = play;
    $("pdone").onclick = () => {
      stop();
      load(hist.at(hist.length - 1));
      mode(false);
    };

    // Optional example scene
    const example = () => {
      const P = (...a) => {
        for (let i = 0; i < a.length - 1; i++)
          stroke([a[i][0], 0, a[i][1]], [a[i + 1][0], 0, a[i + 1][1]]);
      };
      tool = "dig";
      // Shape a broad, gently scalloped cove for the example sailboat.
      for (let j = 0; j < NZ; j++)
        for (let i = 0; i < NX; i++) {
          const x = i * CELL - W / 2 + 7,
            z = j * CELL - D / 2 - 4.4;
          const d =
            Math.hypot(x * 0.61, z) +
            0.21 * Math.sin(x * 1.23 + z) +
            0.14 * Math.sin(z * 2 - x * 0.86);
          if (d < 5)
            Sand.h[j * NX + i] =
              Math.max(0, Math.min(Sand.h[j * NX + i], (d - 1.96) * 0.54)) +
              0.32 * Math.exp(-((d - 4.12) ** 2) * 1.8);
        }
      sz = 1;
      tool = "smooth";
      P([-12, 1], [-7, 2.2], [-2, 3.5]);
      for (let i = 0; i < 70; i++) Sand.pour(9, -4.6, 2.4, 0.05);
      tool = "rake";
      for (const o of [0, 2.9])
        P([1 + o, 8], [3 + o, 5], [7 + o, 4], [12 + o, 5.5]);
      tool = "dig";
      for (let i = 0; i < 260 && Sand.step(); i++);
      mark();
      const A = (t, x, z, yaw = 0, s = 1, v = 0) => {
        const f = add(t, x, z);
        f.yaw = yaw;
        f.s = s;
        f.v = v;
        f.y = support(f, 99);
        mark();
      };
      const q = cam.yaw;
      A("castle", 9, -5, q - 0.28, 1.25);
      A("dragon", 1.5, -4.5, q + 0.7, 1.15);
      A("oak", -11.5, -5.5, 0, 1.1);
      A("pine", -8.5, -7, 0, 1);
      A("boat", -7, 4.55, 1.18 + q, 1.03);
      A("woman", -3, -0.6, q + 0.4, 1.2, 3);
      A("boy", -1.3, 0.4, q + 0.2, 1.2, 3);
      A("fox", 1, 2.1, q - 0.5, 1.45);
      A("fence", 5.5, 0.2, q + 0.2);
      A("chest", 11.6, 1.7, q - 0.3, 0.9);
      chestDown();
      [
        ["moss", -11.8, 8.2, 1.2],
        ["river", -1.4, 7.6, 1],
        ["polish", -0.2, 8.3, 0.9],
        ["band", -2.2, 8.7, 0.9],
        ["white", 4.6, -7.6, 1.1],
        ["rock", 12.9, 7.6, 1.2],
        ["gem", 5.6, -8.2, 1],
        ["grass", -12.9, 1.6, 1.1],
        ["shell", 1.2, 7.4, 0.9],
      ].forEach((a, i) => A(a[0], a[1], a[2], i * 1.3, a[3], i % 5));
      for (const t of Object.values(TOOL)) t.out = t.held = false;
    };
    const chestDown = () => {
      const f = figs[figs.length - 1];
      f.y -= 0.45;
      mark();
    };
    size();
    theme();

    if (recovery) {
      load(recovery.snapshot);
      Object.assign(cam, recovery.cam);
      moved = true;
      view();
      vi = recovery.vi;
      sound = recovery.sound;
      swipe = recovery.swipe;
      cat = recovery.cat;
      mode(false);
      say("Graphics restored. Your tray is ready.");
    } else {
      hist.reset(save());
      if (location.hash === "#example") example();
      say("Drag empty sand to look around. Pinch or scroll to zoom.");
    }
    syncSwipe();
    setTool("hand");
    $("home").onclick = () => {
      cam.yaw = cv.width < cv.height * 0.95 ? PI / 2 : 0;
      vi = 0;
      cam.pitch = 0.95;
      moved = false;
      fit();
    };
    $("plus").onclick = () => zoom(0.83);
    $("minus").onclick = () => zoom(1.2);
    $("cover").onclick = () => {
      menu(false);
      stop();
      $("privacy").showModal();
    };
    $("save").onclick = () => $("export").showModal();
    $("download").onclick = () => {
      pick(null);
      setScale(1);
      draw();
      const link = document.createElement("a");
      link.download = "sandscape.png";
      link.href = cv.toDataURL();
      link.click();
    };
    $("search").oninput = () => {
      shelf();
      $("shelf").scrollLeft = 0;
    };
    $("tone").onchange = () => {
      dirty = true;
    };

    shelf();
    bar();
    const observer = new ResizeObserver(size);
    observer.observe(cv);
    cv.addEventListener(
      "webglcontextlost",
      (event) => {
        event.preventDefault();
        document.querySelector("dialog[open]:not(#privacy)")?.close();
        cancelAnimationFrame(frame);
        graphicsCheck?.dispose();
        stop();
        clearTimeout(say.t);
        observer.disconnect();
        removeEventListener("keydown", keydown);
        ac?.close();
        const snapshot = replaying ? hist.at(hist.length - 1) : save();
        if (!replaying && (pend || ptr || burying)) hist.record(snapshot);
        const state = { snapshot, cam, vi, cat, sound, swipe };
        $("hint").hidden = false;
        $("hint").textContent =
          "Waiting for graphics to recover. Keep this tab open.";
        document.body.inert = true;
        cv.addEventListener(
          "webglcontextrestored",
          () => {
            // Replace the old event target and rebuild all context-specific GPU handles.
            cv.replaceWith(cv.cloneNode(false));
            document.body.inert = false;
            startSession(hist, state);
          },
          { once: true },
        );
      },
      { once: true },
    );
    frame = requestAnimationFrame(loop);
  }
}
startSession();
