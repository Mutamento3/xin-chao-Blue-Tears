import { chromium } from "playwright-core";
import { pathToFileURL } from "node:url";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

const browser = await chromium.launch({ channel: "chrome", args: ["--enable-unsafe-swiftshader"] });
async function run(file, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 }, reducedMotion: "reduce" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  await page.addInitScript(() => {
    const nativeFrame = window.requestAnimationFrame.bind(window);
    window.Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : [1792251896000])); }
      static now() { return 1792251896000; }
    };
    let seed = 42, time = 0, queue = [];
    Math.random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296);
    performance.now = () => time;
    window.requestAnimationFrame = callback => queue.push(callback);
    window.tick = () => {
      time += 16;
      queue.splice(0).forEach(callback => callback(time));
      return new Promise(resolve => nativeFrame(() => nativeFrame(() => resolve())));
    };
  });
  try {
    await page.goto(pathToFileURL(file).href);
    await page.addStyleTag({content: "* { animation: none !important; transition: none !important; }"});
    const hashes = [];
    const capture = async () => {
      await page.evaluate(() => window.tick());
      assert.deepEqual(errors, []);
      const pixels = await page.screenshot();
      hashes.push(createHash("sha256").update(pixels).digest("hex"));
    };
    await capture();
    assert.ok(await page.evaluate(() => {
      const gl = document.querySelector("#ocean-canvas").getContext("webgl");
      return gl && gl.getParameter(gl.CURRENT_PROGRAM) && gl.getError() === gl.NO_ERROR;
    }));
    assert.equal(await page.locator(".metric-row").count(), 16);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const click = id => page.evaluate(id => document.getElementById(id).click(), id);
    const menu = async id => { await click("more-btn"); await click(id); };
    await menu("daynight-btn");
    assert.ok(await page.evaluate(() => document.body.classList.contains("night-mode")));
    await capture();
    assert.notEqual(hashes[0], hashes[1]);
    await menu("daynight-btn");
    const frame = await page.locator("#phone-frame").boundingBox();
    const row = await page.locator(".metric-row").nth(6).boundingBox();
    const y = row.y + row.height / 2;
    await page.mouse.move(frame.x + frame.width * .2, y);
    await page.mouse.down();
    await page.mouse.move(frame.x + frame.width * .75, y);
    await page.mouse.up();
    assert.ok(parseInt(await page.locator(".metric-val").nth(6).textContent()) > 70);
    await capture();
    await menu("sand-pen-btn");
    await page.mouse.move(frame.x + frame.width * .91, frame.y + frame.height * .53);
    await page.mouse.down();
    await page.mouse.move(frame.x + frame.width * .93, frame.y + frame.height * .61, {steps: 8});
    await page.mouse.up();
    await capture();
    await menu("daynight-btn");
    await capture();
    await click("hit-bottle-1");
    await capture();
    await click("close-note-btn");
    await menu("timeline-btn");
    assert.equal(await page.locator("#timeline-overlay").getAttribute("aria-hidden"), "false");
    await capture();
    await click("timeline-close-btn");
    await click("onoff-btn");
    assert.equal(await page.locator("#onoff-text").textContent(), "OFF");
    await menu("clock-btn");
    assert.ok(await page.locator("#clock-dropdown.open").count());
    await menu("refresh-btn");
    await capture();
    return hashes;
  } finally { await page.close(); }
}
try {
  for (const width of [375, 768, 1024, 1440]) {
    const current = await run("index.html", width);
    if (process.argv[2]) assert.deepEqual(current, await run(process.argv[2], width));
    console.log(width, current.length, "states passed");
  }
} finally { await browser.close(); }
