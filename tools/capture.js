#!/usr/bin/env node
// 紹介ページと使い方マニュアルの画像を撮る。
//   node tools/capture.js [名前の一部 ...]
// 出力: assets/shots/<name>.webp(紹介ページ・マニュアル用)、assets/og.png(SNS のカード)
// Playwright は使わず、Chrome を DevTools Protocol で直接動かす(Node 22 以降の WebSocket を使う)。
const path = require('path'), fs = require('fs'), http = require('http'), cp = require('child_process'), os = require('os');
const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'assets', 'shots');
fs.mkdirSync(outDir, { recursive: true });
const only = process.argv.slice(2);
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- 撮るもの ----
// url: ページ(ルートからのパス)、vw/vh: 画面の大きさ、prep: 撮る前に動かす JS(ページの中で実行)、
// clip: 切り抜く要素の CSS セレクタ(省くと画面全体)、pad: 切り抜きの余白
const HIDE_UI = `document.querySelectorAll('.brand,.tools,.plaque,.seg').forEach(e=>e.style.visibility='hidden');`;
const BADGES = (list) => `(() => {
  const L = ${JSON.stringify(list)};
  for (const [n, sel, dx, dy] of L) {
    const el = document.querySelector(sel); if (!el) continue;
    const r = el.getBoundingClientRect();
    const b = document.createElement('div');
    b.textContent = n;
    b.style.cssText = 'position:fixed;z-index:99;width:26px;height:26px;border-radius:50%;background:#C9A24B;color:#1a1410;font:600 13px/26px Inter Tight,sans-serif;text-align:center;box-shadow:0 0 0 3px rgba(14,13,14,.7);pointer-events:none';
    b.style.left = (r.left + r.width * dx - 13) + 'px'; b.style.top = (r.top + r.height * dy - 13) + 'px';
    document.body.appendChild(b);
  }
})();`;
const OPEN_DETAILS = `document.querySelectorAll('details').forEach(d=>d.open=true);`;
const click = (sel) => `document.querySelector(${JSON.stringify(sel)}).click();`;
const setVal = (sel, v) => `(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)};e.dispatchEvent(new Event('change'));})();`;
const L = 'app/#photoW=89&photoH=127&style=classic&frameW=26&relief=11&finish=gold';
const SHOTS = [
  // 画面全体と、各部の番号
  { name: 'overview', url: L, vw: 1440, vh: 900,
    prep: BADGES([[1, '.stage canvas', 0.33, 0.62], [2, '.plaque', 0.98, 0.1], [3, '.seg', 0.0, 0.1], [4, '.tools a', -0.5, 0.5], [5, '.panel', 0.03, 0.03]]) },
  // 操作パネルの各段(縦に長い画面で、パネルを全部出して切り抜く)
  ...[1, 2, 3, 4, 5, 6].map((i) => ({ name: `panel-0${i}`, url: L, vw: 1440, vh: 3200, prep: OPEN_DETAILS, clip: `.panel .sec:nth-of-type(${i})`, pad: 6 })),
  { name: 'paper-units', url: L, vw: 1440, vh: 3200, prep: setVal('#paperUnit', 'kg46') + setVal('#paperVal', '135'), clip: '.panel .sec:nth-of-type(3)', pad: 6 },
  // 見え方
  { name: 'view-corner', url: L, vw: 1440, vh: 900, prep: click('.views [data-v=corner]'), clip: '.stage' },
  { name: 'view-parts', url: 'app/#photoW=148&photoH=210&style=classic&frameW=26&relief=11&finish=gold&bedW=180&bedH=180', vw: 1440, vh: 900, prep: click('.views [data-v=parts]'), clip: '.stage' },
  // 紹介ページの額(操作の文字を隠して額だけ)
  { name: 'frame-classic', url: L, vw: 1440, vh: 900, prep: HIDE_UI, clip: '.stage', box: [760, 820] },
  { name: 'frame-rococo', url: 'app/#photoW=89&photoH=127&style=rococo&frameW=30&relief=12&finish=ivory', vw: 1440, vh: 900, prep: HIDE_UI, clip: '.stage', box: [760, 820] },
  { name: 'frame-wa', url: 'app/#photoW=127&photoH=89&style=wa&frameW=24&relief=8&finish=wood', vw: 1440, vh: 900, prep: HIDE_UI, clip: '.stage', box: [760, 820] },
  { name: 'frame-polaroid', url: 'app/#photoW=54&photoH=86&style=polaroid&frameW=12&relief=10&overlap=2&finish=white&paper=1', vw: 1440, vh: 900, prep: HIDE_UI, clip: '.stage', box: [760, 820] },
  // 飾った姿(tools/scene.html で組み立てる)
  ...['stand-front', 'stand-back', 'wall', 'keyhole'].map((sc) => ({ name: `display-${sc}`, url: `tools/scene.html?scene=${sc}`, vw: 760, vh: 620 })),
  // 確かめる用: ページ全体(tools/out/ に保存。リポジトリには入れない)
  { name: 'review-index', url: 'index.html', vw: 1440, vh: 900, full: true, review: true },
  { name: 'review-index-mobile', url: 'index.html', vw: 390, vh: 844, mobile: true, full: true, review: true },
  { name: 'review-manual', url: 'manual.html', vw: 1440, vh: 900, full: true, review: true },
  { name: 'review-manual-mobile', url: 'manual.html', vw: 390, vh: 844, mobile: true, full: true, review: true },
  // SNS のカード(紹介ページの先頭を 1200×630 で)
  { name: 'og', url: 'index.html', vw: 1200, vh: 630, png: path.join(root, 'assets', 'og.png'), scale: 1 },
];

