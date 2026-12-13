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
      const gl = document.querySelector("canvas.sea").getContext("webgl");
      return gl && gl.getParameter(gl.CURRENT_PROGRAM) && gl.getError() === gl.NO_ERROR;
    }));
    assert.equal(await page.locator(".row").count(), 16);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const act = name => page.evaluate(name => document.querySelector(`.acts [data-act=${name}]`).click(), name);
    await act("night");
    assert.ok(await page.evaluate(() => document.getElementById("stage").classList.contains("night")));
    await capture();
    assert.notEqual(hashes[0], hashes[1]);
    await act("night");
    const frame = await page.locator("#stage").boundingBox();
    const row = await page.locator(".row").nth(6).boundingBox();
    const y = row.y + row.height / 2;
    await page.mouse.move(frame.x + frame.width * .2, y);
    await page.mouse.down();
    await page.mouse.move(frame.x + frame.width * .75, y);
    await page.mouse.up();
    assert.ok(parseInt(await page.locator(".row .val").nth(6).textContent()) > 70);
    await capture();
    await act("keep");
    await page.mouse.move(frame.x + frame.width * .91, frame.y + frame.height * .53);
    await page.mouse.down();
    await page.mouse.move(frame.x + frame.width * .93, frame.y + frame.height * .61, {steps: 8});
    await page.mouse.up();
    await capture();
    await act("night");
    await capture();
    assert.equal(await page.locator(".relic").count(), 3);
    await page.evaluate(() => document.querySelector(".relic").click());
    assert.ok(await page.locator(".billet.open").count());
    await capture();
    await page.evaluate(() => document.querySelector(".billet").click());
    await act("chron");
    assert.equal(await page.locator(".chron").getAttribute("aria-hidden"), "false");
    assert.ok(await page.locator(".events li").count() > 3);
    await capture();
    await page.evaluate(() => document.querySelector(".chron [data-act=chron]").click());
    await act("power");
    await page.evaluate(() => window.tick());
    assert.equal(await page.locator(".power b").textContent(), "OFF");
    assert.equal(await page.locator(".row .val").first().textContent(), "—");
    assert.equal(await page.locator(".relic").count(), 0);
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
