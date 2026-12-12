'use strict';
// Real Chromium integration checks, using the built-in DevTools protocol only.
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { deflateSync, deflateRawSync } = require('node:zlib');
const assert = require('node:assert/strict');
const { pathToFileURL } = require('node:url');
const root = path.resolve(__dirname, '..');
const artifacts = path.join(root, 'artifacts');
const fixtures = path.join(root, '.test-fixtures');
fs.mkdirSync(artifacts, { recursive: true });
fs.mkdirSync(fixtures, { recursive: true });
const candidates = [process.env.BROWSER_PATH, 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', '/usr/bin/chromium', '/usr/bin/google-chrome'].filter(Boolean);
const browserPath = candidates.find(file => fs.existsSync(file));
if (!browserPath) throw new Error('Set BROWSER_PATH to a Chromium-based browser executable.');
const port = Number(process.env.CDP_PORT || 9237);
const origin = process.env.MOYE_TEST_URL || 'http://127.0.0.1:4173';
const errors = [];
const results = [];
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
let browser;
let cdp;
function crc32(bytes) { let crc = 0xffffffff; for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0); } return (crc ^ 0xffffffff) >>> 0; }
function chunk(type, data) { const name = Buffer.from(type); const size = Buffer.alloc(4); size.writeUInt32BE(data.length); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([name, data]))); return Buffer.concat([size, name, data, crc]); }
function png(seed) {
  const width = 64, height = 96;
  const header = Buffer.alloc(13); header.writeUInt32BE(width, 0); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 2;
  const data = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const at = y * (1 + width * 3) + 1 + x * 3; data[at] = (x * 13 + seed * 45) % 256; data[at + 1] = (y * 9 + seed * 26) % 256; data[at + 2] = (x * y + seed * 20) % 256; }
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(data)), chunk('IEND', Buffer.alloc(0))]);
}
function zip(entries) {
  const locals = [], centrals = []; let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = Buffer.from(name); const compressed = deflateRawSync(data); const crc = crc32(data);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6); local.writeUInt16LE(8, 8); local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(nameBytes.length, 26);
    locals.push(local, nameBytes, compressed);
    const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6); central.writeUInt16LE(0x800, 8); central.writeUInt16LE(8, 10); central.writeUInt32LE(crc, 16); central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(data.length, 24); central.writeUInt16LE(nameBytes.length, 28); central.writeUInt32LE(offset, 42);
    centrals.push(central, nameBytes); offset += local.length + nameBytes.length + compressed.length;
  }
  const directory = Buffer.concat(centrals); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
const fixturePages = [10, 2, 1].map(index => ({ name: `pages/page${index}.png`, data: png(index) }));
const archiveFile = path.join(fixtures, '本地测试.cbz');
fs.writeFileSync(archiveFile, zip(fixturePages));
const invalidFile = path.join(fixtures, '损坏.cbz'); fs.writeFileSync(invalidFile, 'broken');
const folder = path.join(fixtures, '文件夹测试'); fs.mkdirSync(folder, { recursive: true });
fixturePages.forEach(entry => fs.writeFileSync(path.join(folder, path.basename(entry.name)), entry.data));

