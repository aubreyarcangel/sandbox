import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({ preview: { host: "127.0.0.1" } });
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const p = await browser.newPage({ hasTouch: true });
  p.setDefaultTimeout(4500);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForSelector("#grid img");
  for (const [width, height] of [
    [1280, 800],
    [390, 844],
    [810, 1080],
    [1080, 810],
  ]) {
    await p.setViewportSize({ width, height });
    assert.equal(await p.locator("#grid img").count(), 25);
    const rect = await p.locator("#tray").boundingBox();
    assert(rect.width > 300 && rect.height > 300);
  }
  await p.locator("#grid button").first().tap();
  await p.touchscreen.tap(350, 325);
  await p.locator("[title=Larger]").tap();
  await p.locator("#undo").tap();
  await p.locator("#redo").tap();
  const pixels = () =>
    p
      .locator("#tray")
      .evaluate((el) =>
        Array.from(el.getContext("2d").getImageData(600, 450, 1, 1).data),
      );
  const before = await pixels();
  await p.locator("[title=Water]").tap();
  await p.locator("#tray").tap();
  assert.notDeepEqual(await pixels(), before);
  await p.locator("#undo").tap();
  assert.deepEqual(await pixels(), before);
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    p.locator("#save").tap(),
  ]);
  assert.equal(file.suggestedFilename(), "sandscape.png");
  p.on("dialog", (d) => d.accept());
  await p.locator("#clear").tap();
  assert(await p.locator("#undo").isDisabled());
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  server.httpServer.close();
}
