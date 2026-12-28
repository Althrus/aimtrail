'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const WEB = path.join(ROOT, 'web');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  OK  ', name);
}

// 1. Metrics (termasuk Polling Rate Hz)
const M = require(path.join(WEB, 'metrics.js'));
test('Metrics: polling rate, peak, dan decay setelah diam', () => {
  const m = new M.Metrics({ dpi: 800, showHz: true });
  m.polling(1000, 100);
  let s = m.snapshot(200);
  assert.strictEqual(s.hz, 1000);
  assert.strictEqual(s.hzPeak, 1000);
  m.polling(500, 300);
  s = m.snapshot(400);
  assert.strictEqual(s.hz, 500);
  assert.strictEqual(s.hzPeak, 1000);
  s = m.snapshot(2000); // > 1200ms sejak hz terakhir
  assert.strictEqual(s.hz, 0);
  assert.strictEqual(s.hzPeak, 1000);
  m.reset(2100);
  assert.strictEqual(m.snapshot(2100).hzPeak, 0);
});

test('Metrics: CPS, durasi tahan klik, dan stabilitas gerak lurus', () => {
  const m = new M.Metrics({ dpi: 800, stabilityMode: 'always' });
  m.buttons(1, 1000);
  for (let i = 0; i < 10; i++) m.move(20, 0, 1000 + i * 20);
  m.buttons(0, 1200);
  const s = m.snapshot(1200);
  assert.strictEqual(s.clicks, 1);
  assert.strictEqual(s.holdLast, 200);
  assert.strictEqual(s.stability, 100);
});

// 2. Theme overrides
const T = require(path.join(WEB, 'theme.js'));
test('AimTheme: merge dan override untuk trail & keys', () => {
  const th = T.merge({ accent: '#ff0000', panel: '#112233' });
  assert.strictEqual(T.trailOverrides(th).colorHead, '#ff0000');
  assert.strictEqual(T.keysOverrides(th).pressBg, '#ff0000');
  assert.strictEqual(T.keysOverrides(th).idleBg, '#112233');
});

// 3. AimKeys preset game (Valorant, CS2, Apex) & warna per-tombol
const K = require(path.join(WEB, 'keys.js'));
test('AimKeys: preset Valorant, CS2, Apex valid & mendukung warna per-tombol', () => {
  for (const name of ['Valorant (skill + mouse)', 'CS2 (granat + mouse)', 'Apex Legends (tactical + mouse)']) {
    const lay = K.LAYOUTS[name];
    assert(lay && Array.isArray(lay.keys) && lay.keys.length >= 15, name);
    assert(lay.keys.every(k => K.KEYDEFS[k.id]), 'semua id valid: ' + name);
    assert(lay.keys.some(k => typeof k.color === 'string' && k.color.startsWith('#')), 'ada warna khusus: ' + name);
  }
});

// 3.5 RecoilTrack (spray recording, ghosts, stats)
const R = require(path.join(WEB, 'recoil.js'));
test('AimRecoil: rekam spray, bayangan ghost, dan statistik pullY/spreadX', () => {
  const tr = new R.RecoilTrack({ sensitivity: 1, ghosts: 2 });
  tr.buttons(1, 100);
  tr.move(-10, 20, 150);
  tr.move(25, 30, 200);
  tr.buttons(0, 250);
  const st = tr.stats(250);
  assert.strictEqual(st.dur, 150);
  assert.strictEqual(st.pullY, 50);
  assert.strictEqual(st.spreadX, 25);
  assert.strictEqual(tr.history.length, 1);
});

// 4. Share code & bahasa (ui.js)
test('AimUI: encodeShare, decodeShare, dan ganti bahasa ID/EN', () => {
  const store = {};
  const sandbox = {
    window: { addEventListener() {} },
    document: { documentElement: { dataset: {}, lang: 'id' }, dispatchEvent() {}, addEventListener() {}, querySelectorAll: () => [] },
    localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; }, removeItem: k => { delete store[k]; } },
    TextEncoder, TextDecoder, btoa, atob, Event: class {}
  };
  vm.runInNewContext(fs.readFileSync(path.join(WEB, 'ui.js'), 'utf8'), sandbox);
  const UI = sandbox.window.AimUI;
  const defs = { a: 1, b: 'halo', c: true, d: [1, 2] };
  const cur = { a: 1, b: 'Api 🔥', c: false, d: [1, 2] };
  const code = UI.encodeShare('AT1', cur, defs);
  assert(code.startsWith('AT1-'));
  const decoded = UI.decodeShare(code, 'AT1');
  assert.deepEqual(decoded, { b: 'Api 🔥', c: false }); // hanya yang berbeda dari default
  assert.strictEqual(UI.decodeShare(code, 'AK1'), null);       // prefix salah ditolak
  assert.strictEqual(UI.decodeShare('AT1-!!!rusak!!!', 'AT1'), null);
  assert.strictEqual(UI.lang(), 'id');
  UI.setLang('en');
  assert.strictEqual(UI.lang(), 'en');
  assert.strictEqual(sandbox.document.documentElement.lang, 'en');
  UI.setLang('id');
  assert.strictEqual(UI.lang(), 'id');
});

// 4. Validasi sintaks semua inline <script> di file HTML
test('HTML: semua inline <script> di web/*.html bebas error sintaks', () => {
  const files = fs.readdirSync(WEB).filter(f => f.endsWith('.html'));
  let count = 0;
  for (const f of files) {
    const html = fs.readFileSync(path.join(WEB, f), 'utf8');
    const re = /<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi;
    let m, i = 0;
    while ((m = re.exec(html))) {
      new vm.Script(m[1], { filename: `${f}#${++i}` });
      count++;
    }
  }
  assert(count >= 10, 'harus ada minimal 10 inline script');
});

console.log(`SEMUA ${passed} UJI CORE JS LOLOS`);