// ---- 静的サーバー ----
const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.png': 'image/png', '.webp': 'image/webp', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  let f = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': mime[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});

// ---- DevTools Protocol ----
function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && wait.has(d.id)) { const { ok, ng } = wait.get(d.id); wait.delete(d.id); d.error ? ng(new Error(d.error.message)) : ok(d.result); } };
  const send = (method, params = {}) => new Promise((ok, ng) => { const i = ++id; wait.set(i, { ok, ng }); ws.send(JSON.stringify({ id: i, method, params })); });
  return new Promise((ok) => { ws.onopen = () => ok({ send, close: () => ws.close() }); });
}
async function evalJs(send, expr) {
  const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + ' ' + (r.exceptionDetails.exception && r.exceptionDetails.exception.description));
  return r.result.value;
}

server.listen(0, '127.0.0.1', async () => {
  const port = server.address().port;
  const dport = 9300 + Math.floor(Math.random() * 500);
  const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'ichiyo-cap-'));
  const chrome = cp.spawn(CHROME, ['--headless=new', `--remote-debugging-port=${dport}`, `--user-data-dir=${prof}`, '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  let wsUrl;
  for (let i = 0; i < 50 && !wsUrl; i++) {
    await sleep(200);
    try { const list = await (await fetch(`http://127.0.0.1:${dport}/json/list`)).json(); const pg = list.find((t) => t.type === 'page'); if (pg) wsUrl = pg.webSocketDebuggerUrl; } catch (e) { /* まだ起動中 */ }
  }
  if (!wsUrl) { console.error('Chrome に接続できませんでした'); chrome.kill(); process.exit(1); }
  const { send, close } = await connect(wsUrl);
  await send('Page.enable'); await send('Runtime.enable');
  let fail = 0;
  for (const s of SHOTS) {
    if (only.length ? !only.some((o) => s.name.includes(o)) : s.review) continue;
    try {
      const scale = s.scale || 2;
      await send('Emulation.setDeviceMetricsOverride', { width: s.vw, height: s.vh, deviceScaleFactor: scale, mobile: !!s.mobile });
      await send('Page.navigate', { url: 'about:blank' });
      await sleep(100);
      await send('Page.navigate', { url: `http://127.0.0.1:${port}/${s.url}` });
      // フォントと最初の組み立てを待つ
      await evalJs(send, `new Promise(async (ok) => { for (let i = 0; i < 100 && document.readyState !== 'complete'; i++) await new Promise(r => setTimeout(r, 100)); await document.fonts.ready; ok(true); })`);
      await sleep(1500);
      if (s.prep) { await evalJs(send, s.prep); await sleep(400); }
      await evalJs(send, `new Promise(async (ok) => { for (let i = 0; i < 100; i++) { const b = document.getElementById('busy'); if (!b || !b.classList.contains('on')) break; await new Promise(r => setTimeout(r, 100)); } ok(true); })`);
      await sleep(1600);
      let clip;
      if (s.full) {   // 画面の大きさは変えずに(vh を使う要素が伸びないように)、ページ全体を1枚に
        await evalJs(send, `document.querySelectorAll('img[loading=lazy]').forEach(i => i.loading = 'eager'); new Promise(async (ok) => { for (const i of document.images) { if (!i.complete) await new Promise(r => { i.onload = i.onerror = r; }); } ok(true); })`);
        const h = await evalJs(send, 'Math.ceil(document.documentElement.scrollHeight)');
        clip = { x: 0, y: 0, width: s.vw, height: Math.min(h, 16000), scale: s.review ? 0.5 : 1 };
      }
      if (s.clip) {
        const r = await evalJs(send, `(() => { const e = document.querySelector(${JSON.stringify(s.clip)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; })()`);
        if (!r) throw new Error('見つからない要素: ' + s.clip);
        const p = s.pad || 0;
        clip = { x: Math.max(0, r.x - p), y: Math.max(0, r.y - p), width: r.w + 2 * p, height: r.h + 2 * p, scale: 1 };
        if (s.box) {   // 要素の中央から、決めた大きさで切り抜く
          const [bw, bh] = s.box;
          clip = { x: r.x + (r.w - bw) / 2, y: r.y + (r.h - bh) / 2, width: bw, height: bh, scale: 1 };
        }
      }
      const shot = await send('Page.captureScreenshot', Object.assign({ format: s.png ? 'png' : 'webp', quality: s.png ? undefined : 84, captureBeyondViewport: !!s.full }, clip ? { clip } : {}));
      const file = s.png || path.join(s.review ? path.join(root, 'tools', 'out') : outDir, `${s.name}.webp`);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
      console.log(`  ${s.name.padEnd(22)} ${path.relative(root, file)}  ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
    } catch (e) { console.error(`  NG ${s.name}: ${e.message}`); fail++; }
  }
  close(); chrome.kill(); server.close();
  try { fs.rmSync(prof, { recursive: true, force: true }); } catch (e) { /* 消せなくても困らない */ }
  process.exit(fail ? 1 : 0);
});
