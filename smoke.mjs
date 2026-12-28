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
    viewport: { width: 1080, height: 810 },
  });
  p.setDefaultTimeout(30000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForSelector("#s-fox");
  const tap = (id) => p.locator("#" + id).tap();
  const shot = () => p.locator("#c").screenshot({ timeout: 30000 });
  const start = await shot();
  await tap("s-fox");
  await tap("fbig");
  await tap("fturn");
  await tap("undo");
  await tap("redo");
  await tap("view");
  const above = await shot();
  assert(!above.equals(start));
  await tap("home");
  await tap("t-dig");
  await p.mouse.move(410, 360);
  await p.mouse.down();
  await p.mouse.move(540, 410, { steps: 4 });
  await p.mouse.up();
  await tap("t-hand");
  await p.mouse.move(300, 250);
  await p.mouse.down();
  await p.mouse.move(375, 265, { steps: 2 });
  await p.mouse.up();
  const [file] = await Promise.all([p.waitForEvent("download"), tap("save")]);
  assert.equal(file.suggestedFilename(), "sandscape.png");
  await tap("more");
  await tap("fresh");
  await tap("yes");
  assert(await p.locator("#undo").isDisabled());
  await p.setViewportSize({ width: 810, height: 1080 });
  await tap("k1");
  await tap("s-woman");
  assert(await p.locator("#figs").isVisible());
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