class DevTools {
  constructor(socket) {
    this.socket = socket; this.counter = 0; this.pending = new Map();
    socket.addEventListener('message', event => {
      const message = JSON.parse(event.data);
      if (message.id) {
        const request = this.pending.get(message.id);
        if (!request) return;
        clearTimeout(request.timeout); this.pending.delete(message.id);
        if (message.error) request.reject(new Error(JSON.stringify(message.error))); else request.resolve(message.result);
      } else if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push(message.params.entry.text);
    });
  }
  send(method, params = {}) {
    const id = ++this.counter;
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => { this.pending.delete(id); reject(new Error(`CDP timeout: ${method}`)); }, 15000);
      this.pending.set(id, { resolve, reject, timeout });
      this.socket.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true, replMode: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  }
}
async function waitFor(expression, message, timeout = 12000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (await cdp.evaluate(expression)) return;
    await delay(50);
  }
  throw new Error(`Timed out: ${message || expression}`);
}
const click = selector => cdp.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
async function setValue(selector, value, event = 'change') { await cdp.evaluate(`{const el=document.querySelector(${JSON.stringify(selector)});el.value=${JSON.stringify(value)};el.dispatchEvent(new Event(${JSON.stringify(event)},{bubbles:true}));}`); }
async function key(value) {
  const codes = { ArrowRight: 39, ArrowLeft: 37, Escape: 27, End: 35, Home: 36, ' ': 32, t: 84 };
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: value, windowsVirtualKeyCode: codes[value] || 0 });
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: value, windowsVirtualKeyCode: codes[value] || 0 });
}
async function chooseFiles(selector, files) {
  const doc = await cdp.send('DOM.getDocument');
  const node = await cdp.send('DOM.querySelector', { nodeId: doc.root.nodeId, selector });
  await cdp.send('DOM.setFileInputFiles', { nodeId: node.nodeId, files });
}
async function check(name, action) { await action(); results.push(name); console.log(`PASS ${name}`); }
async function screenshot(name) {
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(artifacts, name), Buffer.from(data, 'base64'));
}
async function main() {
  browser = spawn(browserPath, ['--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--enable-logging', `--log-file=${path.join(artifacts, 'chromium.log')}`, '--remote-allow-origins=*', `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(root, '.browser-test-profile')}`, 'about:blank'], { stdio: 'ignore' });
  browser.on('error', error => console.error('Browser spawn error:', error));
  browser.on('exit', (code, signal) => console.log(`Browser exited: ${code ?? signal}`));
  let browserVersion;
  for (let attempt = 0; attempt < 100; attempt++) { try { browserVersion = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); break; } catch { await delay(100); } }
  if (!browserVersion) throw new Error('Chromium did not open its debugging port.');
  const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const target = targets.find(entry => entry.type === 'page');
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  cdp = new DevTools(socket);
  await cdp.send('Page.enable'); await cdp.send('Runtime.enable'); await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
  await cdp.send('Page.navigate', { url: origin });
  await waitFor("document.documentElement?.dataset.ready === 'true'", 'library initialization');
  await waitFor("[...document.querySelectorAll('.book-cover-button img')].every(img=>img.complete && img.naturalWidth>0)", 'demo covers');
  await check('six original demo books render without network assets', async () => {
    assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 6);
    assert.equal(await cdp.evaluate('MangaStore.persistent'), true);
    assert.equal(await cdp.evaluate("document.querySelectorAll('.book-cover-button img[src^=\"blob:\"]').length"), 6);
    await waitFor("document.querySelector('.hero-art img').complete && document.querySelector('.hero-art img').naturalWidth === 1200", 'Neon illustration');
    assert.equal(await cdp.evaluate("[...document.styleSheets[0].cssRules].some(rule => rule.selectorText === 'progress::-webkit-progress-value')"), true);
    assert.equal(await cdp.evaluate("document.querySelector('[data-nav=\"all\"]').getAttribute('aria-current')"), 'page');
  });
  await check('Neon layout fits desktop, tablet and small phone widths', async () => {
    const layouts = [];
    for (const width of [320, 360, 390, 580, 750, 768, 1060, 1280, 1440, 1920]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 1100, deviceScaleFactor: 1, mobile: width <= 750 });
      await cdp.evaluate('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))');
      const layout = await cdp.evaluate(`(() => {
        const rect = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { x:r.x, y:r.y, width:r.width, height:r.height, right:r.right, bottom:r.bottom }; };
        const title = rect('#hero-title'), books = rect('.hero-books');
        return { width:innerWidth, scrollWidth:document.documentElement.scrollWidth, hero:rect('.continue-section'), title, books, heading:rect('.welcome-row'), columns:getComputedStyle(document.querySelector('#book-grid')).gridTemplateColumns.split(' ').length, overlap:title.right > books.x + 1 };
      })()`);
      layouts.push(layout);
      assert.ok(layout.scrollWidth <= width, `Page overflows at ${width}px: ${JSON.stringify(layout)}`);
      assert.equal(layout.overlap, false, `Hero text overlaps covers at ${width}px`);
      if ([390, 768, 1440].includes(width)) await screenshot(`neon-${width}-preview.png`);
    }
    fs.writeFileSync(path.join(artifacts, 'neon-layouts.json'), JSON.stringify(layouts, null, 2));
    await cdp.send('Emulation.setDeviceMetricsOverride', { width:1440, height:1100, deviceScaleFactor:1, mobile:false });
  });
  await screenshot('library-preview.png');
  await check('search, empty result, and reset work', async () => {
    await setValue('#search-input', '月球', 'input'); await waitFor("document.querySelectorAll('.book-card').length===1", 'search');
    await setValue('#search-input', '没有这个故事', 'input'); await waitFor("!document.querySelector('#empty-state').hidden", 'empty search');
    await click('#reset-filters'); assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 6);
  });
  await check('favorites, categories, reading filter, and list view work', async () => {
    await click('[data-nav="favorites"]'); assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 2);
    await click('[data-nav="all"]'); await click('[data-filter="unread"]'); assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 3);
    await click('[data-filter="all"]'); await click('[data-genre="科幻"]'); assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 1);
    await click('[data-nav="all"]'); await click('#list-view'); assert.equal(await cdp.evaluate("document.querySelector('#book-grid').classList.contains('list-layout')"), true);
    await click('#grid-view');
  });
  await check('reader opens demo, keyboard flips, thumbnail jumps, and zoom work', async () => {
    await click('[data-book-id="demo:shanhai"] [data-action="read"]');
    await waitFor("!document.querySelector('#reader').hidden && document.querySelectorAll('#reader-pages img').length===1", 'reader');
    await waitFor("document.querySelector('#reader-pages img').complete && document.querySelector('#reader-pages img').naturalWidth>0", 'reader image');
    await cdp.evaluate("document.querySelector('.skip-link').focus()");
    assert.equal(await cdp.evaluate("document.activeElement.matches('.skip-link')"), false);
    assert.equal(await cdp.evaluate("document.querySelector('#page-number').value"), '2');
    await key('ArrowRight'); assert.equal(await cdp.evaluate("document.querySelector('#page-number').value"), '3');
    await key('t'); assert.equal(await cdp.evaluate("document.querySelector('#thumbnail-panel').hidden"), false);
    await click('[data-page="4"]'); assert.equal(await cdp.evaluate("document.querySelector('#page-number').value"), '5');
    await click('#zoom-in'); assert.equal(await cdp.evaluate("document.querySelector('#zoom-reset').textContent"), '110%');
    await click('#zoom-reset'); await click('#toggle-thumbnails');
    await screenshot('reader-preview.png');
  });
  await check('double page, right-to-left, completion, and continuous reading work', async () => {
    await setValue('#reader-mode', 'double'); assert.equal(await cdp.evaluate("document.querySelectorAll('#reader-pages img').length"), 2);
    await setValue('#reader-direction', 'rtl');
    await cdp.evaluate("document.querySelector('#reader-viewport').focus()");
    await key('ArrowRight'); assert.equal(await cdp.evaluate("document.querySelector('#page-number').value"), '3');
    await key('End'); assert.equal(await cdp.evaluate("document.querySelector('#page-number').value"), '6');
    await setValue('#reader-mode', 'scroll');
    assert.equal(await cdp.evaluate("document.querySelectorAll('#reader-pages img').length"), 6);
    await click('#toolbar-prev'); await waitFor("document.querySelector('#page-number').value==='5'", 'scroll navigation');
    await key('Escape'); await waitFor("document.querySelector('#reader').hidden", 'reader closed');
  });
  await check('progress survives browser reload', async () => {
    await cdp.send('Page.reload'); await waitFor("document.documentElement?.dataset.ready==='true'", 'reload');
    await click('[data-book-id="demo:shanhai"] [data-action="read"]');
    await waitFor("document.querySelector('#reader-pages img')!==null && !document.querySelector('#reader-loading').hidden===false", 'restored reader');
    assert.equal(await cdp.evaluate("document.querySelector('#page-number').value"), '5');
    await click('#reader-back');
    await waitFor("document.querySelector('#reader').hidden", 'back to shelf');
  });
  await check('CBZ import, natural page order, duplicates, and image decoding work', async () => {
    await chooseFiles('#file-input', [archiveFile]);
    await waitFor("!document.querySelector('#progress-dialog').open && document.querySelectorAll('.book-card').length===7", 'CBZ import');
    assert.equal(await cdp.evaluate("(await MangaStore.list()).find(b=>b.title==='本地测试').pageCount"), 3);
    assert.deepEqual(await cdp.evaluate("await (async()=>{const b=(await MangaStore.list()).find(b=>b.title==='本地测试');return (await MangaStore.getPages(b.id)).map(p=>p.name)})()"), ['pages/page1.png','pages/page2.png','pages/page10.png']);
    await chooseFiles('#file-input', [archiveFile]); await waitFor("!document.querySelector('#progress-dialog').open", 'duplicate import');
    assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 7);
    await cdp.evaluate("[...document.querySelectorAll('.book-title-button')].find(b=>b.textContent==='本地测试').click()");
    await waitFor("document.querySelector('#reader-pages img')?.complete && document.querySelector('#reader-pages img')?.naturalWidth===64", 'imported image displays');
    await click('#reader-back'); await waitFor("document.querySelector('#reader').hidden", 'close imported reader');
  });
  await check('folder input imports images as a separate book', async () => {
    await chooseFiles('#folder-input', [folder]);
    await waitFor("!document.querySelector('#progress-dialog').open && document.querySelectorAll('.book-card').length===8", 'folder import');
    assert.equal(await cdp.evaluate("(await MangaStore.list()).find(b=>b.title==='文件夹测试').pageCount"), 3);
  });
  await check('corrupt archives show a useful error and keep the library', async () => {
    await chooseFiles('#file-input', [invalidFile]); await waitFor("!document.querySelector('#progress-dialog').open", 'bad import');
    await waitFor("document.querySelector('.toast.error')?.textContent.includes('损坏')", 'corrupt error');
    assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 8);
  });
  await check('book edits, reset, delete cancellation and confirmation persist', async () => {
    await cdp.evaluate("[...document.querySelectorAll('.book-card')].find(c=>c.textContent.includes('文件夹测试')).querySelector('[data-action=detail]').click()");
    await setValue('#detail-title', '已改名的漫画', 'input'); await setValue('#detail-genre', '日常');
    await cdp.evaluate("document.querySelector('#book-form').requestSubmit()");
    await waitFor("!document.querySelector('#book-dialog').open", 'rename');
    assert.equal(await cdp.evaluate("(await MangaStore.list()).some(b=>b.title==='已改名的漫画' && b.genre==='日常')"), true);
    await cdp.evaluate("[...document.querySelectorAll('.book-card')].find(c=>c.textContent.includes('已改名的漫画')).querySelector('[data-action=detail]').click()");
    await click('#detail-delete'); await click('#confirm-cancel'); assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), 8);
    await click('#detail-delete'); await click('#confirm-ok'); await waitFor("document.querySelectorAll('.book-card').length===7", 'delete');
  });
  await check('both Neon themes and phone layout have no horizontal overflow', async () => {
    assert.equal(await cdp.evaluate("document.documentElement.dataset.theme"), 'light');
    await screenshot('light-preview.png');
    await click('#theme-button'); assert.equal(await cdp.evaluate("document.documentElement.dataset.theme"), 'dark');
    assert.equal(await cdp.evaluate("document.querySelector('meta[name=\"theme-color\"]').content"), '#151821');
    await screenshot('dark-preview.png');
    await click('#theme-button'); assert.equal(await cdp.evaluate("document.documentElement.dataset.theme"), 'light');
    assert.equal(await cdp.evaluate("document.querySelector('meta[name=\"theme-color\"]').content"), '#f7f8fc');
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await delay(100);
    assert.equal(await cdp.evaluate('document.documentElement.scrollWidth <= window.innerWidth'), true);
    await click('#mobile-menu'); assert.equal(await cdp.evaluate("document.querySelector('#sidebar').classList.contains('open')"), true);
    assert.equal(await cdp.evaluate("document.querySelector('#mobile-menu').getAttribute('aria-expanded')"), 'true');
    await click('#sidebar-scrim');
    assert.equal(await cdp.evaluate("document.querySelector('#mobile-menu').getAttribute('aria-expanded')"), 'false');
    await screenshot('mobile-preview.png');
  });
  await check('phone reader fits pages and buttons keep keyboard semantics', async () => {
    await click('[data-book-id="demo:shanhai"] [data-action="read"]');
    await waitFor("!document.querySelector('#reader-loading').hidden===false && document.querySelector('#reader-pages img')", 'phone reader');
    await setValue('#reader-mode', 'single');
    await waitFor("document.querySelector('#reader-pages img')?.complete", 'phone page');
    assert.equal(await cdp.evaluate("document.querySelector('#reader-viewport').scrollWidth <= document.querySelector('#reader-viewport').clientWidth + 1"), true);
    const before = await cdp.evaluate("document.querySelector('#page-number').value");
    await cdp.evaluate("document.querySelector('#reader-favorite').focus()");
    await key(' ');
    assert.equal(await cdp.evaluate("document.querySelector('#page-number').value"), before);
    await screenshot('mobile-reader-preview.png');
    await click('#reader-back');
    await waitFor("document.querySelector('#reader').hidden", 'phone reader closes');
  });
  await check('duplicate close requests wait for one save and keep the next book open', async () => {
    await click('[data-book-id="demo:moon-mart"] [data-action="read"]');
    await waitFor("document.querySelector('#reader-pages img') && !document.querySelector('#reader-loading').hidden===false", 'close race reader');
    await cdp.evaluate("window.__savedSaveMeta=MangaStore.saveMeta;window.__pendingSaves=[];MangaStore.saveMeta=()=>new Promise(resolve=>__pendingSaves.push(resolve));document.querySelector('#reader-back').click();document.querySelector('#reader-back').click()");
    await waitFor('window.__pendingSaves.length===1', 'deduplicated close');
    await cdp.evaluate("MangaStore.saveMeta=window.__savedSaveMeta;__pendingSaves.splice(0).forEach(resolve=>resolve())");
    await waitFor("document.querySelector('#reader').hidden", 'race closes');
    await click('[data-book-id="demo:rain-shop"] [data-action="read"]');
    await waitFor("!document.querySelector('#reader').hidden && document.querySelector('#reader-title').textContent==='雨后营业中'", 'next book');
    await delay(100);
    assert.equal(await cdp.evaluate("document.querySelector('#reader').hidden"), false);
    await click('#reader-back'); await waitFor("document.querySelector('#reader').hidden", 'race book closes');
  });
  await check('cancel interrupts a pending file read without changing the library', async () => {
    const cancelFile = path.join(fixtures, '取消测试.cbz'); fs.writeFileSync(cancelFile, zip(fixturePages));
    const count = await cdp.evaluate("document.querySelectorAll('.book-card').length");
    await cdp.evaluate("window.__originalArrayBuffer=File.prototype.arrayBuffer;File.prototype.arrayBuffer=function(){return this.name==='取消测试.cbz'?new Promise(()=>{}):__originalArrayBuffer.call(this)}");
    await chooseFiles('#file-input', [cancelFile]);
    await waitFor("document.querySelector('#progress-dialog').open", 'cancel import starts');
    await click('#cancel-import'); await waitFor("!document.querySelector('#progress-dialog').open", 'cancel import stops');
    await cdp.evaluate('File.prototype.arrayBuffer=window.__originalArrayBuffer');
    assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length"), count);
  });
  await check('direct file opening also runs offline', async () => {
    await cdp.send('Page.navigate', { url: pathToFileURL(path.join(root, 'index.html')).href });
    await waitFor("document.documentElement?.dataset.ready==='true'", 'file scheme');
    assert.equal(await cdp.evaluate("document.querySelectorAll('.book-card').length >= 6"), true);
  });
  // Intentional corrupt-archive UI errors are handled without console.error.
  assert.deepEqual(errors, [], `Browser errors: ${errors.join('\n')}`);
  fs.writeFileSync(path.join(artifacts, 'browser-results.json'), JSON.stringify({ browser: browserVersion.Browser, passed: results, errors, timestamp: new Date().toISOString() }, null, 2));
  console.log(`\n${results.length} browser scenarios passed. Screenshots saved in artifacts.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(async () => {
  if (cdp) { try { await cdp.send('Browser.close'); } catch {} cdp.socket.close(); }
  if (browser && browser.exitCode === null) browser.kill();
});
