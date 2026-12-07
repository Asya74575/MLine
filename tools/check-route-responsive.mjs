import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const site = fileURLToPath(new URL('../', import.meta.url));
const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Warsaw' }).format(new Date());
const output = process.env.CONTACTS_ROUTE_REVIEW || path.join(site, 'review', date, 'responsive-route');
const sizes = [[320, 640], [390, 844], [430, 932], [600, 900], [768, 1024], [1024, 768], [1279, 800], [1280, 800], [1536, 864], [1920, 1080]];
const measureMotion = process.argv.includes('--motion');
const fallbackOnly = process.argv.includes('--fallbacks');
const requested = process.argv.slice(2).filter(arg => !arg.startsWith('--')).map(Number);
const selected = sizes.filter(([width]) => !requested.length || requested.includes(width));
const contentTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript'], ['.css', 'text/css'],
  ['.svg', 'image/svg+xml'], ['.webp', 'image/webp'], ['.png', 'image/png'], ['.jpg', 'image/jpeg'],
  ['.woff', 'font/woff'], ['.woff2', 'font/woff2'],
]);

const server = createServer(async (request, response) => {
  const relative = decodeURIComponent(new URL(request.url, 'http://127.0.0.1').pathname);
  const filename = path.resolve(site, '.' + relative);
  const fromSite = path.relative(site, filename);
  if (!fromSite || fromSite.startsWith('..') || path.isAbsolute(fromSite)) return response.writeHead(404).end();
  try {
    const data = await readFile(filename);
    response.writeHead(200, { 'Content-Type': contentTypes.get(path.extname(filename)) || 'application/octet-stream' });
    response.end(data);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;

async function open(page) {
  await page.goto(origin + '/contacts.html', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.locator('.fly__track').evaluate(track => {
    window.scrollTo({ top: scrollY + track.getBoundingClientRect().top + 2, behavior: 'instant' });
  });
}

async function goToProgress(page, progress) {
  await page.locator('.fly__track').evaluate((track, progress) => {
    const bounds = track.getBoundingClientRect();
    const stage = track.querySelector('.fly__stage');
    const distance = bounds.height - stage.offsetHeight;
    window.scrollTo({ top: scrollY + bounds.top + Math.min(distance - 1, Math.max(2, distance * progress)), behavior: 'instant' });
  }, progress);
  try {
    await page.waitForFunction(progress => {
      const track = document.querySelector('.fly__track');
      const stage = track.querySelector('.fly__stage');
      const bounds = track.getBoundingClientRect();
      const distance = bounds.height - stage.offsetHeight;
      const offset = Math.min(distance - 1, Math.max(2, distance * progress));
      if (Math.abs(bounds.top + offset) > 2) {
        window.scrollTo({ top: scrollY + bounds.top + offset, behavior: 'instant' });
      }
      return Math.abs(window.__flyView.info().progress - progress) < 0.003;
    }, progress, { polling: 150, timeout: 12000 });
  } catch (error) {
    const current = await page.evaluate(() => ({
      visibility: document.visibilityState, scrollY, top: document.querySelector('.fly__track').getBoundingClientRect().top,
      className: document.querySelector('.contacts-route').className, info: window.__flyView.info(),
    }));
    throw new Error('Progress ' + progress + ': ' + JSON.stringify(current), { cause: error });
  }
}

function collect() {
  const scene = window.__flyView;
  const stage = document.querySelector('.fly__stage');
  const box = stage.getBoundingClientRect();
  const header = document.querySelector('.header').getBoundingClientRect();
  const guide = document.querySelector('.fly__guide').getBoundingClientRect();
  const stop = document.querySelector('.fly__step.is-on').getBoundingClientRect();
  const controls = document.querySelector('.fly__controls').getBoundingClientRect();
  const skip = document.querySelector('.fly__skip');
  const panel = document.querySelector('.fly__panel');
  const path = scene.route();
  const overflow = document.documentElement.scrollWidth - innerWidth;
  const gl = stage.querySelector('.fly__canvas').getContext('webgl2');
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const labelBounds = [...document.querySelectorAll('.fly__labels .fl:not(.is-off)')].map(el => {
    const rect = el.getBoundingClientRect();
    return { text: el.textContent, x: rect.left, y: rect.top, right: rect.right, bottom: rect.bottom };
  });
  return {
    ...scene.info(), marker: scene.marker(), overflow, labelBounds,
    hardware: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),
    gutter: box.left, containerGutter: document.querySelector('.contacts-requisites__card').getBoundingClientRect().left,
    scene: { left: box.left, top: box.top, right: box.right, bottom: box.bottom },
    headerBottom: header.bottom, guideTop: guide.top, controlTop: controls.top, stopBottom: stop.bottom,
    path: { left: Math.min(...path.map(p => p[0])), right: Math.max(...path.map(p => p[0])),
      top: Math.min(...path.map(p => p[1])), bottom: Math.max(...path.map(p => p[1])) },
    skipVisible: skip.checkVisibility(),
    panelOnScene: panel.parentElement === stage,
  };
}

async function rotate(page, width, original) {
  const useTouch = width <= 1024;
  const area = await page.locator('.fly__view').boundingBox();
  const x = Math.round(area.x + area.width * 0.32);
  const y = Math.round(area.y + area.height * 0.34);
  if (useTouch) {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
    for (let i = 1; i <= 5; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + i * 14, y }] });
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 75, y, { steps: 6 });
    await page.mouse.up();
  }
  const back = page.locator('.fly__back');
  await back.waitFor({ timeout: 8000 });
  await page.waitForFunction(old => window.__flyView.info().camera.some((value, i) => Math.abs(value - old[i]) > 5), original);
  assert.equal(await back.evaluate(el => el.parentElement.classList.contains('fly__controls')), width < 1280);
  await back.click();
  await back.waitFor({ state: 'hidden' });
  await page.waitForFunction(old => window.__flyView.info().camera.every((value, i) => Math.abs(value - old[i]) < 3), original);
}

