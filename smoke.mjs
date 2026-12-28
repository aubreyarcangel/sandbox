import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 1080, height: 810 },
  });
  p.setDefaultTimeout(30000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForSelector("#s-fox");
  const tap = (id) => p.locator("#" + id).tap();
  // Hiding the hint on first touch must not count as a camera change.
  await p.addStyleTag({ content: "#hint { visibility: hidden }" });
  const shot = () => p.locator("#c").screenshot({ timeout: 30000 });
  const start = await shot();
  const client = await p.context().newCDPSession(p);
  async function pinch(selector) {
    const box = await p.locator(selector).boundingBox();
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    for (const gap of [25, 35, 50, 70, 95]) {
      await client.send("Input.dispatchTouchEvent", {
        type: gap === 25 ? "touchStart" : "touchMove",
        touchPoints: [
          { x: x - gap, y },
          { x: x + gap, y },
        ],
      });
    }
    await client.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    assert.equal(await p.evaluate(() => visualViewport.scale), 1);
  }
  await pinch("header");
  assert(
    start.equals(await shot()),
    "Header pinch should leave the tray unchanged",
  );
  await pinch("#c");
  await p.waitForTimeout(300);
  assert(
    !start.equals(await shot()),
    "Pinching the tray should change its view",
  );
  await tap("home");
  await tap("s-fox");
  const pressed = async (id) =>
    (await p.locator("#" + id).getAttribute("aria-pressed")) === "true";
  await tap("fswipe");
  assert(await pressed("swipe"));
  await tap("fswipe");
  assert(!(await pressed("swipe")));
  await tap("fbig");
  await tap("fturn");
  await tap("undo");
  await tap("redo");
  await p.evaluate(() => {
    const canvas = document.querySelector("#c");
    const ext = canvas.getContext("webgl2").getExtension("WEBGL_lose_context");
    canvas.addEventListener(
      "webglcontextlost",
      () => setTimeout(() => ext.restoreContext(), 100),
      { once: true },
    );
    canvas.dataset.original = "true";
    window.originalCanvas = canvas;
    ext.loseContext();
  });
  await p.waitForFunction(
    () =>
      window.originalCanvas &&
      document.querySelector("#c") !== window.originalCanvas &&
      !document.body.inert,
  );
  assert(await p.locator("#undo").isEnabled());
  await tap("undo");
  await tap("redo");
  await tap("view");
  const above = await shot();
  assert(!above.equals(start));
  await tap("home");
  await tap("t-dig");
  await tap("z2");
  await p.mouse.move(410, 360);
  await p.mouse.down();
  await p.mouse.move(540, 410, { steps: 4 });
  await p.mouse.up();
  await tap("z0");
  await p.touchscreen.tap(540, 410);
  assert(
    await pressed("z0"),
    "Picking up the shovel should keep the smaller size",
  );
  await tap("t-hand");
  await p.mouse.move(300, 250);
  await p.mouse.down();
  await p.mouse.move(375, 265, { steps: 2 });
  await p.mouse.up();
  await tap("cover");
  assert(await p.locator("#privacy").isVisible());
  assert.equal(
    await p
      .locator("#privacy")
      .evaluate((el) => getComputedStyle(el, "::backdrop").backgroundColor),
    "rgb(238, 233, 223)",
  );
  await tap("resume");
  await tap("save");
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    tap("download"),
  ]);
  assert.equal(file.suggestedFilename(), "sandscape.png");
  await p.locator("#search").fill("fox");
  await tap("more");
  await tap("fresh");
  await tap("yes");
  assert(await p.locator("#undo").isDisabled());
  assert.equal(await p.locator("#search").inputValue(), "");
  assert(await p.locator("#s-bear").isVisible());
  await p.setViewportSize({ width: 810, height: 1080 });
  await tap("t-finger");
  await tap("z1");
  await pinch("#c");
  await tap("home");
  assert(await p.locator("#undo").isDisabled(), "Pinching should not dig");
  const flat = await shot();
  const tray = await p.locator("#c").boundingBox();
  const point = { x: tray.x + tray.width / 2, y: tray.y + tray.height / 2 };
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  });
  await p.waitForTimeout(500);
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [{ ...point, x: point.x + 80 }],
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await p.waitForSelector("#undo:enabled");
  assert(!flat.equals(await shot()), "A finger should leave a trail");
  assert(await pressed("t-finger"));
  await tap("undo");
  const fingers = [-80, 0, 80].map((dx) => ({ ...point, x: point.x + dx }));
  await client.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: fingers,
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: fingers.map(({ x, y }) => ({ x, y: y + 80 })),
  });
  await client.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });
  await p.waitForSelector("#undo:enabled");
  assert(!flat.equals(await shot()), "Three fingers should move sand");
  await tap("undo");
  assert(
    await p.locator("#undo").isDisabled(),
    "One undo clears all three trails",
  );
  await tap("k1");
  await tap("s-woman");
  assert(await p.locator("#figs").isVisible());
  await tap("customize");
  await p.getByRole("button", { name: "Very dark brown" }).tap();
  await p.locator("#appearance select").first().selectOption("curls");
  await tap("applyLook");
  await tap("undo");
  await tap("redo");
  await tap("k7");
  await tap("s-trans");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