async function scrollTimings(page) {
  await goToProgress(page, 0);
  await page.waitForTimeout(1400);
  return page.evaluate(() => new Promise(resolve => {
    const track = document.querySelector('.fly__track');
    const top = scrollY + track.getBoundingClientRect().top;
    const distance = track.offsetHeight - track.querySelector('.fly__stage').offsetHeight;
    const intervals = [];
    const pauses = [];
    const tasks = [];
    const observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(entry => ({
      start: entry.startTime, duration: entry.duration,
    }))));
    observer.observe({ type: 'longtask' });
    let start, previous;
    function frame(time) {
      start ??= time;
      if (previous !== undefined) {
        const interval = time - previous;
        intervals.push(interval);
        if (interval > 50) pauses.push({
          interval, start: previous, at: time, progress: window.__flyView.info().progress,
          visibility: document.visibilityState,
        });
      }
      previous = time;
      const progress = Math.min(1, (time - start) / 6000);
      scrollTo({ top: top + distance * progress, behavior: 'instant' });
      if (progress < 1) {
        requestAnimationFrame(frame);
        return;
      }
      observer.disconnect();
      intervals.sort((a, b) => a - b);
      resolve({ samples: intervals.length, p95: +intervals[Math.floor(intervals.length * .95)].toFixed(2),
        max: +intervals.at(-1).toFixed(2), over50: pauses.length, pauses, tasks });
    }
    requestAnimationFrame(frame);
  }));
}

async function checkLive(width, height) {
  const context = await browser.newContext({
    viewport: { width, height }, hasTouch: width <= 1024, deviceScaleFactor: width === 1536 ? 1.25 : width <= 600 ? 2 : 1,
  });
  await context.route(url => !url.href.startsWith(origin), route => route.abort());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.url().startsWith(origin) && !response.ok()) errors.push(new URL(response.url()).pathname);
  });
  page.on('requestfailed', request => {
    if (request.url().startsWith(origin) && request.failure().errorText !== 'net::ERR_ABORTED') {
      errors.push(new URL(request.url()).pathname);
    }
  });
  const result = { width, height, errors, frames: [], issues: [] };
  try {
    await open(page);
    await page.locator('.fly.is-ready').waitFor({ timeout: 25000 });
    for (const [index, progress] of [0, 0.33, 0.66, 1].entries()) {
      await goToProgress(page, progress);
      await page.waitForFunction(index => window.__flyView.info().active === index, index);
      const frame = await page.evaluate(collect);
      result.frames.push(frame);
      if (frame.overflow || !frame.skipVisible || frame.panelOnScene !== (width >= 1280)
        || Math.abs(frame.gutter - frame.containerGutter) > 1) result.issues.push('Layout: ' + progress);
      if (width < 1280 && (frame.stopBottom > frame.controlTop + 1
        || frame.labelBounds.some(label => label.y < frame.headerBottom - 1 || label.bottom > frame.guideTop + 1))) {
        result.issues.push('Labels: ' + progress);
      }
      if (width < 1280 && index === 2 && (frame.path.left < -1 || frame.path.right > frame.stageSize[0] + 1
        || frame.path.top < frame.headerBottom - frame.scene.top - 1 || frame.path.bottom > frame.guideTop - frame.scene.top + 1)) {
        result.issues.push('Route framing: ' + progress);
      }
      if ((index === 1 || index === 2) && !frame.labelBounds.some(label => label.text.includes('Dana Mall'))) {
        result.issues.push('Dana Mall label: ' + progress);
      }
      if (index === 3 && !frame.marker.arrived) result.issues.push('Office marker');
      if ([320, 390, 600, 1024, 1920].includes(width)) {
        await page.screenshot({ path: path.join(output, width + '-' + index + '.png'), timeout: 20000 });
      }
    }
    if (!result.frames[3].isFinal) result.issues.push('Final stage');
    if ([390, 1024, 1920].includes(width)) await rotate(page, width, result.frames[3].camera);
    if (measureMotion) {
      result.motion = [];
      for (let i = 0; i < (width === 1920 ? 3 : 1); i++) {
        result.motion.push(await scrollTimings(page));
      }
    }
    if (width === 390) {
      await page.locator('.fly__skip').click();
      await page.waitForFunction(() => location.hash === '#contacts-clients'
        && document.querySelector('#contacts-clients').getBoundingClientRect().top < innerHeight);
    }
  } catch (error) {
    result.issues.push(error.message);
  } finally {
    await context.close();
  }
  return result;
}

async function checkFallback(mode) {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, javaScriptEnabled: mode !== 'no-js',
    reducedMotion: mode === 'reduce' ? 'reduce' : 'no-preference',
  });
  await context.route(url => !url.href.startsWith(origin), route => route.abort());
  if (mode === 'no-webgl') {
    await context.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type, ...rest) {
        return type.startsWith('webgl') ? null : get.call(this, type, ...rest);
      };
    });
  }
  try {
    const page = await context.newPage();
    await open(page);
    const still = page.locator('.fly__still');
    await still.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => document.querySelector('.fly__still').naturalWidth > 0);
    const result = await page.evaluate(() => ({
      live: document.querySelector('.fly').classList.contains('is-live'),
      steps: [...document.querySelectorAll('.fly__step')].filter(el => el.checkVisibility({ opacityProperty: true })).length,
      still: document.querySelector('.fly__still').checkVisibility(),
      panel: document.querySelector('.fly__panel').checkVisibility(),
      overflow: document.documentElement.scrollWidth - innerWidth,
    }));
    assert.deepEqual(result, { live: false, steps: 4, still: true, panel: true, overflow: 0 });
    if (mode === 'reduce') {
      const route = page.locator('.contacts-route');
      const area = await route.boundingBox();
      await page.setViewportSize({ width: 390, height: Math.max(844, Math.ceil(area.height) + 128) });
      await route.screenshot({ path: path.join(output, '390-reduce.png'), animations: 'disabled' });
    }
    return { mode, ...result };
  } finally {
    await context.close();
  }
}

try {
  assert.ok(selected.length, 'No matching viewport sizes');
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({ args: ['--use-angle=d3d11'] });
  const results = [];
  for (const [width, height] of fallbackOnly ? [] : selected) {
    const result = await checkLive(width, height);
    results.push(result);
    await writeFile(path.join(output, width + '.json'), JSON.stringify(result, null, 2));
    process.stdout.write(JSON.stringify({ width, frames: result.frames.length, issues: result.issues, errors: result.errors, motion: result.motion }) + '\n');
  }
  if (fallbackOnly || selected.some(([width]) => width === 390)) {
    const fallbacks = [];
    for (const mode of ['reduce', 'no-webgl', 'no-js']) fallbacks.push(await checkFallback(mode));
    await writeFile(path.join(output, 'fallbacks.json'), JSON.stringify(fallbacks, null, 2));
  }
  assert.ok(results.every(result => !result.issues.length && !result.errors.length), 'Responsive route check failed');
} finally {
  await browser?.close();
  server.close();
}
